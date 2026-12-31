(() => {
  'use strict';
  const root=document.querySelector('#app');
  if(!root)return;
  const params=new URLSearchParams(location.search);
  let selected=params.get('leaguePortal')||'', returning=!!selected;
  let tab=returning?'Payments':'Overview', filter='Upcoming', program='', division='', eventId='', detail='';
  let portal,data,version=0;
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const btn=(action,label,value='',style='')=>'<button type="button" class="'+style+'" data-lw="'+action+'" data-value="'+esc(value)+'">'+esc(label)+'</button>';
  const org=(action,label,attrs='',style='')=>'<button type="button" class="'+style+'" data-org-action="'+action+'" data-org-type="LEAGUE" data-org-id="'+esc(selected)+'" '+attrs+'>'+esc(label)+'</button>';
  const housePlaylist = '<button type="button" class="secondary" data-route="field-playlists">House playlist</button>';
  const tournament=(label,p='')=>org('event',label,p?'data-program-id="'+esc(p)+'"':'','primary');
  const date=s=>s?new Date(s.slice(0,10)+'T12:00:00').toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'}):'Date pending';
  async function request(url,body){
    const res=await fetch(url,{credentials:'same-origin',cache:'no-store',...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
    const payload=await res.json();if(!res.ok)throw Error(payload.error||'Request failed. Try again.');
    return payload.data;
  }
  const endpoint=()=>'/api/game-time/leagues/'+encodeURIComponent(selected)+'/workspace';
  function reset(){program=division=eventId=detail='';filter='Upcoming';}
  function mount(){
    const list=root.querySelector('.fm-leagues');
    if(returning && !list){
      const go=root.querySelector('.desk-header [data-route="event-library"]');
      if(go){returning=false;go.click();}
      return;
    }
    if(!list){portal=null;return;}

    list.hidden=false;
    const leagues=[...list.querySelectorAll('.fm-league-id')];
    if (!leagues.length) {
      const heading = list.querySelector('.desk-page-heading');
      if (heading && !heading.querySelector('[data-route="field-playlists"]')) {
        heading.insertAdjacentHTML('beforeend', housePlaylist);
      }
      return;
    }
    if(!leagues.some(el=>el.value===selected)){selected=leagues[0].value;tab='Overview';reset();}
    if(list.querySelector('.lw'))return;
    returning=false;
    portal=document.createElement('section');portal.className='lw';
    list.prepend(portal);
    if(list.querySelector('[data-org-form]')){portal.hidden=true;return;}
    void load();
  }
  async function load(){
    const seq=++version,here=portal;
    if(!here)return;
    here.innerHTML='<p role="status">Loading league…</p>';
    try{
      const next=await request(endpoint());
      if(seq!==version||!here.isConnected)return;
      data=next;render();
    }catch(e){if(seq===version&&here.isConnected)here.innerHTML='<p role="alert">'+esc(e.message)+'</p>'+btn('retry','Retry')+housePlaylist;}
  }
  function eventControl(e,label,task="workspace"){
    return '<button type="button" class="primary" data-action="open-remote-event" data-league-task="'+esc(task)+'" data-event-id="'+esc(e.id)+'">'+esc(label)+'</button>';
  }
  function action(e){
    if(e.stage==='Draft')return eventControl(e,'Continue setup','setup');
    if(e.stage==='Live')return eventControl(e,'Open Match Control','');
    if(e.stage==='Completed')return btn('results','Review results',e.id,'primary');
    return btn('entries',e.stage==='Check-in'?'Open check-in':'Manage registrations',e.id,'primary');
  }
  function card(e){
    const remaining=e.entries.filter(r=>!r.checkedIn).length;
    const register=e.published?'<a class="secondary" href="/game-time/app/events/community/'+encodeURIComponent(e.id)+'/register">Register team</a>':'';
    const hostRequest=e.stage==='Draft'?'<button type="button" class="secondary" data-route="field-bookings" data-booking-league="'+esc(selected)+'" data-booking-draft="'+esc(e.id)+'">Host agreement</button>':'';
    return '<article class="lw-card"><small>'+esc(e.stage)+'</small><h3>'+esc(e.name)+'</h3><p>'+esc(date(e.date))+' · '+esc(e.venue)+'</p><p>'+esc(e.divisions.map(d=>d.name).join(', '))+'</p><p>'+e.entries.length+' of '+e.capacity+' entries registered'+(e.stage==='Check-in'?' · '+remaining+' awaiting check-in':'')+'</p><div class="lw-actions">'+action(e)+hostRequest+register+'</div></article>';
  }
  function overview(){
    const priorities=['Live','Check-in','Upcoming','Draft'];
    const next=priorities.map(stage=>data.events.find(e=>e.stage===stage)).find(Boolean)||data.events.at(-1);
    return (next?card(next):'<article class="lw-card"><h3>Your first tournament</h3>'+tournament('Create first tournament')+'</article>')+
      '<div class="lw-heading"><h3>Series & seasons</h3></div>'+data.programs.map(p=>'<article class="lw-row">'+btn('program',p.name,p.id)+'<small>'+esc(p.kind==='SERIES'?'Series':'Season')+' · '+data.events.filter(e=>(e.seriesId||e.seasonId)===p.id).length+' tournaments</small></article>').join('')+
      '<div class="lw-actions">'+org('program','Create series','data-kind="SERIES"')+org('program','Create season','data-kind="SEASON"')+'</div>';
  }
  function events(){
    const p=data.programs.find(p=>p.id===program);
    const items=data.events.filter(e=>(!p||(e.seriesId||e.seasonId)===p.id)&&(p||e.stage===filter||(filter==='Upcoming'&&e.stage==='Check-in')));
    return '<div class="lw-heading"><h3>'+esc(p?p.name:'League tournaments')+'</h3>'+tournament(p?'Add tournament':'Create tournament',p?.id)+'</div>'+
      (p?btn('tab','All tournaments','Events'):'<div class="lw-filters">'+['Upcoming','Live','Completed','Draft'].map(f=>btn('filter',f,f,f===filter?'selected':'')).join('')+'</div>')+
      (items.map(card).join('')||'<p>No tournaments in this view.</p>');
  }
  function standings(){
    if(!data.programs.some(p=>p.id===program))program=data.programs[0]?.id||'';
    if(!program)return '<p>Create a series or season to track league standings.</p>'+org('program','Create series','data-kind="SERIES"');
    const groupEvents=data.events.filter(e=>e.published && e.ranked && (e.seriesId||e.seasonId)===program);
    const groups=new Map(groupEvents.flatMap(e=>e.divisions.map(d=>[d.group,d.name])));
    if(!groups.has(division))division=groups.keys().next().value||'';
    const teams=new Map();
    for(const e of groupEvents)for(const d of e.divisions.filter(d=>d.group===division))for(const r of e.results[d.id]||[]){
      const t=teams.get(r.teamId)||{name:r.name,points:0,finishes:[]};t.points+=r.points;t.finishes.push({event:e.name,...r});teams.set(r.teamId,t);
    }
    const rows=[...teams.values()].sort((a,b)=>b.points-a.points||a.name.localeCompare(b.name));
    let rank=0;
    return '<div class="lw-heading"><h3>Standings</h3></div><label>Series or season<select data-lw-select="program">'+data.programs.map(p=>option(p.id,p.name,program)).join('')+'</select></label>'+
      (groups.size?'<label>Division<select data-lw-select="division">'+[...groups].map(([id,name])=>option(id,name,division)).join('')+'</select></label>':'')+
      (rows.length?rows.map((t,i)=>{if(!i||rows[i-1].points!==t.points)rank=i+1;return '<details class="lw-row"><summary>'+rank+'. '+esc(t.name)+' · '+t.points+' points</summary>'+t.finishes.map(r=>'<p>'+esc(r.event)+' · Place '+r.place+' · '+r.points+' points</p>').join('')+'</details>';}).join(''):'<p>Standings appear after official placements are published.</p>');
  }
  function option(v,label,current){return '<option value="'+esc(v)+'" '+(v===current?'selected':'')+'>'+esc(label)+'</option>';}
  function payments(){
    const pay=data.payment,connected=pay.enabled&&pay.state==='CONNECTED';
    return '<article class="lw-card"><small>League payments</small><h3>PayPal</h3><p>Entry fees for '+esc(data.league.name)+' go to its connected PayPal merchant account.</p><strong>'+
      (!pay.enabled?'Paid checkout is awaiting PayPal approval.':connected?'PayPal connected':pay.state==='PENDING'?'Connection pending':'Connect your PayPal business account')+'</strong>'+
      (!pay.enabled?'<p>You can set entry fees while preparing a tournament. Free registration is available.</p>':
      '<div class="lw-actions">'+(connected?btn('DISCONNECT','Disconnect account'):btn('CONNECT',pay.state==='PENDING'?'Restart connection':'Connect PayPal','','primary'))+(pay.state==='PENDING'||connected?btn('CHECK','Check connection'):'')+'</div>')+'</article>';
  }
  function divisionStandings(e){
    const rows=e.standings||[];
    if(!rows.length)return '';
    return '<section class="lw-row"><h3>Division standings</h3>'+rows.map(d=>
      '<details><summary>'+esc(e.divisions.find(item=>item.id===d.divisionId)?.name||d.divisionId)+'</summary>'+
      '<ol>'+d.teams.map(t=>'<li><strong>'+esc(t.name)+'</strong> · '+t.matchWins+' wins · '+t.pointsScored+' points for · '+t.pointsConceded+' against · '+Math.round(t.activeGameMs/60000)+' min</li>').join('')+'</ol></details>'
    ).join('')+'</section>';
  }
  function openDrawDialog(ev,entry,send=request,updated=load) {
    const url='/api/game-time/player/community-events/'+encodeURIComponent(ev.id);
    const box=document.createElement('dialog');
    box.className='lw-payment-dialog';
    box.setAttribute('aria-label',entry?'Record payment':'Schedule payment review');
    box.style.cssText='width:min(32rem,92vw);max-height:85dvh;overflow:auto;padding:1.2rem;border:1px solid #9ba9b8;border-radius:12px;background:white;color:#172b40';
    document.body.append(box);
    box.addEventListener('close',()=>box.remove(),{once:true});
    box.showModal();
    let review=null,paying=null,selectedIds=new Set(),busy=false;
    const usd=cents=>(cents/100).toLocaleString('en-US',{style:'currency',currency:'USD'});
    const close='<button type="button" data-choice="close">Cancel</button>';
    const status='<p role="alert" data-message></p>';
    const message=s=>{const el=box.querySelector('[data-message]');if(el)el.textContent=s;};
    const active=()=>box.isConnected && box.open;
    function draw(note=''){
      const count=review.total-review.unpaid.length+selectedIds.size;
      box.innerHTML='<h2>'+(review.unpaid.length?'Not all teams have paid':'Ready to publish')+'</h2><p>'+esc(ev.name)+'</p>'+
        (review.unpaid.length?'<p>Record a payment or select an unpaid team to include it as an exception. Unselected unpaid teams stay registered and sit out this draw.</p>':'<p>Every team is paid or has no entry fee.</p>')+
        review.unpaid.map(r=>'<article class="lw-row"><strong>'+esc(r.name)+'</strong><p>'+esc(r.division)+' · '+usd(r.amountCents)+'</p><button type="button" data-pay="'+esc(r.id)+'">Payment received</button><label><input type="checkbox" data-include="'+esc(r.id)+'" '+(selectedIds.has(r.id)?'checked':'')+'> Include without payment</label></article>').join('')+
        status+'<button type="button" data-choice="publish" class="primary" '+(!count?'disabled':'')+'>Publish schedule · '+count+' teams</button> '+close;
      message(note);
    }
    async function readReview(note=''){
      const result=await send(url+'/schedule',{action:'review'});
      if(!active())return;
      if(!result.review)throw Error('Could not load payment review.');
      review=result.review;
      selectedIds=new Set(review.unpaid.filter(r=>selectedIds.has(r.id)).map(r=>r.id));
      draw(note);
    }
    function payment(r){
      paying=r;
      box.innerHTML='<h2>Record payment received</h2><p><strong>'+esc(r.name)+'</strong> · '+esc(r.division)+'</p><form><label>Amount received (USD)<input required name="amount" type="number" min="0.01" step=".01" value="'+(r.amountCents/100).toFixed(2)+'"></label><label>Receipt or transaction reference<input required name="reference" minlength="4" maxlength="120"></label><label>Received at<input type="datetime-local" name="received"></label><small>Leave the time blank to record a payment received now.</small>'+status+'<button class="primary" type="submit">Confirm payment received</button> '+(review?'<button type="button" data-choice="return">Back to review</button>':close)+'</form>';
    }
    async function run(fn){
      if(busy)return;
      busy=true;box.setAttribute('aria-busy','true');
      try{await fn();}catch(err){if(active())message(err.message);}finally{busy=false;box.removeAttribute('aria-busy');}
    }
    box.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
    box.addEventListener('change',e=>{
      const id=e.target.dataset.include;if(!id||busy)return;
      if(e.target.checked)selectedIds.add(id);else selectedIds.delete(id);
      const count=review.total-review.unpaid.length+selectedIds.size;
      const publish=box.querySelector('[data-choice=publish]');publish.disabled=!count;publish.textContent='Publish schedule · '+count+' teams';
    });
    box.addEventListener('click',e=>{
      const b=e.target.closest('button');if(!b||busy)return;
      if(b.dataset.pay){payment(review.unpaid.find(r=>r.id===b.dataset.pay));return;}
      if(b.dataset.choice==='return'){draw();return;}
      if(b.dataset.choice==='close'){box.close();return;}
      if(b.dataset.choice==='publish')void run(async()=>{
        const result=await send(url+'/schedule',{action:'publish',token:review.token,includeUnpaid:[...selectedIds]});
        if(result.review){review=result.review;selectedIds.clear();draw('Registrations or payments changed. Review the updated list before publishing.');return;}
        if(!result.published)throw Error('The schedule was not published.');
        box.close();await updated();const el=portal?.querySelector('[role=status]');if(el)el.textContent='Schedule published for '+result.teams+' teams.';
      });
    });
    box.addEventListener('submit',e=>{
      e.preventDefault();const values=new FormData(e.target);
      void run(async()=>{
        const paidAt=values.get('received');
        await send(url+'/registrations',{action:'VERIFY_PAYMENT',entryId:paying.id,reference:values.get('reference'),amountCents:Math.round(100*Number(values.get('amount'))),paidAt:(paidAt?new Date(paidAt):new Date()).toISOString()});
        if(review){await updated();await readReview('Payment recorded.');}else{box.close();await updated();}
      });
    });
    if(entry){const div=ev.divisions.find(d=>d.id===entry.divisionId);payment({id:entry.id,name:entry.name,division:div.name,amountCents:div.fee.amountCents});}
    else{box.innerHTML='<h2>Reviewing entries…</h2>'+status+close;void run(()=>readReview());}
  }

  window.openTournamentPaymentReview=openDrawDialog;
  function entries(e){
    return '<h3>'+esc(e.name)+'</h3><p>'+e.entries.length+' registered · '+e.entries.filter(r=>r.checkedIn).length+' checked in</p>'+
      (e.entries.map(r=>'<article class="lw-row"><strong>'+esc(r.name)+'</strong><p>'+esc(e.divisions.find(d=>d.id===r.divisionId)?.name)+' · '+esc(r.payment.toLowerCase())+'</p>'+
      (r.kind==='TEAM'?'<details><summary>Players and pit staff</summary><p>Players · '+esc((r.players||[]).join(', ')||'None')+'</p><p>Pit staff · '+esc((r.staff||[]).join(', ')||'None')+'</p></details>':'')+
      (e.ranked && r.payment!=='PAID' && e.divisions.some(d=>d.id===r.divisionId && d.fee?.amountCents>0)?btn('pay-entry','Payment received',r.id):'')+
      (r.checkedIn?'✓ Checked in':btn('checkin','Check in',r.id))+'</article>').join('')||'<p>No registrations yet.</p>')+'<details class="lw-row"><summary>Add manual entry</summary><form data-lw-manual><label>Division<select name="divisionId">'+e.divisions.map(d=>option(d.id,d.name,'')).join('')+'</select></label><label>Entry name<input name="name" minlength="2" maxlength="80" required></label><label>Reason for manual registration<input name="reason" maxlength="500" required></label><button>Add entry</button></form></details>'+
      '<p class="lw-schedule-note">'+(e.schedulePublished?'The tournament schedule is published. You can rebuild it before play starts.':'Generate the prelim schedule from registered and manually entered teams.')+'</p>'+
      btn('schedule',e.schedulePublished?'Rebuild tournament schedule':'Generate tournament schedule',e.id,'primary')+
      divisionStandings(e)+eventControl(e,'Open tournament workspace');
  }
  function results(e){
    const d=e.divisions.find(d=>d.id===division)||e.divisions[0];
    if(!d)return '<p>No divisions configured.</p>';
    const rows=e.entries.filter(r=>r.divisionId===d.id);
    return '<h3>'+esc(e.name)+'</h3>'+eventControl(e,'Open tournament scores','scores')+
      (!e.ranked||!(e.seriesId||e.seasonId)?'':'<form data-lw-results><label>Official placements<select data-lw-select="resultDivision">'+e.divisions.map(i=>option(i.id,i.name,d.id)).join('')+'</select></label>'+
      rows.map(r=>'<label>'+esc(r.name)+'<input aria-label="Place for '+esc(r.name)+'" type="number" min="1" max="256" name="'+esc(r.id)+'" value="'+esc(e.results[d.id]?.find(x=>x.entryId===r.id)?.place??'')+'"></label>').join('')+
      (rows.length?'<button class="primary">Publish official placements</button>':'<p>No entries for this division.</p>')+'</form>');
  }
  function render(){
    if(!portal?.isConnected)return;
    const leagues=[...portal.parentNode.querySelectorAll('.fm-league-id')];
    const e=data.events.find(e=>e.id===eventId);
    const body=e&&detail?btn('back','‹ Back')+(detail==='entries'?entries(e):results(e)):tab==='Overview'?overview():tab==='Events'?events():tab==='Standings'?standings():payments();
    portal.innerHTML='<div class="lw-banner">'+(data.logo?'<img alt="" src="'+esc(data.logo)+'">':'')+'<div><small>League organizer</small><h1>'+esc(data.league.name)+'</h1></div></div>'+
      '<a class="secondary" href="/game-time/fields/'+encodeURIComponent(selected)+'">Open league community</a><div class="lw-switch"><label>League<select data-lw-select="league">'+leagues.map(el=>option(el.value,el.closest("article")?.querySelector("h2")?.textContent||el.value,selected)).join('')+'</select></label>'+'<button type="button" class="secondary" data-route="field-bookings" data-booking-league="'+esc(selected)+'">League bookings</button>'+housePlaylist+org('league','Create league')+'</div>'+
      '<nav aria-label="League sections">'+['Overview','Events','Standings','Payments'].map(t=>btn('tab',t,t,t===tab?'selected':'')).join('')+'</nav><div class="lw-body">'+body+'</div><p role="status"></p>';
    portal.parentElement.classList.toggle('lw-settings',tab==='Payments');
    for(const input of leagues)input.closest('article')?.classList.toggle('lw-current',input.value===selected);
  }
  function error(e){const el=portal?.querySelector('[role=status]');if(el)el.textContent=e.message;}
  document.addEventListener('click',e=>{
    const b=e.target.closest('[data-lw]');if(!b||!portal?.contains(b))return;
    const a=b.dataset.lw,v=b.dataset.value;
    if(a==='retry'){void load();return;}
    if(a==='tab'){tab=v;reset();}
    else if(a==='back'){eventId=detail='';}
    else if(a==='schedule'||a==='pay-entry'){
      const ev=data.events.find(row=>row.id===(a==='schedule'?v:eventId));
      if(ev)openDrawDialog(ev,a==='pay-entry'?ev.entries.find(r=>r.id===v):null);
      return;
    }
    else if(a==='filter')filter=v;
    else if(a==='program'){program=v;tab='Events';}
    else if(a==='entries'||a==='results'){detail=a;eventId=v;division='';}
    else{
      if(a==='CONNECT'&&!confirm('Connect the PayPal business account that should receive this league’s entry fees?'))return;
      if(a==='DISCONNECT'&&!confirm('Disconnect this league’s PayPal account and stop new paid checkouts?'))return;
      const league=selected;
      b.disabled=true;
      void request(endpoint(),a==='checkin'?{action:'CHECK_IN',eventId,entryId:v}:{action:a,consent:a==='CONNECT'}).then(r=>{
        if(league!==selected||!portal?.isConnected)return;
        if(r.url)window.top.location.href=r.url;else void load();
      }).catch(error).finally(()=>{b.disabled=false;});return;
    }
    render();
  },true);
  root.addEventListener('change',e=>{
    const el=e.target;if(!el.matches('[data-lw-select]'))return;
    if(el.dataset.lwSelect==='league'){selected=el.value;tab='Overview';reset();void load();return;}
    if(el.dataset.lwSelect==='program'){program=el.value;division='';}else division=el.value;
    render();
  });
  root.addEventListener('submit',e=>{
    if(e.target.matches('[data-lw-manual]')){
      e.preventDefault();
      const form=e.target,values=new FormData(form),button=form.querySelector('button');
      const ev=data.events.find(row=>row.id===eventId);
      const d=ev.divisions.find(d=>d.id===values.get('divisionId'));
      button.disabled=true;
      void request('/api/game-time/player/community-events/'+encodeURIComponent(eventId)+'/registrations',{
        action:'MANUAL_REGISTER',kind:d.kind,divisionId:d.id,name:values.get('name'),reason:values.get('reason')
      }).then(load).catch(error).finally(()=>button.disabled=false);
      return;
    }
    if(!e.target.matches('[data-lw-results]'))return;e.preventDefault();
    const event=data.events.find(row=>row.id===eventId),form=e.target;
    const results=Array.from(new FormData(form)).filter(([,v])=>v).map(([entryId,v])=>({entryId,place:Number(v)}));
    if(!results.length){error(Error('Enter at least one finishing place.'));return;}
    if(!confirm('Publish these official placements to league standings?'))return;
    const button=form.querySelector('button');button.disabled=true;
    void request('/api/game-time/player/events/'+encodeURIComponent(eventId)+'/series-results',{divisionId:division||event.divisions[0].id,revision:event.revision,results,confirmation:'OFFICIAL_FINAL_PLACEMENTS'}).then(load).catch(error).finally(()=>button.disabled=false);
  });
  function feeLink(){
    document.querySelectorAll('[data-registration-prefix]').forEach(box=>{
      const key=box.querySelector('select[id$="organizerKey"]')?.value||'';
      const id=key.startsWith('LEAGUE:')?key.slice(7):'';
      const fee=box.querySelector('input[id$="earlyPriceCents"]');
      const old=box.querySelector('.lw-fee');if(!id||!fee){old?.remove();return;}
      if(old?.dataset.id===id)return;
      old?.remove();const link=document.createElement('a');link.className='lw-fee';link.dataset.id=id;link.target='_blank';link.rel='noopener';link.href='/game-time-controller/index.html?leaguePortal='+encodeURIComponent(id);link.textContent='League payment settings';
      fee.parentElement.after(link);
      void request('/api/game-time/leagues/'+encodeURIComponent(id)+'/workspace?section=payments').then(p=>{link.textContent=(p.enabled?(p.state==='CONNECTED'?'PayPal connected':'Connect league PayPal'):'Paid checkout awaiting PayPal approval')+' · Payment settings';}).catch(()=>{});
    });
  }
  new MutationObserver(()=>{mount();feeLink();}).observe(document.body,{childList:true,subtree:true});
  mount();feeLink();
})();
