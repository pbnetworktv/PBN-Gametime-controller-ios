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
    const hostRequest=e.stage==='Draft'?'<button type="button" class="secondary" data-route="field-bookings" data-booking-league="'+esc(selected)+'" data-booking-draft="'+esc(e.id)+'">Host agreement</button>':'';
    return '<article class="lw-card"><small>'+esc(e.stage)+'</small><h3>'+esc(e.name)+'</h3><p>'+esc(date(e.date))+' · '+esc(e.venue)+'</p><p>'+esc(e.divisions.map(d=>d.name).join(', '))+'</p><p>'+e.entries.length+' of '+e.capacity+' entries registered'+(e.stage==='Check-in'?' · '+remaining+' awaiting check-in':'')+'</p>'+action(e)+hostRequest+'</article>';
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
  function entries(e){
    return '<h3>'+esc(e.name)+'</h3><p>'+e.entries.length+' registered · '+e.entries.filter(r=>r.checkedIn).length+' checked in</p>'+
      (e.entries.map(r=>'<article class="lw-row"><strong>'+esc(r.name)+'</strong><p>'+esc(e.divisions.find(d=>d.id===r.divisionId)?.name)+' · '+esc(r.payment.toLowerCase())+'</p>'+
      (r.checkedIn?'✓ Checked in':btn('checkin','Check in',r.id))+'</article>').join('')||'<p>No registrations yet.</p>')+'<details class="lw-row"><summary>Add manual entry</summary><form data-lw-manual><label>Division<select name="divisionId">'+e.divisions.map(d=>option(d.id,d.name,'')).join('')+'</select></label><label>Entry name<input name="name" minlength="2" maxlength="80" required></label><label>Reason for manual registration<input name="reason" maxlength="500" required></label><button>Add entry</button></form></details>'+eventControl(e,'Open tournament workspace');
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
