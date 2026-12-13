import {agreementCalendarSessions, agreementForm, agreementStatus, agreementView, roleDue} from './host-agreement.js';
// Private venue and league calendars. All durable records come from the authorized workspace.
const kinds = ['Private party','Open play','Team practice','Scrimmage','Tournament','Scenario day','Other'];
const sports = ['Paintball','Airsoft','Mixed / other'];
const statuses = ['Inquiry','Held','Confirmed','Checked in','Completed','Cancelled'];
const h = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const today = (d = new Date()) => [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
const shift = (date,n) => { const d = new Date(date+'T12:00'); d.setDate(d.getDate()+n); return today(d); };
const dayLabel = (date, opts = {weekday:'short',month:'short',day:'numeric'}) => date ? new Date(date+'T12:00').toLocaleDateString(undefined,opts) : 'No date yet';
const clock = time => time ? new Date('2000-01-01T'+time).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'}) : '';
const money = cents => (cents/100).toLocaleString('en-US',{style:'currency',currency:'USD'});
const options = (items,chosen) => items.map(x => '<option'+(x===chosen?' selected':'')+'>'+h(x)+'</option>').join('');
const field = (label,control) => '<label>'+h(label)+control+'</label>';
const input = (name,type,value,attrs='') => '<input name="'+name+'" type="'+type+'" value="'+h(value)+'" '+attrs+'>';
const select = (name,items,v) => '<select name="'+name+'">'+options(items,v)+'</select>';
const button = (action,label,value='',cls='') => '<button type="button" class="'+cls+'" data-crm="'+action+'" data-value="'+h(value)+'">'+h(label)+'</button>';
const activeStatus = b => b.status==='Held' && Date.parse(b.holdUntil)<=Date.now() ? 'Hold expired' : b.status;
const due = b => b.followDate && b.followDate<=today() && b.status!=='Cancelled';
const visits = (a,b) => (a.date || '9999').localeCompare(b.date || '9999') || a.start.localeCompare(b.start);
const localInstant = iso => {
  if (!iso) return '';
  const d = new Date(iso);
  return today(d)+'T'+String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');
};
const hint = (s, role='status') => '<p class="bk-hint" role="'+role+'">'+h(s)+'</p>';

export async function mountFieldBookings(root, request, preferences, getEvents, onSetup) {
  let scopes = [], current, bookings = [], customers = [], generation = 0;
  let tab='Calendar', date=preferences.day || today(), filter='', editor=null, profile=null, busy=false, notice='';
  let requestKey='', signature='', sharing='';
  const endpoint = () => '/api/game-time/player/field-bookings?'+new URLSearchParams({type:current.type,id:current.id});
  const customer = id => customers.find(c=>c.id===id);
  const findBooking = id => bookings.find(b=>b.id===id);
  const inScope = e => {
    const p=e.registrationProfile || {};
    return current.type==='FIELD' ? [e.fieldId,e.venueId,p.fieldId,p.venueId,p.organizerType==='FIELD' && p.organizerId].includes(current.id) :
      [e.leagueId,p.leagueId,p.organizerType==='LEAGUE' && p.organizerId].includes(current.id);
  };
  const events = () => getEvents().filter(e=>inScope(e) && e.day && !/cancelled|canceled|deleted/i.test(e.status || ''));
  const rowsFor = d => bookings.filter(b=>b.date===d && !['Cancelled','Hold expired'].includes(activeStatus(b))).sort(visits);
  function row(b) {
    const time = b.start ? clock(b.start)+' – '+clock(b.end) : '';
    return '<button type="button" class="bk-row" data-crm="open" data-value="'+h(b.id)+'"><span><strong>'+h(b.title)+'</strong><small>'+h([tab==='Calendar' ? time : dayLabel(b.date),b.area,b.players ? b.players+' players' : '',b.rentals ? b.rentals+' rentals' : ''].filter(Boolean).join(' · '))+'</small></span><span class="bk-status">'+h(activeStatus(b))+'</span></button>';
  }
  let dateRequests=[], dateEpoch=0, detail=null, prepare=false, availableDrafts=[], hosts=[];
  const confirmedOn=d=>dateRequests.filter(r=>agreementCalendarSessions(r,d).length);
  function requestRow(r,calendarView=false) {
    const when=calendarView?agreementCalendarSessions(r,date).join(' · '):dayLabel(r.date);
    const where=current.type==='FIELD'?r.leagueName:r.fieldName;
    const review=roleDue(r)===current.type;
    const action=review?(r.offer?'Review changes':'Review &amp; approve'):'View details';
    return '<button type="button" class="ha-row" data-crm="agreement" data-value="'+h(r.id)+'"><span><strong>'+h(r.title)+'</strong><small>'+h([where,when,r.area||'Whole venue'].join(' · '))+'</small><small>'+h(agreementStatus(r))+'</small></span><span class="'+(review?'ha-review-link':'')+'">'+action+'</span></button>';
  }
  function calendarDecisions() {
    const waiting=dateRequests.filter(r=>roleDue(r)===current.type).sort((a,b)=>a.date.localeCompare(b.date));
    if(!waiting.length)return '';
    return '<section class="bk-decisions"><h2>Needs your decision</h2>'+waiting.slice(0,3).map(r=>requestRow(r)).join('')+
      (waiting.length>3?button('view-requests','View all '+waiting.length+' requests needing a decision'):'')+'</section>';
  }
  function requestList() {
    const ordered=dateRequests.slice().sort((a,b)=>Number(roleDue(b)===current.type)-Number(roleDue(a)===current.type)||a.date.localeCompare(b.date));
    return '<h2>Host agreements</h2>'+(current.type==='LEAGUE'?button('ask-date','Request a field date','','primary'):'')+
      (ordered.map(r=>requestRow(r)).join('')||hint(current.type==='FIELD'?'League requests for your venue will appear here.':'No dates requested yet.'));
  }
  function leaveAgreement(){
    ++dateEpoch;detail=null;editor=null;profile=null;prepare=false;notice='';tab='Date requests';render();
  }
  function drawAgreement(){root.innerHTML=agreementView(detail,current.type,prepare);}
  async function openAgreement(id) {
    const seq=++dateEpoch;editor=null;detail=null;tab='Date requests';
    root.innerHTML=hint('Loading host agreement…');
    try{
      const result=await request(endpoint()+'&agreement='+encodeURIComponent(id));
      if(!root.isConnected||seq!==dateEpoch)return;
      detail=result;dateRequests=[...dateRequests.filter(x=>x.id!==id),result.agreement];drawAgreement();
    }catch(error){if(root.isConnected&&seq===dateEpoch)root.innerHTML=hint(error.message,'alert')+button('agreement','Retry',id)+button('view-requests','Date requests');}
  }
  async function requestForm(draftId=''){
    if(draftId){
      const existing=dateRequests.find(r=>r.eventId===draftId&&['Pending','Approved'].includes(r.status));
      if(existing)return openAgreement(existing.id);
    }
    const seq=++dateEpoch;detail=null;editor={host:true,id:crypto.randomUUID()};
    root.innerHTML=hint('Loading verified venues…');
    try{
      const locations=await request(endpoint()+'&hosts=1');
      if(!root.isConnected||seq!==dateEpoch)return;
      hosts=locations.fields;availableDrafts=locations.drafts||[];
      if(!hosts.length){root.innerHTML=hint('No verified venues are available.')+button('view-requests','Date requests');return;}
      drawProposal(draftId);
    }catch(error){if(root.isConnected&&seq===dateEpoch)root.innerHTML=hint(error.message,'alert')+button('ask-date','Retry',draftId)+button('view-requests','Date requests');}
  }
  function drawProposal(id){
    const draft=availableDrafts.find(e=>e.id===id);
    const t=draft?{title:draft.name,date:draft.date,eventId:id,endDate:draft.endDate,start:'',end:'',divisions:draft.divisions.join(', '),zone:draft.timeZone,fieldId:hosts.find(v=>v.name===draft.venue)?.id}:{date};
    root.innerHTML=agreementForm(t,hosts,false,current.type,availableDrafts);
  }
  async function sendAgreement(payload){
    const key=JSON.stringify(payload);
    if(key!==signature){signature=key;requestKey=crypto.randomUUID();}
    busy=true;
    root.querySelectorAll('.ha button').forEach(b=>b.disabled=true);
    try{
      const result=await request(endpoint(),{method:'POST',body:JSON.stringify({...payload,requestId:requestKey})});
      if(!root.isConnected)return;
      await openAgreement(result.dateRequest.id);
      if(payload.action==='start-setup'&&detail)await onSetup(detail.agreement);
    }catch(error){
      if(root.isConnected){const target=root.querySelector('[data-error]');if(target)target.textContent=error.message;}
    }finally{busy=false;root.querySelectorAll('.ha button').forEach(b=>b.disabled=false);}
  }
  async function hostAction(act) {
    if(act==='list'){leaveAgreement();return;}
    if(!detail)return;
    const r=detail.agreement;
    if(act==='return'){editor=null;drawAgreement();return;}
    if(act==='refresh'){await openAgreement(r.id);return;}
    if(act==='print'){window.print();return;}
    if(act==='prepare'){prepare=true;drawAgreement();root.querySelector('.ha-section')?.scrollIntoView({block:'nearest'});return;}
    if(act==='calendar'){detail=null;editor=null;date=r.date;tab='Calendar';render();return;}
    if(act==='revise'){editor={host:true,id:r.id,revision:r.revision||0};root.innerHTML=agreementForm({...r,...r.offer},[],true,current.type);return;}
    if(act==='setup'&&r.eventId){
      busy=true;
      try{await onSetup(r);}catch(error){if(root.isConnected)root.querySelector('[data-error]').textContent=error.message;}finally{busy=false;}
      return;
    }
    if(act==='cancel'&&!window.confirm('Remove this reservation or request from both calendars?'))return;
    if(act==='decline'&&!window.confirm(r.status==='Approved'?'Decline these changes and keep the current reservation?':'Decline this proposal?'))return;
    const action={accept:'approve-date',decline:'decline-date',cancel:'cancel-date',setup:'start-setup',registration:'registration-date'}[act];
    if(action)await sendAgreement({id:r.id,action,revision:r.revision||0,...(act==='registration'?{open:!detail.readiness.registrationOpen}:{})});
  }
  async function refreshDates() {
    if(!root.isConnected){clearInterval(timer);return;}
    if(document.hidden || busy || editor || !current)return;
    if(detail){
      const seq=dateEpoch,shown=detail;
      try{
        const result=await request(endpoint()+'&agreement='+encodeURIComponent(shown.agreement.id));
        if(root.isConnected&&seq===dateEpoch&&!editor&&!busy&&detail===shown&&JSON.stringify(shown)!==JSON.stringify(result)){
          detail=result;dateRequests=dateRequests.map(r=>r.id===result.agreement.id?result.agreement:r);drawAgreement();
        }
      }catch{ /* Refresh remains available on the agreement. */ }
      return;
    }
    if(document.hidden || busy || editor || profile || !current || !root.querySelector('.bk-tabs'))return;
    const seq=dateEpoch, scope=current;
    try {
      const data=await request(endpoint()+'&dates=1');
      if(!root.isConnected || seq!==dateEpoch || scope!==current || busy || editor || profile)return;
      if(JSON.stringify(dateRequests)!==JSON.stringify(data.dateRequests)){dateRequests=data.dateRequests;if(tab==='Calendar' || tab==='Date requests')render();}
    }catch{ /* The refresh button also supports a visible retry. */ }
  }
  const timer=setInterval(refreshDates,20000);

  function calendar() {
    const items=rowsFor(date), listings=events(), scheduled=listings.filter(e=>!confirmedOn(date).some(r=>r.eventId===e.id)&&e.day<=date && (e.endDate || e.day)>=date);
    const arriving=items.filter(b=>['Confirmed','Checked in'].includes(b.status));
    let week='';
    const first=shift(date,-((new Date(date+'T12:00').getDay()+6)%7));
    for(let i=0;i<7;i++) {
      const d=shift(first,i), any=confirmedOn(d).length || rowsFor(d).length || listings.some(e=>e.day<=d && (e.endDate || e.day)>=d);
      week+='<button type="button" data-crm="day" data-value="'+d+'" aria-label="'+h(dayLabel(d)+(any?', scheduled activity':''))+'" aria-pressed="'+(date===d)+'"><small>'+h(dayLabel(d,{weekday:'narrow'}))+'</small><b>'+Number(d.slice(-2))+'</b><i'+(any?' class="bk-dot"':'')+'></i></button>';
    }
    return '<div class="bk-week-nav">'+button('week','‹ Previous','-7')+field('Jump to date',input('day','date',date,'required'))+button('week','Next ›','7')+'</div><div class="bk-week">'+week+'</div><div class="bk-section"><h2>'+h((date===today()?'Today · ':'')+dayLabel(date))+'</h2>'+button('day','Today',today())+'</div>'+
      (arriving.length?hint(arriving.length+' arriving groups · '+arriving.reduce((n,b)=>n+b.players,0)+' players · '+arriving.reduce((n,b)=>n+b.rentals,0)+' rental sets'):'')+
      items.map(b=>'<div class="bk-arrival">'+row(b)+(b.status==='Confirmed'?button('arrived','Check in',b.id):'')+'</div>').join('')+scheduled.map(e=>'<div class="bk-row"><span><strong>'+h(e.name)+'</strong><small>'+h([e.time,'Scheduled event'].filter(Boolean).join(' · '))+'</small></span></div>').join('')+
      confirmedOn(date).map(r=>requestRow(r,true)).join('')+
      (!items.length && !scheduled.length && !confirmedOn(date).length ? hint('No bookings or events scheduled for this day.'):'')+
      (arriving.length?'<details><summary>Crew sheet</summary><div class="bk-print"><h2>'+h(current.name)+' · '+h(dayLabel(date))+'</h2>'+arriving.map(b=>'<div class="bk-group"><strong>'+h(clock(b.start)+' · '+b.title)+'</strong><p>'+h([b.sport,b.area,b.players+' players',b.rentals+' rental sets',b.waivers+' waivers on file'].join(' · '))+'</p>'+(b.notes?'<p>'+h(b.notes)+'</p>':'')+'</div>').join('')+'</div>'+button('print','Print crew sheet')+'</details>':'');
  }
  function followups() {
    const follow=bookings.filter(b=>b.status!=='Cancelled' && (b.followDate || ['Inquiry','Held','Hold expired'].includes(activeStatus(b)))).sort((a,b)=>(a.followDate || '9999').localeCompare(b.followDate || '9999') || visits(a,b));
    return '<h2>Follow-ups</h2>'+(follow.map(b=>'<div class="bk-group">'+row(b)+'<small>'+h([b.followDate ? (due(b)?'Due · ':'Follow up · ')+dayLabel(b.followDate) : '',b.nextAction,b.status==='Held' ? 'Hold until '+new Date(b.holdUntil).toLocaleString() : ''].filter(Boolean).join(' · '))+'</small></div>').join('') || hint('No inquiries, holds or follow-ups to handle.'));
  }
  function peopleResults() {
    const q=filter.trim().toLowerCase();
    return customers.filter(c=>[c.name,c.phone,c.email].join(' ').toLowerCase().includes(q)).sort((a,b)=>a.name.localeCompare(b.name)).map(c=>{
      const count=bookings.filter(b=>b.customerId===c.id).length;
      return '<button type="button" class="bk-row" data-crm="person" data-value="'+h(c.id)+'"><span><strong>'+h(c.name)+'</strong><small>'+h(c.phone || c.email || '')+'</small></span><small>'+count+' booking'+(count===1?'':'s')+'</small></button>';
    }).join('') || hint(q?'No matching customers.':'Customer details appear here when you add the first booking.');
  }
  function shareControls() {
    const base=location.protocol==='https:' && location.hostname.endsWith('pbnetwork.tv') ? location.origin : 'https://www.pbnetwork.tv';
    const url=base+'/game-time/booking-calendar/'+sharing;
    return '<details><summary>Public schedule</summary>'+hint('Only confirmed or checked-in bookings with a public label appear here.')+
      (sharing ? field('Share this link',input('calendarUrl','url',url,'readonly'))+'<a href="'+h(url)+'" target="_blank" rel="noopener noreferrer">Open public schedule</a> '+button('sharing','Turn off sharing','off') : button('sharing','Create public link','on'))+'</details>';
  }
  // The combined calendar is read-only. Selecting a row first reloads the
  // owning page, so mutations always use its scoped endpoint and fresh data.
  let overview=null;
  const scopeChoices=selected=>field('Page','<select name="scope"><option value="all">All pages</option>'+
    scopes.map((s,i)=>'<option value="'+i+'"'+(s===selected?' selected':'')+'>'+h(s.name)+' · '+(s.type==='FIELD'?'Venue':'League')+'</option>').join('')+'</select>');
  async function loadOverview(){
    const seq=++generation;
    ++dateEpoch;
    current=null;overview=null;detail=null;profile=null;editor=null;tab='Calendar';notice='';filter='';
    dateRequests=[];bookings=[];customers=[];
    root.innerHTML=hint('Loading calendar…');
    const result=scopes.map(()=>({bookings:[],requests:[]}));
    let cursor=0;
    async function worker(){
      while(cursor<scopes.length && seq===generation && root.isConnected){
        const i=cursor++, scope=scopes[i], out=result[i];
        let after='';
        const seen=new Set();
        try {
          do {
            const page=await request('/api/game-time/player/field-bookings?'+new URLSearchParams({type:scope.type,id:scope.id,after}));
            if(seq!==generation||!root.isConnected)return;
            if(!after)out.requests=page.dateRequests||[];
            out.bookings.push(...page.bookings);
            after=page.next;
            if(after&&seen.has(after))throw Error('Incomplete calendar');
            seen.add(after);
          }while(after);
        }catch{out.failed=true;}
      }
    }
    await Promise.all(Array.from({length:Math.min(3,scopes.length)},worker));
    if(seq!==generation||!root.isConnected)return;
    overview=result;renderOverview();
  }
  function renderOverview(){
    const agenda=[], decisions=[], seen=new Set(), linked=new Set();
    const link=(label,desc,i,kind,id)=>'<button type="button" class="bk-row" data-crm="from-page" data-value="'+i+'" data-kind="'+kind+'" data-id="'+h(id)+'"><span><strong>'+h(label)+'</strong><small>'+h(scopes[i].name+' · '+desc)+'</small></span></button>';
    overview.forEach((out,i)=>{
      for(const r of out.requests){
        if(roleDue(r)===scopes[i].type)decisions.push(link(r.title,dayLabel(r.date)+' · Review',i,'agreement',r.id));
        if(seen.has(r.id))continue;
        const sessions=agreementCalendarSessions(r,date);
        if(sessions.length){
          seen.add(r.id);if(r.eventId)linked.add(r.eventId);
          agenda.push(link(r.title,sessions.join(' · '),i,'agreement',r.id));
        }
      }
      for(const b of out.bookings.filter(b=>b.date===date&&!['Cancelled','Hold expired'].includes(activeStatus(b))).sort(visits)){
        agenda.push(link(b.title,clock(b.start)+' · '+activeStatus(b),i,'booking',b.id));
      }
    });
    const upcoming=getEvents().filter(e=>e.day&&!/cancel|deleted/i.test(e.status||''));
    for(const e of upcoming)if(!linked.has(e.id)&&e.day<=date&&(e.endDate||e.day)>=date){
      agenda.push('<button type="button" class="bk-row" data-route="all-events"><span><strong>'+h(e.name)+'</strong><small>'+h([e.venue,e.time,'Event'].filter(Boolean).join(' · '))+'</small></span></button>');
    }
    let week='';
    const first=shift(date,-((new Date(date+'T12:00').getDay()+6)%7));
    for(let i=0;i<7;i++){
      const d=shift(first,i);
      const any=overview.some(o=>o.bookings.some(b=>b.date===d&&!['Cancelled','Hold expired'].includes(activeStatus(b)))||o.requests.some(r=>agreementCalendarSessions(r,d).length))||upcoming.some(e=>e.day<=d&&(e.endDate||e.day)>=d);
      week+='<button type="button" data-crm="day" data-value="'+d+'" aria-label="'+h(dayLabel(d)+(any?', scheduled activity':''))+'" aria-pressed="'+(date===d)+'"><small>'+h(dayLabel(d,{weekday:'narrow'}))+'</small><b>'+Number(d.slice(-2))+'</b><i'+(any?' class="bk-dot"':'')+'></i></button>';
    }
    root.innerHTML='<div class="bk-head"><div><h1>Calendar</h1>'+scopeChoices(null)+'</div>'+button('choose-owner','New booking','','primary')+'</div>'+
      (overview.some(x=>x.failed)?hint('Some calendars could not load. Refresh to retry.','alert'):'')+
      (decisions.length?'<section class="bk-decisions"><h2>Needs your decision</h2>'+decisions.join('')+'</section>':'')+
      '<div class="bk-week-nav">'+button('week','‹ Previous','-7')+field('Jump to date',input('day','date',date,'required'))+button('week','Next ›','7')+'</div><div class="bk-week">'+week+'</div><div class="bk-section"><h2>'+h(dayLabel(date))+'</h2>'+button('day','Today',today())+'</div>'+
      (agenda.join('')||hint('No bookings or events scheduled for this day.'))+'<div class="bk-footer">'+button('all','Refresh calendar')+'</div>';
  }
  function list() {
    const n=bookings.filter(due).length;
    const scopeControl=scopes.length>1 ? scopeChoices(current) : '<strong>'+h(current.name)+'</strong>';
    root.innerHTML='<div class="bk-head"><div>'+scopeControl+'<h1>Bookings</h1></div>'+button('new','New booking','','primary')+'</div>'+
      '<nav class="bk-tabs" aria-label="Booking views">'+['Calendar','Follow-ups','Customers'].map(t=>'<button type="button" data-crm="tab" data-value="'+t+'" aria-pressed="'+(t===tab)+'">'+t+(t==='Follow-ups'&&n?' ('+n+')':'')+'</button>').join('')+'</nav>'+
      (notice?hint(notice):'')+(tab==='Calendar'?calendarDecisions()+'<div class="bk-section">'+button('view-requests','Date requests'+(dateRequests.some(r=>r.status==='Pending')?' ('+dateRequests.filter(r=>r.status==='Pending').length+')':''))+(current.type==='LEAGUE'?button('ask-date','Request a field date'):'')+'</div>'+calendar():tab==='Date requests'?requestList():tab==='Follow-ups'?followups():'<div class="bk-section"><h2>Customers</h2>'+button('add-person','Add customer')+'</div>'+field('Find a customer',input('search','search',filter,'placeholder="Name, phone or email"'))+'<div data-people>'+peopleResults()+'</div>')+
      '<div class="bk-footer">'+button('refresh','Refresh bookings')+'</div>'+(tab==='Calendar'?shareControls():'');
  }
  function customerDetail(c) {
    const history=bookings.filter(b=>b.customerId===c.id).sort((a,b)=>visits(b,a));
    root.innerHTML=button('back','‹ Customers')+'<div class="bk-head"><h1>'+h(c.name)+'</h1>'+button('book-person','Book again',c.id,'primary')+'</div>'+
      hint([c.phone,c.email].filter(Boolean).join(' · ') || 'No contact details yet.')+button('edit-person','Edit contact',c.id)+'<h2>Booking history</h2>'+(history.map(row).join('') || hint('No bookings yet.'));
  }
  function personEditor(c={}) {
    editor={person:true,id:c.id || crypto.randomUUID(),revision:c.revision || 0};
    root.innerHTML='<h1>'+(c.id?'Edit contact':'New customer')+'</h1><form data-person>'+field('Customer name',input('name','text',c.name,'required maxlength="120" autocomplete="name"'))+field('Phone',input('phone','tel',c.phone,'maxlength="40" autocomplete="tel"'))+field('Email',input('email','email',c.email,'maxlength="254" autocomplete="email"'))+actions('Save customer')+'</form>';
  }
  function actions(label) {
    return '<p data-error role="alert"></p><div class="bk-actions">'+button('back','Cancel')+'<button type="submit" class="primary">'+label+'</button></div>';
  }
  function bookingEditor(b={}, chosen='') {
    editor={id:b.id || crypto.randomUUID(),revision:b.revision || 0, newCustomer:crypto.randomUUID()};
    const s=b.status || 'Inquiry', person=chosen || b.customerId || '';
    const contactOptions=customers.slice().sort((a,b)=>a.name.localeCompare(b.name)).map(c=>'<option value="'+h(c.id)+'"'+(person===c.id?' selected':'')+'>'+h(c.name+(c.phone || c.email ? ' · '+(c.phone || c.email):''))+'</option>').join('');
    const areas=[...new Set(bookings.map(x=>x.area).filter(Boolean))].sort();
    const num=(name,v)=>input(name,'number',v || '','min="0" max="10000" step="1" inputmode="numeric"');
    const price=(name,v)=>input(name,'number',v ? (v/100).toFixed(2) : '','min="0" max="1000000" step=".01" inputmode="decimal"');
    root.innerHTML=button('back','‹ Bookings')+'<div class="bk-head"><h1>'+h(b.id?b.title:'New booking')+'</h1>'+(b.id?button('repeat','Book again',b.id):'')+'</div><form data-booking>'+
      field('Group name (optional)',input('title','text',b.title,' maxlength="120" placeholder="e.g. Carter birthday party"'))+
      field('Customer','<select name="customerId"><option value="">Add a new customer</option>'+contactOptions+'</select>')+
      '<div data-new-person '+(person?'hidden':'')+'>'+field('Contact name',input('name','text','','maxlength="120" autocomplete="name"'))+'<div class="bk-pair">'+field('Phone (optional)',input('phone','tel','','maxlength="40"'))+field('Email (optional)',input('email','email','','maxlength="254"'))+'</div></div>'+
      '<div class="bk-pair">'+field('Activity',select('sport',sports,b.sport || 'Paintball'))+field('Booking type',select('kind',kinds,b.kind || (current.type==='LEAGUE'?'Tournament':'Private party')))+'</div>'+
      field('Status',select('status',statuses,s))+'<div data-hold '+(s==='Held'?'':'hidden')+'>'+field('Hold until (device time)',input('holdUntil','datetime-local',localInstant(b.holdUntil)))+'</div>'+
      '<details data-field-time'+(s==='Inquiry'?'':' open')+'><summary>Field time'+(b.date?' · '+h(dayLabel(b.date)):'')+'</summary>'+field('Date',input('date','date',b.date || ''))+'<div class="bk-pair">'+field('Start',input('start','time',b.start))+field('End',input('end','time',b.end))+'</div>'+
      field('Playing area',input('area','text',b.area,'list="bk-areas" maxlength="120" placeholder="e.g. Woods field"'))+'<datalist id="bk-areas">'+areas.map(a=>'<option value="'+h(a)+'"></option>').join('')+'</datalist>'+
      '<div class="bk-pair">'+field('Players',num('players',b.players))+field('Field use',select('fieldUse',['Private use','Shared open play'],b.shared?'Shared open play':'Private use'))+'</div><div data-capacity '+(b.shared?'':'hidden')+'>'+field('Shared area player limit',num('capacity',b.capacity))+'</div></details>'+
      '<details'+(s==='Checked in'?' open':'')+'><summary>Rentals, waivers & crew notes</summary><div class="bk-pair">'+field('Rental sets needed',num('rentals',b.rentals))+field('Waivers on file',num('waivers',b.waivers))+'</div>'+field('Notes for the crew','<textarea name="notes" maxlength="2000">'+h(b.notes)+'</textarea>')+'</details>'+
      '<details><summary>Deposit & balance'+(b.total?' · '+h(money(b.total-b.deposit))+' due':'')+'</summary><div class="bk-pair">'+field('Booking price (USD)',price('total',b.total))+field('Deposit received (USD)',price('deposit',b.deposit))+'</div><p data-balance></p></details>'+
      '<details'+(b.followDate?' open':'')+'><summary>Follow-up</summary>'+field('Follow-up date',input('followDate','date',b.followDate))+field('What needs doing?',input('nextAction','text',b.nextAction,'maxlength="160" placeholder="e.g. Call for final player count"'))+'</details><details><summary>Public schedule listing</summary>'+field('Public label (optional)',input('publicLabel','text',b.publicLabel,'maxlength="100" placeholder="e.g. Saturday airsoft open play"'))+hint('Leave blank for private bookings. Customers and crew notes stay private.')+'</details>'+actions('Save booking')+'</form>';
    syncForm();
  }
  function syncForm() {
    const f=root.querySelector('[data-booking]'); if (!f) return;
    const el=f.elements, status=el.status.value, reserving=['Held','Confirmed','Checked in','Completed'].includes(status);
    f.querySelector('[data-new-person]').hidden=!!el.customerId.value;
    el.namedItem('name').required=!el.customerId.value;
    if (reserving) { f.querySelector('[data-field-time]').open=true; if (!el.date.value) el.date.value=date; }
    f.querySelector('[data-hold]').hidden=status!=='Held';
    el.holdUntil.required=status==='Held';
    for (const n of ['date','start','end','area']) el[n].required=reserving;
    const sharing=el.fieldUse.value==='Shared open play';
    f.querySelector('[data-capacity]').hidden=!sharing;
    el.capacity.required=el.players.required=sharing;
    f.querySelector('[data-balance]').textContent='Remaining balance · '+money(Math.round(100*Number(el.total.value))-Math.round(100*Number(el.deposit.value)));
  }
  async function reload() {
    const destination='field-bookings';
    const shell=root.closest('.event-desk-shell');
    shell?.querySelectorAll('.desk-desktop-nav [data-route],.desk-bottom-nav [data-route]').forEach(link=>{
      const active=link.dataset.route===destination;
      link.classList.toggle('active',active);
      if(active)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');
    });
    const seq=++generation;
    editor=null; profile=null; root.innerHTML=hint('Loading bookings…');
    try {
      const list=[], people=[]; let after='';
      do {
        const page=await request(endpoint()+'&after='+encodeURIComponent(after));
        if (!root.isConnected || seq!==generation) return;
        if (!after) {sharing=page.sharing || '';dateRequests=page.dateRequests || [];dateEpoch++;}
        list.push(...page.bookings); people.push(...page.customers); after=page.next;
      } while(after);
      bookings=list;customers=people;render();
    } catch(e) {
      if (root.isConnected && seq===generation) root.innerHTML=hint(e.message || 'Could not load bookings.','alert')+button('refresh','Try again');
    }
  }
  function render() { if(overview)return renderOverview(); if (profile && customer(profile)) customerDetail(customer(profile)); else list(); }
  async function loadScopes() {
    try {
      const hub=await request('/api/game-time/player/organizers');
      if (!root.isConnected) return;
      scopes=[...hub.fields.map(f=>({...f,type:'FIELD'})),...hub.leagues.map(l=>({...l,type:'LEAGUE'}))];
      current=scopes.find(s=>s.id===preferences.id && s.type===preferences.type) || scopes.find(s=>s.type===preferences.type) || scopes[0];
      if (preferences.strict && (current?.id!==preferences.id || current?.type!==preferences.type)) {
        root.innerHTML=hint('Your workspace access changed.')+'<button data-route="command-home">Return Home</button>';return;
      }
      if (!current) { root.innerHTML='<h1>Bookings</h1>'+hint('Choose a verified venue or create your league to start taking bookings.')+'<button type="button" data-route="field-hub">Venues</button> <button type="button" data-route="event-library">Leagues</button>';return; }
      if(preferences.all && scopes.length>1)return loadOverview();
      await reload();
      if(preferences.agreement && root.isConnected)await openAgreement(preferences.agreement);
      else if(preferences.newRequest && root.isConnected && current.type==="LEAGUE")await requestForm();
      else if(preferences.draft && root.isConnected && current.type==='LEAGUE')await requestForm(preferences.draft);
    } catch(e) {
      if (root.isConnected) root.innerHTML=hint(e.message || 'Could not load workspaces.','alert')+button('refresh','Try again');
    }
  }
  root.addEventListener('click',e=>{
    const hostButton=e.target.closest('[data-host]');
    if(hostButton){if(!busy)void hostAction(hostButton.dataset.host);return;}
    const target=e.target.closest('[data-crm]');
    if (!target || busy) return;
    const {crm:act,value}=target.dataset;
    if(act==='all'){void loadOverview();return;}
    if(act==='choose-owner'){
      root.innerHTML='<h2>Which page is this booking for?</h2>'+scopes.map((s,i)=>button('from-page',s.name+' · '+(s.type==='FIELD'?'Venue':'League'),String(i))).join('')+button('back','Cancel');
      return;
    }
    if(act==='from-page'&&overview){
      overview=null;current=scopes[Number(value)];
      const {kind,id}=target.dataset;
      void reload().then(()=>{
        if(!root.isConnected||current!==scopes[Number(value)]||!root.querySelector('.bk-tabs'))return;
        if(kind==='agreement')void openAgreement(id);
        else if(!kind)bookingEditor();
        else if(findBooking(id))bookingEditor(findBooking(id));
      });return;
    }
    if(act==='ask-date'){void requestForm(value);return;}
    if(act==='agreement'){prepare=false;void openAgreement(value);return;}
    if(act==='view-requests'){leaveAgreement();return;}
    if (act==='refresh') { notice='';void (current?reload():loadScopes()); return; }
    if (act==='print') {window.print();return;}
    if (act==='arrived') {
      const b=findBooking(value); if (!b || b.status!=='Confirmed') return;
      busy=true;target.disabled=true;
      request(endpoint(),{method:'POST',body:JSON.stringify({...b,action:'booking',status:'Checked in',requestId:crypto.randomUUID()})})
        .then(result=>{if(root.isConnected){bookings=bookings.map(item=>item.id===b.id?result.booking:item);notice=b.title+' checked in.';render();}})
        .catch(err=>{if(root.isConnected){notice=err.message;render();}}).finally(()=>{busy=false;});
      return;
    }
    if (act==='sharing') {
      busy=true; target.disabled=true;
      request(endpoint(),{method:'POST',body:JSON.stringify({action:'sharing',enable:value==='on',zone:Intl.DateTimeFormat().resolvedOptions().timeZone,requestId:crypto.randomUUID()})})
        .then(result=>{if(root.isConnected){sharing=result.sharing;notice=sharing?'Public link ready.':'Public sharing is off.';render();const details=root.querySelector('.bk-footer + details');if(details)details.open=true;}})
        .catch(err=>{if(root.isConnected){notice=err.message;render();}}).finally(()=>{busy=false;});
      return;
    }
    if (act==='back') { editor=null; if (!root.querySelector('form')) profile=null; render();return; }
    if (act==='new') { bookingEditor();return; }
    if (act==='open') { bookingEditor(findBooking(value));return; }
    if (act==='repeat') {
      const b=findBooking(value);
      bookingEditor({title:b.title,customerId:b.customerId,kind:b.kind,sport:b.sport,area:b.area,players:b.players,rentals:b.rentals,shared:b.shared,capacity:b.capacity,date:'',status:'Inquiry'}); return;
    }
    if (act==='person') { profile=value;customerDetail(customer(value));return; }
    if (act==='book-person') { bookingEditor({},value);return; }
    if (act==='add-person' || act==='edit-person') { personEditor(customer(value));return; }
    notice='';profile=null;editor=null;
    if (act==='tab') tab=value;
    if (act==='day') date=value;
    if (act==='week') date=shift(date,Number(value));
    render();
  });
  root.addEventListener('change',e=>{
    if (busy) { if(e.target.name==='scope') e.target.value=String(scopes.indexOf(current)); return; }
    if(e.target.name==='eventId'&&e.target.closest('[data-host-form]')){drawProposal(e.target.value);return;}
    if (e.target.name==='scope') { if(e.target.value==='all'){void loadOverview();return;}overview=null;current=scopes[Number(e.target.value)];tab='Calendar';filter=notice='';void reload();return; }
    if (e.target.name==='day' && e.target.value) { date=e.target.value;render();return; }
    syncForm();
  });
  root.addEventListener('input',e=>{
    if (e.target.name==='search') { filter=e.target.value;root.querySelector('[data-people]').innerHTML=peopleResults();return; }
    if (['total','deposit'].includes(e.target.name)) syncForm();
  });
  root.addEventListener('submit',async e=>{
    const f=e.target; e.preventDefault();if (busy || !editor) return;
    const data=Object.fromEntries(new FormData(f)), entry=editor;
    if(f.matches('[data-host-form]')){
      await sendAgreement({...data,teams:Number(data.teams)||0,attendance:Number(data.attendance)||0,action:detail?'offer-date':'request-date',id:entry.id,revision:entry.revision});return;
    }
    let payload;
    if (entry.person) payload={...data,action:'customer',id:entry.id,revision:entry.revision};
    else {
      const cid=data.customerId || entry.newCustomer;
      payload={...data,action:'booking',id:entry.id,revision:entry.revision,customerId:cid,title:data.title.trim() || data.kind+' · '+(customer(cid)?.name || data.name.trim()),
        customer:data.customerId ? undefined : {name:data.name,phone:data.phone,email:data.email},
        players:Number(data.players),rentals:Number(data.rentals),waivers:Number(data.waivers),capacity:Number(data.capacity),
        shared:data.fieldUse==='Shared open play',holdUntil:data.holdUntil?new Date(data.holdUntil).toISOString():'',
        deposit:Math.round(100*Number(data.deposit)),total:Math.round(100*Number(data.total))};
    }
    const key=JSON.stringify(payload); if (key!==signature) {signature=key;requestKey=crypto.randomUUID();}
    busy=true; const submit=f.querySelector('[type=submit]');submit.disabled=true;submit.textContent='Saving…';
    try {
      const saved=await request(endpoint(),{method:'POST',body:JSON.stringify({...payload,requestId:requestKey})});
      if (!root.isConnected) return;
      if (saved.customer) customers=[...customers.filter(c=>c.id!==saved.customer.id),saved.customer];
      if (saved.booking) {
        bookings=[...bookings.filter(b=>b.id!==saved.booking.id),saved.booking];
        if (saved.booking.date) date=saved.booking.date;
        if (!saved.booking.date) tab='Follow-ups';
        notice='Booking saved.';
      } else {profile=saved.customer.id;tab='Customers';notice='Customer saved.';}
      editor=null;render();
    } catch(err) {
      if (root.isConnected) { f.querySelector('[data-error]').textContent=err.message || 'Could not save. Try again.';submit.disabled=false;submit.textContent=entry.person?'Save customer':'Save booking'; }
    } finally { busy=false; }
  });
  await loadScopes();
}
