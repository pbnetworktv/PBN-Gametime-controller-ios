// Page membership comes from the signed-in Field Manager controller.
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const key = s => s.type + ':' + s.id;
const type = s => s.type === 'LEAGUE' ? 'League' : 'Venue';
const api = id => '/api/game-time/field-community/' + encodeURIComponent(id);
const initials = s => String(s || 'PBN').trim().split(/\s+/).map(p=>p[0]).slice(0,2).join('').toUpperCase();
const day = d => /^\d{4}-\d\d-\d\d$/.test(d) ? new Date(d+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric'}) : '';
const safeImg = url => typeof url==='string' && /^(?:\/(?!\/)|https:\/\/|data:image\/(?:png|webp|jpeg);base64,)/i.test(url) ? esc(url) : '';
const paths={
  menu:'M3 5h18M3 12h18M3 19h18',close:'M6 6l12 12M18 6 6 18',plus:'M12 5v14M5 12h14',
  add:'M8 3h8q5 0 5 5v8q0 5-5 5H8q-5 0-5-5V8q0-5 5-5ZM12 8v8M8 12h8',
  bell:'M5 11a7 7 0 1 1 14 0c0 5 2 5 2 7H3c0-2 2-2 2-7ZM10 21q2 2 4 0M12 4V2',
  home:'m3 10 9-8 9 8v9q0 2-2 2h-4v-8H9v8H5q-2 0-2-2Z',
  calendar:'M6 5h12q3 0 3 3v10q0 3-3 3H6q-3 0-3-3V8q0-3 3-3ZM3 10h18M8 3v4M16 3v4M8 14h2m4 0h2m-8 3h2',
  events:'M6 3h12v6a6 6 0 0 1-12 0ZM6 5H2q0 7 5 7m11-7h4q0 7-5 7M12 15v3M8 21h8M10 18h4l2 3H8Z',
  clock:'M20.5 13a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0ZM10 1.5h4M12 5V2M19 7l1.7-2M12 13l3-4',
  pin:'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 0 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  flag:'M5 22V3q4-2 8 0t7 0v10q-3 2-7 0t-8 0',check:'m4 13 5 5L20 6',
  photo:'M6 3h12q3 0 3 3v12q0 3-3 3H6q-3 0-3-3V6q0-3 3-3ZM3 17l5-5 4 4 4-4 5 5M16 8a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0',
  sliders:'M3 7h3m5 0h10M3 17h10m5 0h3M11 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0ZM18 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Z',
  heart:'M12 21 3.6 12.6C-2 6.8 5.6-1 12 6.2c6.4-7.2 14 0.6 8.4 6.4Z',
  message:'M21 11.8a9 9 0 0 1-13.3 8L3 21l1.3-4.6A9 9 0 1 1 21 11.8Z',
  edit:'m3 21 1.5-5L17 3.5a2.5 2.5 0 0 1 3.5 3.6L8 19.5 3 21Zm12-15.5L18.5 9',
  music:'M9 17V5l12-3v13M9 17c0 4-6 5-6 1s6-5 6-1Zm12-2c0 4-6 5-6 1s6-5 6 1Z',
  person:'M15.8 7a3.8 3.8 0 1 1-7.6 0 3.8 3.8 0 1 1 7.6 0ZM4 21a8 8 0 0 1 16 0Z',
  pages:'M3 3h7v7H3ZM14 3h7v7h-7ZM3 14h7v7H3ZM14 14h7v7h-7Z'
};
const icon = n => `<svg viewBox="0 0 24 24" aria-hidden="true" stroke="currentColor" stroke-width="1.9" fill="none" stroke-linejoin="round" stroke-linecap="round"><path d="${paths[n]}"/></svg>`;
const btn=(name,label,action)=>`<button type="button" aria-label="${label}" data-op="${action}" class="op-icon">${icon(name)}</button>`;
const live='<span class="op-live">Live</span>';
const entry=(pic,label,attrs,desc='',suffix='')=>`<button type="button" class="op-entry" ${attrs}><span>${icon(pic)}</span><b>${esc(label)}${desc?'<small>'+esc(desc)+'</small>':''}</b>${suffix}</button>`;
const create=()=>entry('pin','Create a venue','data-op="venue"','Find or add a field for verification',icon('plus'))+entry('flag','Create a league','data-op="league"','',icon('plus'));
const nav=(route,mobile)=>{
  const current=['command-home','field-bookings','all-events'].includes(route)?route:['event-dashboard','event-settings','fields','teams','standings','playoffs','staff','master-schedule','schedule-builder','publishing','divisions'].includes(route)?'all-events':'';
  return `<nav class="${mobile?'bottom-nav desk-bottom-nav':'desk-desktop-nav'} op-tabs" aria-label="Primary navigation">${[['command-home','Home','home'],['field-bookings','Calendar','calendar'],['all-events','Events','events']].map(([target,label,name])=>`<button type="button" data-route="${target}" ${current===target?'class="active" aria-current="page"':''}>${mobile?icon(name):''}<span>${label}</span></button>`).join('')}</nav>`;
};
const pageLink=(id,name)=>`<button type="button" data-op="page" data-key="${esc(id)}">${esc(name)}</button>`;
const venueLink=v=>`<a href="/game-time/app/map/communities/${encodeURIComponent(v.id)}" target="_blank" rel="noopener">${esc(v.name)}</a>`;
const avatar=name=>`<span class="op-avatar">${esc(initials(name))}</span>`;
const currentEvent=c=>c.active && c.route!=='live-controller' && c.route!=='training-controller';
const ownerName=c=>c.member?.screenName || [c.member?.firstName,c.member?.lastName].filter(Boolean).join(' ') || 'Your account';
export function createManagerShell({context,route,request,toast,calendar,posted,createLeague,createVenue,createEvent}) {
  let enabled=false, account='', pageCache=new Map(), loading=new Map(), root, lastFocus, busy=false;
  const panel=document.createElement('dialog');
  panel.className='op-panel';
  panel.setAttribute('aria-labelledby','op-title');
  document.body.append(panel);
  const preferences=()=> 'pbn:manager:' + context().member?.id + ':';
  function remember(k,v){try{localStorage.setItem(preferences()+k,JSON.stringify(v))}catch{}}
  function read(k){try{return JSON.parse(localStorage.getItem(preferences()+k))}catch{return null}}
  function scopes(){
    const order=read('order');
    const index=s=>Array.isArray(order)?order.indexOf(key(s)):-1;
    return [...context().scopes].sort((a,b)=>(index(a)<0?Infinity:index(a))-(index(b)<0?Infinity:index(b)));
  }
  const find=id=>context().scopes.find(s=>key(s)===id);
  function close(){
    if(panel.open)panel.close();
    panel.replaceChildren();
    document.body.classList.remove('op-locked');
    root?.querySelector('[data-op=menu]')?.setAttribute('aria-expanded','false');
    if(lastFocus?.isConnected)lastFocus.focus({preventScroll:true});
    lastFocus=null;
  }
  function sync(ok){
    enabled=ok;
    if(!ok || context().stamp!==account){
      close();account=ok?context().stamp:'';
      pageCache=new Map();loading=new Map();busy=false;
    }
  }
  const current=stamp=>enabled && stamp===account && context().stamp===stamp;
  function popup(title,html,drawer=false){
    if(!panel.open)lastFocus=document.activeElement;
    panel.className='op-panel'+(drawer?' op-drawer':'');
    panel.innerHTML=`<div class="op-top"><h2 id="op-title">${title}</h2>${btn('close','Close','close')}</div><div class="op-content">${html}</div>`;
    if(!panel.open)panel.showModal();
    panel.scrollTop=0;
    document.body.classList.add('op-locked');
    panel.querySelector('[data-op=close]').focus({preventScroll:true});
  }
  panel.addEventListener('cancel',e=>{e.preventDefault();if(!busy)close()});
  panel.addEventListener('click',e=>{
    if(e.target!==panel||busy)return;
    const box=panel.getBoundingClientRect();
    if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)close();
  });
  let start;
  panel.addEventListener('touchstart',e=>{start=e.target.closest('.op-shortcuts')?null:e.touches[0]},{passive:true});
  panel.addEventListener('touchend',e=>{
    const end=e.changedTouches[0];
    if(!busy && start && panel.classList.contains('op-drawer') && start.clientX-end.clientX>65 && Math.abs(start.clientY-end.clientY)<42) close();
  },{passive:true});
  function header(){
    return `<header class="desk-header op-header"><div class="desk-header-inner">
      ${btn('menu','Open menu','menu')}
      <button type="button" class="desk-brand" data-route="command-home" aria-label="Field Manager home"><span class="desk-logo-art"><img src="/nda-brand/game-time-logo.png" alt="PBN Game Time"></span><span class="desk-controller-word">Field<br>Manager</span></button>
      ${nav(context().route,false)}<div class="op-actions">${btn('add','Create','create')}${btn('bell','Activity','alerts')}</div></div></header>`;
  }
  function footer(){
    const c=context();
    return (currentEvent(c)?`<button class="op-return" data-route="live-controller">${live}<b>${esc(c.label)}</b><strong>${icon('clock')} Controller</strong></button>`:'')+nav(c.route,true);
  }
  function logo(s){
    const link=safeImg(pageCache.get(key(s))?.board?.field?.logoUrl||s.logoUrl);
    return `<span class="op-mark ${s.type==='FIELD'?'op-venue':''}" data-op-logo="${esc(key(s))}">${esc(initials(s.name))}${link?`<img src="${link}" alt="">`:''}</span>`;
  }
  function drawer(){
    const c=context(), list=scopes();
    popup('Menu',`<button type="button" class="op-profile" data-route="settings">${avatar(ownerName(c))}<b>${esc(ownerName(c))}<small>Field Manager</small></b>${icon('person')}</button>
      ${list.length?`<div class="op-between"><h3>Your shortcuts</h3>${list.length>1?'<button data-op="edit">Edit</button>':''}</div>
        <div class="op-shortcuts">${list.map(s=>`<button data-op="page" data-key="${esc(key(s))}">${logo(s)}<b>${esc(s.name)}</b><small>${type(s)}</small></button>`).join('')}</div>`:''}
      <div class="op-group">${list.length>1?entry('home','All updates','data-op="all"','Posts from all your pages'):''}
      ${entry('clock','Controller',c.active?'data-route="live-controller"':'data-route="match-control"',c.active?c.label:'',c.active?live:'')}
      ${c.staff?entry('person','Your staff assignment','data-action="resume-staff-role"'):''}</div>
      <div class="op-group"><h3>Manage pages</h3>${create()}</div>
      <div class="op-group">${list.some(s=>s.type==='FIELD')?entry('pin','Venue tools','data-route="field-hub"'):''}
      ${list.some(s=>s.type==='LEAGUE')?entry('events','League tools','data-route="event-library"'):''}
      ${entry('music','Field playlists','data-route="field-playlists"')}
      ${entry('sliders','Settings','data-route="settings"')}
      ${entry('pages','All tools and guides','data-route="role-choice"')}</div>`,true);
    root?.querySelector('[data-op=menu]')?.setAttribute('aria-expanded','true');
    for(const s of list) if(!s.logoUrl&&!pageCache.has(key(s)))load(s).then(refreshLogos);
  }
  function refreshLogos(){
    if(!panel.open)return;
    for(const el of panel.querySelectorAll('[data-op-logo]:not(:has(img))')){
      const s=find(el.dataset.opLogo);
      if(s && pageCache.get(key(s))?.board?.field?.logoUrl)el.outerHTML=logo(s);
    }
  }
  function edit(){
    popup('Edit shortcuts','<p>Choose a page to move it to the front.</p>'+scopes().map((s,i)=>entry(s.type==='FIELD'?'pin':'flag',s.name,`data-op="first" data-key="${esc(key(s))}"`,type(s),i?'':icon('check'))).join('')+'<button class="op-primary" data-op="menu">Done</button>');
  }
  function eventPicker(){
    const list=scopes();
    if(list.length===1){close();createEvent(list[0]);return}
    popup(list.length?'Who is hosting?':'Create a page first',list.length?list.map(s=>entry(s.type==='FIELD'?'pin':'flag',s.name,`data-op="host" data-key="${esc(key(s))}"`,type(s))).join(''):create());
  }
  function actions(){
    popup('Create',entry('events','Run a tournament','data-action="game-day"','Today or a future date')+(scopes().length?entry('edit','Post an update','data-op="write"')+entry('calendar','New event','data-op="event"'):'')+create());
  }
  // Limit initial fan-out for operators with many pages. Reuse reads during
  // the controller's auth, calendar and staff refresh renders.
  let queue=[], inflight=0;
  function pump(){while(queue.length&&inflight<3){inflight++;queue.shift()().finally(()=>{inflight--;pump()})}}
  function load(s){
    const id=key(s),stamp=account,cache=pageCache,work=loading;
    if(work.has(id))return work.get(id);
    if(Date.now()-(cache.get(id)?.read||0)<30000)return Promise.resolve();
    const task=new Promise(resolve=>{
      queue.push(async()=>{
        try{
          if(!current(stamp)||!find(id))return;
          const [board,dates]=await Promise.allSettled([request(api(s.id)),calendar(s,()=>current(stamp)&&!!find(id))]);
          if(current(stamp)&&find(id))cache.set(id,{read:Date.now(),board:board.value,dates:dates.value,error:board.status==='rejected'||dates.status==='rejected'});
        }finally{work.delete(id);resolve()}
      });
    });
    work.set(id,task);pump();return task;
  }
  const updates=()=>scopes().flatMap(s=>(pageCache.get(key(s))?.dates?.agreements||[]).filter(a=>
    (a.status==='Pending'||a.status==='Approved'&&a.offer)&&(a.due||'FIELD')===s.type
  ).map(a=>entry('calendar',a.title||'Review date request',`data-route="field-bookings" data-home-type="${s.type}" data-home-id="${esc(s.id)}" data-booking-agreement="${esc(a.id)}"`,s.name+' · '+(s.type==='FIELD'?a.leagueName:a.fieldName))));
  function alerts(){
    const stamp=account;
    popup('Activity','<div data-op-updates>Checking requests…</div>'+entry('calendar','Calendar and bookings','data-route="field-bookings"')+entry('pages','All activity','data-route="account-activity"'));
    Promise.all(scopes().map(load)).then(()=>{
      const dest=panel.querySelector('[data-op-updates]');
      if(!dest||!current(stamp))return;
      const pending=updates();
      dest.innerHTML=(context().staff?entry('person','Your staff assignment','data-action="resume-staff-role"'):'')+pending.join('')+
        (scopes().some(s=>pageCache.get(key(s))?.error)?'<p>Some updates could not load.</p>':pending.length?'':'<p>No pending date requests.</p>');
    });
  }


  const pageByline=(s,p)=>p.kind==='COMMUNITY'?esc(p.authorName):pageLink(key(s),s.name)+
    (p.taggedVenue?' at '+(find('FIELD:'+p.taggedVenue.id)?pageLink('FIELD:'+p.taggedVenue.id,p.taggedVenue.name):venueLink(p.taggedVenue)):'');
  function stories(c){
    const cards=[],ids=new Set();
    const add=(title,where,date,attr,image)=>{
      const label=day(date);
      if(!label || date<c.today)return;
      cards.push({date,html:`<button type="button" class="op-event" ${attr}><img alt="" src="/field-board-scenes/v1/${image}.webp"><span>${esc(label)}</span><b>${esc(title)}<small>${esc(where)}</small></b></button>`});
    };
    for(const {event:e,local,id,pending} of c.events){
      if(/cancel|completed|deleted|final/i.test(e.status||''))continue;
      const date=e.startDate||e.date;
      const when=date<c.today&&e.endDate>=c.today?c.today:date;
      if(when>=c.today)ids.add(id);
      add(e.name,e.venue,when,pending?'data-route="all-events"':`data-action="${local?'resume-saved-session':'open-remote-event'}" data-event-id="${esc(id)}"`,'tournament-airball');
    }
    for(const s of scopes()){
      const cal=pageCache.get(key(s))?.dates;
      for(const row of [...(cal?.bookings||[]),...(cal?.agreements||[]).filter(a=>a.status==='Approved')]){
        const id=row.eventId||row.id;
        if(ids.has(id))continue;
        ids.add(id);
        add(row.title,row.fieldName||s.name,row.date,`data-route="field-bookings" data-home-id="${esc(s.id)}" data-home-type="${s.type}" data-booking-day="${esc(row.date)}"${row.status==='Approved'?' data-booking-agreement="'+esc(row.id)+'"':''}`,'ozark-woodsball');
      }
    }
    for(const p of c.posts){
      if(p.kind!=='EVENT'||p.state!=='PUBLISHED'||ids.has(p.tournamentId)||!find('FIELD:'+p.fieldId))continue;
      add(p.title,p.fieldName,p.startsAt?.slice(0,10),`data-op="page" data-key="FIELD:${esc(p.fieldId)}"`,'community-pro-shop');
    }
    return cards.sort((a,b)=>a.date.localeCompare(b.date)).slice(0,12).map(x=>x.html).join('')+
      `<button type="button" class="op-new" data-op="event">${icon('plus')}New event</button>`;
  }
  function home(){
    const c=context(),has=!!c.scopes.length;
    return `<div class="op-home" data-desk-view="dashboard">
      ${c.error?'<div class="op-block" role="alert">'+esc(c.error)+'<button data-action="retry-home-scopes">Retry</button></div>':''}
      ${c.staff?entry('person','Your staff assignment','data-action="resume-staff-role"'):''}
      ${has?`<div class="op-compose">${avatar(ownerName(c))}<button data-op="write" class="op-prompt">Share an update…</button>${btn('photo','Add a photo','photo')}</div>`:
      `<div class="op-block"><h2>Welcome, ${esc(c.member?.firstName||ownerName(c))}</h2><p>Set up a page to post updates and schedule events.</p>${create()}${entry('clock','Controller','data-route="match-control"')}${entry('person','Join event staff','data-route="join-staff"')}</div>`}
      <div data-op-pending></div>
      <div class="op-stories" aria-label="Upcoming dates" ${has||c.events.length?'':'hidden'}>${stories(c)}</div>
      <div data-op-feed>${has?'<p role="status">Loading updates…</p>':''}</div></div>`;
  }
  function entries(){
    const rows=[];
    for(const s of scopes()){
      const data=pageCache.get(key(s))?.board;
      if(!data?.canPost||data.field?.id!==s.id)continue;
      for(const p of [...(data.communityPosts||[]),...(data.officialPosts||[])])rows.push({s,p});
    }
    return rows.sort((a,b)=>String(b.p.createdAt).localeCompare(String(a.p.createdAt)));
  }
  function card({s,p}){
    const image=safeImg(p.photoUrls?.[0]||p.flyerUrl);
    const attrs=`data-key="${esc(key(s))}" data-post="${esc(p.id)}"`;
    const date=new Date(p.createdAt);
    return `<article class="op-card"><div class="op-byline">${logo(s)}<div>${pageByline(s,p)}<small>${esc(date.toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}))} · ${type(s)}</small></div></div>
      ${p.title?'<h3>'+esc(p.title)+'</h3>':''}${p.body?'<p>'+esc(p.body)+'</p>':''}
      ${image?`<img loading="lazy" src="${image}" alt="Post from ${esc(s.name)}">`:''}
      <div class="op-engage"><button data-op="like" ${attrs} aria-pressed="${p.myReaction==='UP'}">${icon('heart')} ${p.likes||0} likes</button>
      <button data-op="comments" ${attrs}>${icon('message')} ${p.comments?.length||0} comments</button>
      <button data-op="page" data-key="${esc(key(s))}">${p.poll?'View poll':'Page'}</button></div></article>`;
  }
  let limit=16;
  function paint(){
    const home=root?.querySelector('.op-home');
    if(!home||!enabled)return;
    const feed=home.querySelector('[data-op-feed]'), list=scopes(),rows=entries();
    const pending=updates(),alerts=root.querySelector('[data-op=alerts]');
    const failed=list.some(s=>pageCache.get(key(s))?.error);
    const waiting=list.some(s=>!pageCache.has(key(s)));
    const carousel=home.querySelector('.op-stories'),offset=carousel.scrollLeft;
    if(alerts)alerts.classList.toggle('op-unread',!!pending.length);
    home.querySelector('[data-op-pending]').innerHTML=pending.slice(0,2).join('')+(pending.length>2?'<button data-op="alerts">All date requests</button>':'');
    carousel.innerHTML=stories(context());carousel.scrollLeft=offset;
    feed.innerHTML=(failed?'<div class="op-block">Some updates could not load. <button data-op="refresh">Retry</button></div>':'')+
      rows.slice(0,limit).map(card).join('')+(rows.length>limit?'<button class="op-more" data-op="more">Show more</button>':'')+
      (waiting?'<p role="status">Loading updates…</p>':!rows.length&&list.length&&!failed?'<div class="op-block"><h3>Community updates</h3><p>Posts from your venues and leagues will appear here.</p><button data-op="write">Create a post</button></div>':'');
  }
  function mount(app){
    root=app;
    const button=app.querySelector('[data-op=menu]');
    button?.setAttribute('aria-expanded',String(panel.open&&panel.classList.contains('op-drawer')));
    const home=app.querySelector('.op-home');
    if(!home)return;
    paint();
    const stamp=account;
    const tasks=scopes().map(load);
    if(tasks.length)Promise.all(tasks).then(()=>{
      if(current(stamp)&&home.isConnected){paint();refreshLogos()}
    });
  }
  function write(withPhoto=false){
    const list=scopes(), c=context(),stamp=account;
    if(!list.length)return actions();
    const preferred=find(c.selected)||find(read('author'))||list[0];
    const fields=new Map(c.fields.map(v=>[v.id,v]));
    const label=v=>[v.name,v.city,v.state].filter(Boolean).join(' · ');
    popup('Create post',`<form class="op-form">
      <label>Posting as<select name="author">${list.map(s=>`<option value="${esc(key(s))}" ${s===preferred||key(s)===key(preferred)?'selected':''}>${esc(s.name)} · ${type(s)}</option>`).join('')}</select></label>
      <div data-at><label>At a venue (optional)<input type="search" autocomplete="off" name="search" maxlength="150" placeholder="Search by field or city"></label><div class="op-suggestions"></div></div>
      <div class="op-byline" aria-live="polite"></div>
      <textarea rows="5" name="body" maxlength="4000" aria-label="Update" placeholder="What’s happening?"></textarea>
      <label class="op-photo">${icon('photo')} Add photos<input name="photos" type="file" accept="image/jpeg,image/png,image/webp" multiple ${withPhoto?'':'hidden'}></label>
      <p role="alert"></p><button class="op-primary" type="submit">Publish post</button>
    </form>`);
    const form=panel.querySelector('form'),f=form.elements,search=f.search,choices=form.querySelector('.op-suggestions'),status=form.querySelector('[role=alert]');
    let venue=null;
    function preview(){
      const s=find(f.author.value);
      if(!s)return;
      form.querySelector('[data-at]').hidden=s.type!=='LEAGUE';
      form.querySelector('.op-byline').innerHTML=logo(s)+'<b>'+esc(s.name)+(venue?' at '+esc(venue.name):'')+'</b>';
    }
    f.author.onchange=()=>{venue=null;search.value='';choices.innerHTML='';preview()};
    search.oninput=()=>{
      venue=null;preview();
      const term=search.value.trim().toLowerCase();
      choices.innerHTML=term?Array.from(fields.values()).filter(v=>label(v).toLowerCase().includes(term)).slice(0,10).map(v=>`<button type="button" data-venue="${esc(v.id)}">${esc(label(v))}</button>`).join('')||'<p>No matching venues.</p>':'';
    };
    choices.onclick=e=>{
      const b=e.target.closest('[data-venue]');
      if(!b)return;
      venue=fields.get(b.dataset.venue);search.value=label(venue);choices.replaceChildren();preview();
    };
    f.photos.onchange=()=>{f.photos.hidden=false};
    preview();
    form.onsubmit=async e=>{
      e.preventDefault();
      const s=find(f.author.value),files=Array.from(f.photos.files),body=f.body.value.trim();
      if(busy||!current(stamp))return;
      if(!s){status.textContent='Reopen this post and choose an available page.';return}
      if(!body&&!files.length){status.textContent='Write an update or choose a photo.';return}
      if(search.value.trim()&&!venue){status.textContent='Pick a venue from the results or clear the search.';return}
      if(files.length>4||files.some(file=>file.size<1||file.size>5242880||!['image/jpeg','image/png','image/webp'].includes(file.type))){status.textContent='Choose up to four JPG, PNG or WebP photos, each up to 5 MB.';return}
      const taggedVenueId=venue?.id;
      busy=true;panel.querySelectorAll('button,input,textarea,select').forEach(b=>b.disabled=true);
      try{
        const photoIds=[];
        for(const file of files){
          if(!current(stamp))return;
          status.textContent='Uploading photos…';
          const upload=new FormData();upload.append('file',file);
          const response=await fetch(api(s.id)+'/photos',{method:'POST',credentials:'same-origin',body:upload,signal:AbortSignal.timeout(30000)});
          const result=await response.json();
          if(!response.ok||!result.data?.id)throw Error(result.error||'Could not upload photo.');
          photoIds.push(result.data.id);
        }
        if(!current(stamp))return;
        status.textContent='Publishing…';
        await request(api(s.id),{method:'POST',body:JSON.stringify({action:'COMMUNITY_POST',body,photoIds,taggedVenueId})});
        if(!current(stamp))return;
        pageCache.delete(key(s));remember('author',key(s));close();posted(key(s));toast('Posted as '+s.name);
      }catch(error){status.textContent=error.message||'Could not publish.'}
      finally{if(current(stamp)){busy=false;panel.querySelectorAll('button,input,textarea,select').forEach(b=>b.disabled=false)}}
    };
  }
  function comments(s,p){
    popup('Comments',`<div class="op-thread">${(p.comments||[]).map(r=>`<p><b>${esc(r.name)}</b><br>${esc(r.body)}${safeImg(r.photoUrl)?`<img src="${safeImg(r.photoUrl)}" alt="Comment photo">`:''}</p>`).join('')||'<p>No comments yet.</p>'}</div>
      <form class="op-form"><label>Reply as ${esc(s.name)}<textarea required name="message" minlength="2" maxlength="750" rows="3"></textarea></label><p role="alert"></p><button class="op-primary" type="submit">Post reply</button></form>`);
    const form=panel.querySelector('form'), stamp=account;
    form.onsubmit=async e=>{
      e.preventDefault();
      const text=form.elements.message.value.trim();
      if(!text||busy||!current(stamp))return;
      form.querySelector('button').disabled=true;
      try{
        await request(api(s.id),{method:'POST',body:JSON.stringify({action:'VENUE_REPLY',postId:p.id,text})});
        if(!current(stamp))return;
        pageCache.delete(key(s));if(form.isConnected)close();await load(s);paint();
      }catch(error){form.querySelector('[role=alert]').textContent=error.message;form.querySelector('button').disabled=false}
    };
  }
  async function engage(b,s){
    const row=entries().find(r=>key(r.s)===key(s)&&r.p.id===b.dataset.post);
    if(!row)return;
    const p=row.p,stamp=account;
    if(b.dataset.op==='comments')return comments(s,p);
    b.disabled=true;
    try{
      const value=p.myReaction==='UP'?'NONE':'UP';
      await request(api(s.id),{method:'POST',body:JSON.stringify({action:'REACT',postId:p.id,value})});
      if(!current(stamp))return;
      p.myReaction=value;p.likes=Math.max(0,(p.likes||0)+(value==='UP'?1:-1));paint();
    }catch(error){if(current(stamp))toast(error.message)}finally{b.disabled=false}
  }
  document.addEventListener('click',event=>{
    if(!enabled||!current(account))return;
    const b=event.target.closest('button');
    if(!b||b.disabled||(!root?.contains(b)&&!panel.contains(b)))return;
    // Playlist and event tools use their own data-op buttons.
    if(!panel.contains(b) && !b.closest('.op-header,.op-home'))return;
    const op=b.dataset.op;
    if(!op){
      if(panel.contains(b)&&(b.dataset.route||b.dataset.action))close();
      return;
    }
    event.preventDefault();event.stopPropagation();
    const s=find(b.dataset.key);
    switch(op){
      case 'close':return close();
      case 'menu':return drawer();
      case 'alerts':return alerts();
      case 'create':return actions();
      case 'edit':return edit();
      case 'first':if(s)remember('order',[key(s),...scopes().map(key).filter(k=>k!==key(s))]);return edit();
      case 'venue':close();return createVenue();
      case 'league':close();return createLeague();
      case 'all':return route('command-home','all');
      case 'page':if(s)return route('command-home',key(s));break;
      case 'event':return eventPicker();
      case 'host':if(s){close();return createEvent(s)}break;
      case 'write':case 'photo':return write(op==='photo');
      case 'more':limit+=16;return paint();
      case 'refresh':pageCache.clear();return mount(root);
      case 'comments':case 'like':if(s)return engage(b,s);break;
    }
    close();toast('That page is no longer available.');
  },true);
  document.addEventListener('click',event=>{
    if(enabled&&event.target.closest('[data-venue-home][data-workspace-type="LEAGUE"] [data-write="post"], [data-venue-home][data-workspace-type="LEAGUE"] .gt-social-prompt, [data-venue-home][data-workspace-type="LEAGUE"] .gt-social-prompt-photo')){
      event.preventDefault();event.stopPropagation();write();
    }
  },true);
  document.addEventListener('error',e=>{if(e.target.matches?.('.op-mark img'))e.target.remove()},true);
  return {sync,header,footer,home,mount,close,eventPicker};
}
