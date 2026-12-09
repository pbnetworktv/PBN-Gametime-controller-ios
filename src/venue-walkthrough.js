/* Verified venue owners use the existing organizer and controller APIs. */
window.createVenueWalkthrough = function (options) {
  const {field, fields, member, organizers, defaultProfile, openWorkspace, leave} = options;
  const node=document.createElement('section');
  node.className='fm-panel venue-guide';
  const storageKey='venue-guide:'+member.id+':'+field.id;
  let draft={};
  try { draft=JSON.parse(sessionStorage.getItem(storageKey)||'{}') || {}; } catch {}
  const remember=()=>sessionStorage.setItem(storageKey,JSON.stringify(draft));
  let showName=false,profile={},choices=[],logo='',step='loading',busy=false;
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const input=(name,label,value='',type='text',attrs='required')=>'<label>'+esc(label)+'<input name="'+name+'" type="'+type+'" value="'+esc(value)+'" '+attrs+'></label>';
  const select=(name,label,items,value)=>'<label>'+esc(label)+'<select name="'+name+'">'+items.map(([key,title])=>'<option value="'+esc(key)+'"'+(String(key)===String(value)?' selected':'')+'>'+esc(title)+'</option>').join('')+'</select></label>';
  const list=items=>items.map(x=>[x,x]);
  const area=(name,label,value,max,hint)=>'<label>'+esc(label)+'<textarea name="'+name+'" rows="4" maxlength="'+max+'" placeholder="'+esc(hint)+'" required>'+esc(value)+'</textarea></label>';
  const action=(id,label)=>'<button type="button" class="secondary" data-guide="'+id+'">'+esc(label)+'</button>';
  async function post(path,body) {
    const response=await fetch(path,{method:'POST',credentials:'same-origin',headers:body instanceof FormData?{}:{'Content-Type':'application/json'},body:body instanceof FormData?body:JSON.stringify(body)});
    const result=await response.json();
    if(!response.ok) throw Object.assign(Error(result.error||'Could not save. Try again.'),{status:response.status});
    return result.data;
  }
  const hub=body=>post('/api/fields/hub',{...body,fieldId:field.id});
  const steps=['hours','website','logo','services','bio'];
  const leagues=()=>organizers().leagues||[];
  const league=()=>leagues().find(l=>l.id===profile.leagueId);
  const sites=fields.filter(f=>Number.isFinite(f.latitude)&&Number.isFinite(f.longitude));
  const selectedSite=()=>sites.find(f=>f.id===(draft.site||field.id));
  const days=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
  const profileComplete=()=>steps.every(k=>k==='logo'?logo||profile.logo:profile[k]!==undefined);
  node.guideStatus=()=>({complete:profileComplete(),leagueId:league()?.id,hasLeague:Boolean(league()),hasEvent:Boolean(league() && (options.nextEvent(profile.leagueId)||draft.eventId))});
  node.openStep=kind=>{
    if(kind==='profile')return go('hours');
    draft.intent=kind;
    go(!league()?(draft.step==='contact'?'contact':'league'):kind==='events'?(stages.includes(draft.step)?draft.step:'basics'):'ready');
  };
  function dashboard(){options.dashboard(!profile.toured);}
  node.finishTour=async()=>{await save('toured',true);};
  function hoursForm(){
    const previous=!profile.week && (profile.hours || (!profile.resetId && field.details?.hours));
    return (previous?'<p>Current hours: '+esc(previous)+'</p>'+action('keep-hours','Keep these hours'):'')+
      days.map((day,i)=>{
        const slot=profile.week?.[i];
        const times=['open','close'].map((key,j)=>'<label>'+['Opens','Closes'][j]+'<input aria-label="'+day+' '+key+'" type="time" required name="'+key+i+'" value="'+esc(slot?.[key]||['09:00','17:00'][j])+'"'+(slot?'':' disabled')+'></label>').join('');
        return '<div class="guide-day"><label class="guide-day-switch"><strong>'+day+'</strong><span data-status>'+ (slot?'Open':'Closed')+'</span><input type="checkbox" role="switch" aria-label="'+day+' open" name="day'+i+'"'+(slot?' checked':'')+'></label><div class="guide-times"'+(slot?'':' hidden')+'>'+times+'</div></div>';
      }).join('');
  }
  node.addEventListener('change',e=>{
    if(e.target.name==='limitStaff'){node.querySelector('[name=maxStaff]').disabled=!e.target.checked;return;}
    const row=e.target.closest('.guide-day');if(!row || e.target.type!=='checkbox')return;
    const on=e.target.checked;row.querySelector('[data-status]').textContent=on?'Open':'Closed';
    row.querySelector('.guide-times').hidden=!on;
    row.querySelectorAll('[type=time]').forEach(el=>el.disabled=!on);
  });
  function next(){
    return steps.find(k=>k==='logo'?!logo&&!profile.logo:profile[k]===undefined) || (league()?'ready':'league');
  }
  async function save(key,value){profile=await hub({action:'SAVE_VENUE_STEP',step:key,value,resetId:profile.resetId});}
  function screen(title,body,cta='Continue',back=''){
    node.innerHTML='<p class="fm-kicker">'+esc(field.name)+'</p><h1 tabindex="-1">'+esc(title)+'</h1><form class="fm-form"><fieldset>'+body+'<p role="alert"></p><div class="fm-form-actions">'+(back?action('back',back):'')+(cta?'<button type="submit" class="primary">'+esc(cta)+'</button>':'')+'</div></fieldset></form><div class="guide-tools">'+action('workspace','Open venue workspace')+action('reset','Full reset')+'</div>';
    node.querySelector('h1').focus({preventScroll:true});
  }
  const stages=['basics','confirm','rules','clock','review'];
  function nameOption(){
    return '<label><input name="showName" type="checkbox" style="width:auto"'+(showName?' checked':'')+'> Show venue name on the sign</label>';
  }
  async function saveName(){
    const selected=node.querySelector('[name=showName]').checked;
    if(selected!==showName){await hub({action:'SET_BANNER_NAME',showName:selected});showName=selected;}
  }
  function draw(){
    const p=profile;
    if(step==='loading') return screen('Loading venue setup…','','');
    if(step==='hours') return screen('When are you open?',hoursForm(),'Save hours');
    if(step==='website') return screen('Where can players find you online?',input('website','Venue website',p.website??(p.resetId?'':field.website),'url','placeholder="https://"')+'<small>Leave blank if your venue has no website.</small>','Continue','Back');
    if(step==='logo') return screen('Add your venue logo','<label>Choose a logo<input name="logo" type="file" accept="image/png,image/jpeg,image/webp" required></label>'+nameOption()+action('later','Continue without a logo'),'Save logo','Back');
    if(step==='services') {
      const sports=['Paintball','Airsoft','Laser tag'];
      const group=(title,items)=>'<fieldset class="guide-activity-group"><legend>'+title+'</legend><div class="guide-chips">'+items.map(c=>'<label class="guide-chip"><input type="checkbox" name="services" value="'+esc(c)+'"'+(p.services?.includes(c)?' checked':'')+'><span>'+esc(c)+'</span></label>').join('')+'</div></fieldset>';
      return screen('What does your field offer?',group('Sports',choices.filter(c=>sports.includes(c)))+group('Play & services',choices.filter(c=>!sports.includes(c))),'Save activities','Back');
    }
    if(step==='bio') return screen('Introduce your venue',area('bio','What should a first-time visitor know?',p.bio||'',1200,'Tell players about the fields, rentals or what to bring.'),'Save and open dashboard','Back');
    if(step==='league') return screen('Set up your league',(leagues().length?select('existing','League', [['','Create a league'],...leagues().map(l=>[l.id,l.name])],draft.existing):'')+input('leagueName','League name',draft.leagueName,'text','maxlength="160"'),'Continue');
    if(step==='contact') return screen('Who runs this league?',window.leagueLogoInput+input('contactName','Contact name',draft.contactName||member.screenName)+input('contactEmail','Email',draft.contactEmail||member.email,'email')+input('contactPhone','Phone',draft.contactPhone,'tel'),'Create league','Back');
    if(step==='ready' && options.nextEvent(profile.leagueId)){
      const event=options.nextEvent(profile.leagueId);
      return screen('Your next tournament','<h2>'+esc(event.name)+'</h2><p>'+esc(event.startDate)+' · '+esc(event.startTime)+'</p>'+action('another','Schedule another tournament')+action('edit','Edit venue profile'),'Open event workspace');
    }
    if(step==='ready') return screen('Schedule a tournament','<p>'+esc(league()?.name)+'</p>'+action('edit','Edit venue profile'),'Set up event');
    if(step==='basics') {
      const eligible=(organizers().programs||[]).filter(x=>x.organizerType==='LEAGUE'&&x.organizerId===profile.leagueId);
      return screen('Set up your event',input('name','Event name',draft.name,'text','minlength="3" maxlength="100" required')+input('date','Event day',draft.date,'date')+input('time','First match',draft.time||'09:00','time')+select('timezone','Venue time zone',list(['America/Chicago','America/New_York','America/Denver','America/Los_Angeles','America/Phoenix','Pacific/Honolulu','America/Anchorage','UTC']),draft.timezone||Intl.DateTimeFormat().resolvedOptions().timeZone)+select('site','Venue',sites.map(v=>[v.id,[v.name,v.city,v.state].filter(Boolean).join(' · ')]),draft.site||field.id)+select('format','Game format',list(['Race-to','Xball','Capture the flag','Elimination','Center flag','Other']),draft.format)+(eligible.length?select('program','Series or season',[['','Standalone tournament'],...eligible.map(x=>[x.id,x.name])],draft.program):''),'Review event details','Back');
    }
    const summary='<dl>'+[['League',league()?.name],['Event',draft.name],['When',[draft.date,draft.time,draft.timezone].join(' · ')],['Venue',selectedSite()?.name],['Format',draft.format]].map(([k,v])=>'<dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd>').join('')+'</dl>';
    if(step==='confirm') return screen('Confirm event details',summary,'Confirm and set rules','Edit details');
    if(step==='rules') return screen('Set the division rules',input('division','Division name',draft.division||'Open')+select('marker','Marker type',list(['Electronic','Mechanical','Pump','Mixed']),draft.marker)+input('capacity','Maximum teams',draft.capacity||24,'number','min="1" max="256" required')+input('size','Players on field per team (5 for 5v5)',draft.size||5,'number','min="1" max="20" required')+input('roster','Maximum roster per team',draft.roster||8,'number','min="1" max="40" required')+'<label><input name="limitStaff" type="checkbox" '+(draft.limitStaff?'checked':'')+'> Limit pit staff per team</label>'+input('maxStaff','Maximum pit staff',draft.maxStaff??2,'number',draft.limitStaff?'min="0" step="1" required':'disabled'),'Continue','Back');
    if(step==='clock') return screen('Set the match clock',input('minutes','Match length in minutes',draft.minutes||10,'number','min="1" max="180" required')+input('pause','Between points in seconds',draft.pause||120,'number','min="10" max="1800" required')+input('turnaround','Between matches in seconds',draft.turnaround??300,'number','min="0" max="3600" required')+input('timeouts','Timeouts per team',draft.timeouts??1,'number','min="0" max="5" required')+input('timeoutLength','Timeout length in seconds',draft.timeoutLength||60,'number','min="10" max="600" required')+(draft.format==='Race-to'?input('points','Points to win',draft.points||3,'number','min="1" max="7" required'):''),'Review tournament','Back');
    if(step==='review') return screen('Save this tournament?',summary+'<p>'+esc(draft.division)+' · '+esc(draft.size)+'v'+esc(draft.size)+' · '+esc(draft.marker)+' · '+esc(draft.capacity)+' teams · '+esc(draft.roster)+' per roster</p><p>'+esc(draft.minutes)+' minute matches · '+esc(draft.pause)+' seconds between points</p><p>The tournament starts private. Open its workspace to set registration and publish.</p>','Save private tournament','Back');
    if(step==='saved') return screen('Your tournament is ready','<p>'+esc(draft.name)+'</p>'+action('another','Schedule another tournament'),'Open event workspace');
  }
  function capture(form){
    if(['league','contact',...stages].includes(step)) Object.assign(draft,Object.fromEntries(new FormData(form)));
    if(step==='rules')draft.limitStaff=form.elements.limitStaff.checked;
    draft.step=step;remember();
  }
  function go(s){step=s;draft.step=s;remember();draw();}
  async function submit(form){
    const data=new FormData(form);capture(form);
    if(steps.includes(step)){
      if(step==='hours'){
        const week=days.map((_,i)=>data.has('day'+i)?{open:data.get('open'+i),close:data.get('close'+i)}:null);
        await save('week',week);
      } else if(step==='logo'){
        const file=data.get('logo');if(!file?.size||file.size>4194304)throw Error('Choose an image up to 4 MB.');
        const image=new FormData();image.append('file',file);await post('/api/game-time/field-logo/'+encodeURIComponent(field.id),image);logo='saved';await saveName();
      } else {
        const value=step==='services'?data.getAll(step):String(data.get(step)||'').trim();
        if(step==='services'&&!value.length)throw Error('Choose at least one activity.');
        await save(step,value);
      }
      const remaining=steps.slice(steps.indexOf(step)+1).filter(k=>k!=='logo'||!logo);
      if(!remaining.length && profileComplete())return dashboard();
      return go(remaining[0]||next());
    }
    if(step==='league'){
      if(draft.existing){await save('leagueId',draft.existing);return draft.intent==='events'?go('basics'):dashboard();}
      if(!draft.leagueName?.trim())throw Error('Enter a league name.');
      return go('contact');
    }
    if(step==='contact'){
      draft.leagueRequest ||= crypto.randomUUID();remember();
      const created=await post('/api/game-time/player/organizers',{action:'CREATE_LEAGUE',requestId:draft.leagueRequest,logo:await window.readLeagueLogo(form.querySelector('[data-league-logo]').files[0]),name:draft.leagueName,contactName:draft.contactName,contactPhone:draft.contactPhone,contactEmail:draft.contactEmail});
      await save('leagueId',created.id);await options.refreshOrganizers();return draft.intent==='events'?go('basics'):dashboard();
    }
    if(step==='ready'){const event=options.nextEvent(profile.leagueId);return event?openWorkspace(event.id):go('basics');}
    if(step==='basics'&&!selectedSite())throw Error('Choose a listed venue.');
    if(step==='rules' && +draft.roster<+draft.size)throw Error('Roster size must cover the players on the field.');
    if(stages.includes(step)&&step!=='review')return go(stages[stages.indexOf(step)+1]);
    if(step==='review'){
      if(!draft.command){
        const profile=defaultProfile(draft.date), division=profile.divisions[0], program=organizers().programs.find(x=>x.id===draft.program&&x.organizerId===league().id);
        Object.assign(profile,{timeZone:draft.timezone,organizerType:'LEAGUE',organizerId:league().id,leagueId:league().id,leagueName:league().name,competitionType:'RANKED',eventScope:program?.kind||'ONE_OFF',seriesId:program?.kind==='SERIES'?program.id:null,seasonId:program?.kind==='SEASON'?program.id:null});
        Object.assign(division,{name:draft.division,format:draft.format,markerType:draft.marker,teamSize:+draft.size,maxRoster:+draft.roster,maxStaff:draft.limitStaff?+draft.maxStaff:null,capacity:+draft.capacity});
        draft.command={requestId:crypto.randomUUID(),kind:'TOURNAMENT',date:draft.date,endDate:draft.date,time:draft.time,timezone:draft.timezone,fieldId:draft.site,name:draft.name,teams:[],registrationProfile:profile,format:draft.format==='Race-to'?'Race-to':'Uncapped',raceTo:+draft.points||3,deckStyle:'SINGLE',visibility:'PRIVATE',matchTerms:{mode:'TIMED',matchMinutes:+draft.minutes,breakSeconds:+draft.pause,betweenMatchesSeconds:+draft.turnaround,timeoutsPerTeam:+draft.timeouts,timeoutSeconds:+draft.timeoutLength}};remember();
      }
      let saved;
      try {saved=await post('/api/game-time/player/controller-setups',draft.command);}
      catch(error){if([400,403,404,422].includes(error.status)){delete draft.command;remember();}throw error;}
      draft.eventId=saved.id;delete draft.command;return go('saved');
    }
    if(step==='saved')await openWorkspace(draft.eventId);
  }
  function run(fn){if(busy)return;busy=true;const form=node.querySelector('fieldset');
    Promise.resolve().then(fn).then(()=>{},e=>{const msg=node.querySelector('[role=alert]');if(msg)msg.textContent=e.message;}).finally(()=>{busy=false;if(form)form.inert=false;});
    if(form)form.inert=true;
  }
  node.addEventListener('submit',e=>{e.preventDefault();e.stopPropagation();run(()=>submit(e.target));});
  node.addEventListener('click',e=>{const id=e.target.closest('[data-guide]')?.dataset.guide;if(!id||busy)return;
    if(id==='reset'){
      const previous=step;
      screen('Reset '+field.name+'?', '<p>This clears venue setup, uploaded branding, tour progress and the selected league. Your verified claim stays active.</p>'+action('confirm-reset','Yes, reset')+action('keep','No, keep it'),'');
      node.querySelector('[data-guide=keep]').onclick=()=>go(previous);
      return;
    }
    if(id==='confirm-reset')return run(async()=>{profile=await hub({action:'RESET_VENUE_SETUP'});logo='';showName=false;draft={resetId:profile.resetId};go('hours');});
    if(id==='workspace')return leave();
    if(id==='keep-hours')return run(async()=>{if(profile.hours===undefined)await save('hours',field.details.hours);go('website');});
    if(id==='retry')return run(load);
    if(id==='later')return run(async()=>{await saveName();await save('logo',true);go('services');});
    if(id==='another'){draft={};return go('basics');}
    if(id==='edit')return go('hours');
    if(id==='back'){capture(node.querySelector('form'));if(step==='review'&&draft.command){node.querySelector('[role=alert]').textContent='Retry the save to confirm whether your tournament was created.';return;}
      const order=[...steps.filter(s=>s!=='logo'||!logo),'league','contact','ready',...stages];
      go(order[Math.max(0,order.indexOf(step)-1)]);}
  });
  async function load(){
    try{const result=await hub({action:'GET_VENUE_SETUP'});showName=result.showName===true;profile=result.profile;choices=result.choices;logo=result.logo;if(profile.resetId!==draft.resetId){draft={resetId:profile.resetId};remember();}
      if(profileComplete())return dashboard();
      const required=next();step=required==='ready' && [...stages,'saved'].includes(draft.step)?draft.step:required==='league' && draft.step==='contact'?'contact':required;draw();}
    catch(e){screen('Venue setup unavailable','<p>'+esc(e.message)+'</p>'+action('retry','Retry'),'');}
  }
  draw();void load();return node;
};
