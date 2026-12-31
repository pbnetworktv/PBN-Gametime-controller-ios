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
    draft.mercyRuleLead ??= '';
    if(draft.type==='Tournament' && draft.step==='review' && !draft.command && !draft.tournamentPlan?.divisions?.length)draft.step='rules';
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
      if(rules&&!draft.registrationProfile){
        draft.registrationProfile=profileFor(draft.date);
        for(const division of draft.registrationProfile.divisions)
          for(const key of ['earlyEndsAt','regularEndsAt','registrationClosesAt','rosterLocksAt'])
            division[key]=draft.date+'T'+(draft.time || '09:00');
      }
      if(rules&&!draft.tournamentPlan)draft.tournamentPlan=window.PbnTournamentPlanner.defaults(draft.registrationProfile,draft.date,draft.endDate||draft.date,['Field 1']);
      const zones=[...new Set([draft.timezone,'America/New_York','America/Chicago','America/Denver','America/Phoenix','America/Los_Angeles','America/Anchorage','Pacific/Honolulu'])];
      let body='';
      if(typePage) body=types.map(t=>'<button type="button" class="secondary wide" data-type="'+t+'">'+t+'</button>').join('');
      else if(review) body='<h3>'+esc(draft.name)+'</h3><p>'+esc(draft.type)+' · '+esc(field.name)+'</p><p>'+esc(draft.date)+' at '+esc(draft.time)+' ('+esc(draft.timezone)+')'+(draft.endDate?' through '+esc(draft.endDate):'')+'</p><p style="white-space:pre-wrap">'+esc(draft.details)+'</p>';
      else if(rules) { body='<label>Organizer<select name="league" aria-label="Organizer">'+option('',field.name,draft.league)+leagues.map(l=>option(l.id,l.name,draft.league)).join('')+'</select></label>'+
        (series.length?'<label>Series<select name="series" aria-label="Series">'+option('','Standalone tournament',draft.series)+series.map(p=>option(p.id,p.name,draft.series)).join('')+'</select></label>':'')+
        '<label>Game format<select name="format" aria-label="Game format">'+['Xball','Race-to','Elimination','Capture the flag','Center flag','Other'].map(v=>option(v,v,draft.format)).join('')+'</select></label>'+
        '<label>Marker type<select name="marker" aria-label="Marker type">'+['Electronic','Mechanical','Pump','Mixed'].map(v=>option(v,v,draft.marker)).join('')+'</select></label>'+
        fieldInput('teamSize','Players per team','number','min="1" max="10" required')+fieldInput('capacity','Maximum teams','number','min="2" max="64" required')+
        fieldInput('mercyRuleLead','Mercy rule point lead (optional)','number','min="1" max="1000" step="1" placeholder="Leave blank for no mercy rule"');
        body += draft.registrationProfile.divisions.map(d=>'<fieldset data-entry-limits="'+esc(d.id)+'"><legend>'+esc(d.name)+' entry limits</legend><label>Maximum roster size<input data-limit="roster" type="number" min="'+Number(draft.teamSize)+'" max="40" value="'+esc(d.maxRoster??8)+'" required></label><label><input data-limit="toggle" type="checkbox" '+(d.maxStaff!=null?'checked':'')+'> Limit pit staff per team</label><label>Maximum pit staff<input data-limit="staff" type="number" min="0" step="1" value="'+esc(d.maxStaff??2)+'" '+(d.maxStaff==null?'disabled':'required')+'></label></fieldset>').join('');
        body += window.PbnTournamentPlanner.render(draft.registrationProfile,draft.tournamentPlan,draft.date,draft.endDate||draft.date,draft.tournamentPlan.fields.length,true)+'<button type="button" class="secondary" data-venue-add-division>ADD DIVISION</button>';
      }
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
      const limits=control.closest('[data-entry-limits]');
      if(limits){
        const division=draft.registrationProfile.divisions.find(d=>d.id===limits.dataset.entryLimits);
        const count=limits.querySelector('[data-limit=staff]'),on=limits.querySelector('[data-limit=toggle]').checked;
        count.disabled=!on;count.required=on;
        division.maxStaff=on?count.valueAsNumber:null;
        division.maxRoster=limits.querySelector('[data-limit=roster]').valueAsNumber;save();return;
      }
      if(control.name==='teamSize')node.querySelectorAll('[data-limit=roster]').forEach(el=>el.min=control.value);
      if(control.closest('[data-tournament-plan]')){
        const profile=draft.registrationProfile||profileFor(draft.date);
        draft.tournamentPlan=window.PbnTournamentPlanner.capture(node,profile,draft.date,draft.endDate||draft.date);
        save();return;
      }
      if(!control.name || !(control.name in draft))return;
      if(['date','endDate','time'].includes(control.name) && control.value){
        const oldStart=draft.date, oldEnd=draft.endDate || oldStart, oldTime=draft.time || '09:00';
        const start=control.name==='date'?control.value:oldStart;
        const time=control.name==='time'?control.value:oldTime;
        if(control.name==='date' && (!draft.endDate || draft.endDate===oldStart)){
          draft.endDate=start;
          node.querySelector('[name=endDate]').value=start;
        }
        const end=control.name==='endDate'?control.value:draft.endDate || start;
        for(const division of draft.tournamentPlan?.divisions || []){
          if(division.prelimStartDate===oldStart)division.prelimStartDate=start;
          if(division.prelimEndDate===oldEnd)division.prelimEndDate=end;
          if(division.playoffDate===oldEnd)division.playoffDate=end;
        }
        for(const division of draft.registrationProfile?.divisions || []){
          for(const key of ['earlyEndsAt','regularEndsAt','registrationClosesAt','rosterLocksAt'])
            division[key]=window.PbnTournamentPlanner.inheritedDeadline(key,division[key],oldStart,oldTime,start,time);
        }
      }
      draft[control.name]=control.value;
      if(control.name==='league'){draft.series='';draw();}
      save();
    }
    node.oninput=change;
    node.onchange=change;
    node.onclick=e=>{
      const button=e.target.closest('button');
      if(!button||busy)return;
      if(button.hasAttribute('data-exit')){save();void backup();leave();return;}
      if(button.hasAttribute('data-venue-add-division')||button.hasAttribute('data-plan-remove-division')){
        const profile=draft.registrationProfile||profileFor(draft.date);
        draft.tournamentPlan=window.PbnTournamentPlanner.capture(node,profile,draft.date,draft.endDate||draft.date);
        if(button.hasAttribute('data-venue-add-division')){
          if(profile.divisions.length>=16){node.querySelector('[role=alert]').textContent='An event can have up to 16 divisions.';return;}
          const source=profile.divisions[0]||{},division=structuredClone(source);
          division.id='division-'+crypto.randomUUID();division.name='Division '+(profile.divisions.length+1);
          profile.divisions.push(division);
        } else if(profile.divisions.length>1) profile.divisions=profile.divisions.filter(d=>d.id!==button.dataset.planRemoveDivision);
        draft.registrationProfile=profile;save();draw();return;
      }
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
        if(draft.step==='rules'){
          try{
            draft.tournamentPlan=window.PbnTournamentPlanner.read(node,draft.registrationProfile,draft.date,draft.endDate||draft.date);
          }catch(error){
            node.querySelector('[role=alert]').textContent=error.message;
            return;
          }
        }
        draft.step=draft.step==='details'&&draft.type==='Tournament'?'rules':'review';save();draw();return;
      }
      busy=true;
      try{
        if(!draft.command){
          const {type,name,details,date,endDate,time,timezone,requestId}=draft;
          const command={action:'PUBLISH_VENUE_EVENT',fieldId:field.id,type,name,details,date,endDate,time,timezone,requestId};
          if(type==='Tournament'){
            const profile=draft.registrationProfile||profileFor(date);
            Object.assign(profile,{timeZone:timezone,organizerType:draft.league?'LEAGUE':'FIELD',organizerId:draft.league||field.id,leagueId:draft.league,competitionType:'RANKED',seriesId:draft.series||null,eventScope:draft.series?'SERIES':'ONE_OFF'});
            profile.divisions.forEach(division=>Object.assign(division,{format:draft.format,markerType:draft.marker,teamSize:+draft.teamSize,maxRoster:division.maxRoster??Math.max(+draft.teamSize,8),capacity:+draft.capacity}));
            command.registrationProfile=profile;
            command.tournamentPlan=draft.tournamentPlan;
            if (draft.mercyRuleLead !== '') command.mercyRuleLead = Number(draft.mercyRuleLead);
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
