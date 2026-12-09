(() => {
  const types = ['Tournament','Recreation','Big game','Scenario'];
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const option = (value,label,current) => '<option value="'+esc(value)+'"'+(value===current?' selected':'')+'>'+esc(label)+'</option>';
  const key = (user,field) => 'pbn:venue-event:1:'+user+':'+field;
  function read(user,field,remote) {
    const value=localStorage.getItem(key(user,field));
    const local=value?JSON.parse(value):null;
    return remote && (!local || (remote.updated||0)>(local.updated||0)) ? remote : local;
  }
  function open({user,field,remoteDraft,context,preferredLeague,profileFor,finish,leave}) {
    const storage=key(user,field.id);
    const draft=read(user,field.id,remoteDraft) || {requestId:crypto.randomUUID(),step:'type',name:'',details:'',date:'',endDate:'',time:'',timezone:Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Chicago',league:preferredLeague || '',series:'',teamSize:'5',capacity:'24',format:'Xball',marker:'Electronic'};
    draft.maxRoster ??= Math.max(+draft.teamSize,8);
    draft.limitStaff ??= false;
    draft.maxStaff ??= 2;
    const node=document.createElement('section');
    node.className='fm-panel venue-event-editor';
    let busy=false;
    let timer;
    async function backup(){
      clearTimeout(timer);
      const snapshot=JSON.stringify({action:'SAVE_VENUE_EVENT_DRAFT',fieldId:field.id,draft});
      try{
        const response=await fetch('/api/fields/hub',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:snapshot,keepalive:true});
        if(!response.ok)throw Error();
      }catch{
        const message=node.querySelector('[role=status]');
        if(message)message.textContent='Draft saved on this device. Account sync will retry when you continue.';
      }
    }
    const save=()=>{
      draft.updated=Math.max(Date.now(),(draft.updated||0)+1);
      localStorage.setItem(storage,JSON.stringify(draft));
      clearTimeout(timer);timer=setTimeout(backup,450);
    };
    const fieldInput=(name,label,type,attrs='')=>'<label>'+label+'<input name="'+name+'" type="'+type+'" value="'+esc(draft[name])+'" '+attrs+'></label>';
    function draw(){
      const typePage=draft.step==='type', review=draft.step==='review', rules=draft.step==='rules';
      const org=context(), leagues=org.leagues || [], series=(org.programs || []).filter(p=>p.kind==='SERIES'&&p.organizerId===draft.league);
      const zones=[...new Set([draft.timezone,'America/New_York','America/Chicago','America/Denver','America/Phoenix','America/Los_Angeles','America/Anchorage','Pacific/Honolulu'])];
      let body='';
      if(typePage) body=types.map(t=>'<button type="button" class="secondary wide" data-type="'+t+'">'+t+'</button>').join('');
      else if(review) body='<h3>'+esc(draft.name)+'</h3><p>'+esc(draft.type)+' · '+esc(field.name)+'</p><p>'+esc(draft.date)+' at '+esc(draft.time)+' ('+esc(draft.timezone)+')'+(draft.endDate?' through '+esc(draft.endDate):'')+'</p><p style="white-space:pre-wrap">'+esc(draft.details)+'</p>';
      else if(rules) body='<label>Organizer<select name="league" aria-label="Organizer">'+option('',field.name,draft.league)+leagues.map(l=>option(l.id,l.name,draft.league)).join('')+'</select></label>'+
        (series.length?'<label>Series<select name="series" aria-label="Series">'+option('','Standalone tournament',draft.series)+series.map(p=>option(p.id,p.name,draft.series)).join('')+'</select></label>':'')+
        '<label>Game format<select name="format" aria-label="Game format">'+['Xball','Race-to','Elimination','Capture the flag','Center flag','Other'].map(v=>option(v,v,draft.format)).join('')+'</select></label>'+
        '<label>Marker type<select name="marker" aria-label="Marker type">'+['Electronic','Mechanical','Pump','Mixed'].map(v=>option(v,v,draft.marker)).join('')+'</select></label>'+
        fieldInput('teamSize','Players per team','number','min="1" max="10" required')+fieldInput('maxRoster','Maximum roster size','number','min="'+Number(draft.teamSize)+'" max="40" required')+'<label><input name="limitStaff" type="checkbox" '+(draft.limitStaff?'checked':'')+'> Limit pit staff per team</label>'+fieldInput('maxStaff','Maximum pit staff','number',draft.limitStaff?'min="0" step="1" required':'disabled')+fieldInput('capacity','Maximum teams','number','min="2" max="64" required');
      else body=fieldInput('name','Event name','text','minlength="3" maxlength="100" required')+fieldInput('date','Start date','date','required')+fieldInput('time','Start time','time','required')+
        '<label>Time zone<select name="timezone" aria-label="Time zone">'+zones.map(z=>option(z,z,draft.timezone)).join('')+'</select></label>'+fieldInput('endDate','End date (optional)','date')+
        '<label>Event details<textarea name="details" maxlength="3000" rows="4">'+esc(draft.details)+'</textarea></label>';
      node.innerHTML='<p class="fm-kicker">'+esc(field.name)+'</p><h1>'+(typePage?'Choose event type':review?'Review event':rules?'Tournament settings':'Event details')+'</h1><form><fieldset '+(busy?'disabled':'')+'>'+body+
        '<p role="status"></p><p role="alert"></p><div class="fm-form-actions">'+(!typePage&&!draft.command?'<button type="button" class="secondary" data-back>Back</button>':'')+
        (!typePage?'<button class="primary" type="submit">'+(busy?'Publishing…':review?'Publish event':'Continue')+'</button>':'')+
        '<button type="button" class="secondary" data-exit>Save and exit</button></div></fieldset></form>';
    }
    function change(event){
      const control=event.target;
      if(!control.name || !(control.name in draft))return;
      draft[control.name]=control.type==='checkbox'?control.checked:control.value;
      if(control.name==='limitStaff')node.querySelector('[name=maxStaff]').disabled=!control.checked;
      if(control.name==='teamSize')node.querySelector('[name=maxRoster]').min=control.value;
      if(control.name==='league'){draft.series='';draw();}
      save();
    }
    node.oninput=change;
    node.onchange=change;
    node.onclick=e=>{
      const button=e.target.closest('button');
      if(!button||busy)return;
      if(button.hasAttribute('data-exit')){save();void backup();leave();return;}
      if(button.dataset.type){draft.type=button.dataset.type;draft.step='details';}
      else if(button.hasAttribute('data-back'))draft.step=draft.step==='review'?(draft.type==='Tournament'?'rules':'details'):draft.step==='rules'?'details':'type';
      else return;
      save();draw();
    };
    node.onsubmit=async e=>{
      e.preventDefault();
      if(busy)return;
      if(draft.step!=='review'){
        if(draft.endDate && draft.endDate<draft.date){node.querySelector('[role=alert]').textContent='Choose an end date on or after the start.';return;}
        draft.step=draft.step==='details'&&draft.type==='Tournament'?'rules':'review';save();draw();return;
      }
      busy=true;
      try{
        if(!draft.command){
          const {type,name,details,date,endDate,time,timezone,requestId}=draft;
          const command={action:'PUBLISH_VENUE_EVENT',fieldId:field.id,type,name,details,date,endDate,time,timezone,requestId};
          if(type==='Tournament'){
            const profile=profileFor(date);
            Object.assign(profile,{timeZone:timezone,organizerType:draft.league?'LEAGUE':'FIELD',organizerId:draft.league||field.id,leagueId:draft.league,competitionType:'RANKED',seriesId:draft.series||null,eventScope:draft.series?'SERIES':'ONE_OFF'});
            Object.assign(profile.divisions[0],{format:draft.format,markerType:draft.marker,teamSize:+draft.teamSize,maxRoster:+draft.maxRoster,maxStaff:draft.limitStaff?+draft.maxStaff:null,capacity:+draft.capacity});
            command.registrationProfile=profile;
          }
          draft.command=command;save();
        }
        draw();
        const response=await fetch('/api/fields/hub',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({...draft.command,action:'PUBLISH_VENUE_EVENT',fieldId:field.id,requestId:draft.requestId})});
        const result=await response.json();
        if(!response.ok){
          if([400,403,404,422].includes(response.status)){delete draft.command;save();}
          throw Error(result.error || 'Could not publish the event.');
        }
        clearTimeout(timer);
        if(read(user,field.id)?.requestId===draft.requestId)localStorage.removeItem(storage);
        finish();
      }catch(error){busy=false;draw();node.querySelector('[role=alert]').textContent=error.message;}
    };
    save();draw();return node;
  }
  window.venueEventEditor={open,read};
})();
