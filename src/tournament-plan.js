(() => {
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const dayOK = value => /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value + 'T00:00:00Z')) && new Date(value + 'T00:00:00Z').toISOString().slice(0,10) === value;
  const deadlineOffsets = {earlyEndsAt:-30,regularEndsAt:-7,registrationClosesAt:-2,rosterLocksAt:-1};
  function inheritedDeadline(key, value, oldDate, oldTime, date, time) {
    if (!dayOK(oldDate) || !dayOK(date)) return value;
    const legacyDay = new Date(Date.parse(oldDate+'T12:00:00Z') + deadlineOffsets[key]*86400000).toISOString().slice(0,10);
    return !value || value===legacyDay+'T23:59' || value===oldDate+'T'+oldTime ? date+'T'+time : value;
  }
  function inheritDates(root, start, end, firstMatch, changed) {
    if (!start || !end || !dayOK(start.value)) return;
    const oldStart=start.dataset.lastDate || start.defaultValue;
    const oldEnd=end.dataset.lastDate || end.defaultValue || oldStart;
    const time=firstMatch?.value || '09:00', oldTime=firstMatch?.dataset.lastTime || firstMatch?.defaultValue || time;
    if(changed===start && (!end.value || end.value===oldStart)) end.value=start.value;
    end.min=start.value;
    const last=end.value || start.value;
    for(const input of root.querySelectorAll('input[data-plan-key],input[data-division-key]')){
      const key=input.dataset.planKey || input.dataset.divisionKey;
      if(!['prelimStartDate','prelimEndDate','playoffDate'].includes(key))continue;
      const first=key==='prelimStartDate';
      if(!input.value || input.value===(first?oldStart:oldEnd))input.value=first?start.value:last;
    }
    for(const input of root.querySelectorAll('input[type="datetime-local"][data-registration]')){
      const key=input.dataset.registration.split('-').pop();
      if(key in deadlineOffsets)input.value=inheritedDeadline(key,input.value,oldStart,oldTime,start.value,time);
    }
    start.dataset.lastDate=start.value;end.dataset.lastDate=last;
    if(firstMatch)firstMatch.dataset.lastTime=time;
  }
  if(typeof document!=='undefined')document.addEventListener('change',event=>{
    const input=event.target;
    if(!input.matches?.('#eventStartDate,#eventEndDate,#newEventStartTime,[data-setup-key=date],[data-setup-key=endDate],[data-setup-key=time]'))return;
    const root=input.closest('form') || input.closest('section') || input.parentElement;
    const start=root.querySelector('#eventStartDate,[data-setup-key=date]'),end=root.querySelector('#eventEndDate,[data-setup-key=endDate]');
    inheritDates(root,start,end,root.querySelector('#newEventStartTime,[data-setup-key=time]'),input);
  },true);
  function defaults(profile, startDate, endDate, fields) {
    const names = fields?.length ? fields : ['Field 1'];
    return {
      fields: names.slice(), alternateDivisions: true, playoffFormat: 'SINGLE_ELIMINATION',
      tiebreakers: ['MATCH_WINS','POINTS_SCORED','POINTS_CONCEDED','ACTIVE_GAME_TIME'],
      divisions: (profile.divisions || []).map((d, index) => ({
        divisionId: d.id, name: d.name || 'Division ' + (index + 1),
        prelimStartDate: startDate, prelimEndDate: endDate || startDate, playoffDate: endDate || startDate,
        matchesPerTeam: 4, matchesPerDay: 2, qualifiers: 4, fieldNames: names.slice(),
        order: index + 1, manualTeams: []
      }))
    };
  }
  function render(profile, plan, startDate, endDate, fieldCount, allowDivisionChanges = false) {
    const fields = plan?.fields?.length ? plan.fields.slice() : Array.from({length:Math.max(1,Math.min(32,Number(fieldCount)||1))},(_,i)=>'Field '+(i+1));
    const base = defaults(profile,startDate,endDate,fields);
    const divisions = (profile.divisions || []).map((d,index) => {
      const old = plan?.divisions?.find(x=>x.divisionId===d.id) || base.divisions[index];
      const key = (name,value,min,max,attrs='') => '<label>'+name+'<input type="'+(name.toLowerCase().includes('date')?'date':'number')+'" data-plan-key="'+name+'" value="'+esc(value)+'"'+(min!==undefined?' min="'+min+'"':'')+(max!==undefined?' max="'+max+'"':'')+' '+attrs+'></label>';
      return '<fieldset class="setup-full tournament-division-schedule" data-plan-division="'+esc(d.id)+'"><legend>'+esc(d.name||'Division '+(index+1))+' schedule</legend><div class="field-grid">'+
        key('prelimStartDate',old.prelimStartDate||startDate)+key('prelimEndDate',old.prelimEndDate||endDate||startDate)+
        key('matchesPerTeam',old.matchesPerTeam,1,20,'required step="1"')+key('matchesPerDay',old.matchesPerDay,1,10,'required step="1"')+
        key('playoffDate',old.playoffDate||endDate||startDate)+key('qualifiers',old.qualifiers,2,256,'required step="1"')+
        '<label>Fields for this division<input type="text" data-plan-key="fieldNames" value="'+esc((old.fieldNames||fields).join(', '))+'" placeholder="Field 1, Field 2" required></label>'+
        key('order',old.order||index+1,1,32,'required step="1"')+'</div><label>Manually entered teams, one per line<textarea data-plan-manual rows="3" maxlength="12000" placeholder="Teams registered later will join this division.">'+esc((old.manualTeams||[]).join('\n'))+'</textarea></label>'+(allowDivisionChanges&&profile.divisions.length>1?'<button type="button" class="secondary" data-plan-remove-division="'+esc(d.id)+'">REMOVE DIVISION</button>':'')+'</fieldset>';
    }).join('');
    return '<details class="setup-full setup-settings tournament-plan-settings" data-tournament-plan><summary>Division schedule & tournament rules</summary>'+
      '<p class="muted">Set prelim dates, matches per team, daily limits, fields, playoffs and manual teams for each division. Divisions can be alternated on shared fields.</p>'+
      '<div class="field-grid"><label>Playing fields, comma separated<input type="text" data-plan-fields value="'+esc(fields.join(', '))+'" required></label>'+
      '<label class="setup-full"><input type="checkbox" data-plan-alternate'+(plan?.alternateDivisions===false?'':' checked')+'> Alternate divisions when they share a field and day</label></div>'+divisions+'</details>';
  }
  function capture(root, profile, startDate, endDate) {
    const section=root.querySelector('[data-tournament-plan]');
    const fields=(section?.querySelector('[data-plan-fields]')?.value||'').split(',').map(x=>x.trim()).filter(Boolean);
    const old=new Map((window.PbnTournamentPlanner?.defaults(profile,startDate,endDate,fields).divisions||[]).map(x=>[x.divisionId,x]));
    const divisions=[...(section?.querySelectorAll('[data-plan-division]')||[])].map((node,index)=>{
      const get=k=>node.querySelector('[data-plan-key="'+k+'"]')?.value||'';
      const prior=old.get(node.dataset.planDivision)||{};
      return {divisionId:node.dataset.planDivision,name:profile.divisions[index]?.name||prior.name||'Division '+(index+1),prelimStartDate:get('prelimStartDate'),prelimEndDate:get('prelimEndDate'),playoffDate:get('playoffDate'),matchesPerTeam:Number(get('matchesPerTeam')),matchesPerDay:Number(get('matchesPerDay')),qualifiers:Number(get('qualifiers')),fieldNames:(get('fieldNames')||'').split(',').map(x=>x.trim()).filter(Boolean),order:Number(get('order')),manualTeams:(node.querySelector('[data-plan-manual]')?.value||'').split(/\\r?\\n/).map(x=>x.trim()).filter(Boolean)};
    });
    return {fields,alternateDivisions:section?.querySelector('[data-plan-alternate]')?.checked!==false,playoffFormat:'SINGLE_ELIMINATION',tiebreakers:['MATCH_WINS','POINTS_SCORED','POINTS_CONCEDED','ACTIVE_GAME_TIME'],divisions};
  }
  function read(root, profile, startDate, endDate) {
    const section=root.querySelector('[data-tournament-plan]');
    const fields=(section?.querySelector('[data-plan-fields]')?.value||'').split(',').map(x=>x.trim()).filter(Boolean);
    if(!fields.length||fields.length>32||fields.some(x=>x.length>80)||new Set(fields.map(x=>x.toLowerCase())).size!==fields.length)throw Error('Add 1–32 different playing fields.');
    if(!dayOK(startDate)||!dayOK(endDate)||endDate<startDate)throw Error('Choose a valid tournament date range.');
    const manualNames=new Set();
    const divisions=[...(section?.querySelectorAll('[data-plan-division]')||[])].map((node,index)=>{
      const get=k=>node.querySelector('[data-plan-key="'+k+'"]')?.value||'';
      const assigned=(get('fieldNames')||'').split(',').map(x=>x.trim()).filter(Boolean);
      const manualTeams=(node.querySelector('[data-plan-manual]')?.value||'').split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
      const matchesPerTeam=Number(get('matchesPerTeam')),matchesPerDay=Number(get('matchesPerDay')),qualifiers=Number(get('qualifiers')),order=Number(get('order'));
      const prelimStartDate=get('prelimStartDate'),prelimEndDate=get('prelimEndDate'),playoffDate=get('playoffDate');
      if(!dayOK(prelimStartDate)||!dayOK(prelimEndDate)||!dayOK(playoffDate)||prelimStartDate<startDate||prelimEndDate>endDate||prelimEndDate<prelimStartDate||playoffDate<prelimEndDate||playoffDate>endDate)throw Error('Keep each division schedule inside the event dates, with playoffs after preliminaries.');
      if(!Number.isInteger(matchesPerTeam)||matchesPerTeam<1||matchesPerTeam>20||!Number.isInteger(matchesPerDay)||matchesPerDay<1||matchesPerDay>matchesPerTeam)throw Error('Set valid preliminary matches per team and per day for '+(profile.divisions[index]?.name||'each division')+'.');
      if(!Number.isInteger(qualifiers)||qualifiers<2||qualifiers>256||!Number.isInteger(order)||order<1||order>32)throw Error('Set valid playoff qualifiers and division order.');
      if(!assigned.length||assigned.some(x=>!fields.includes(x))||new Set(assigned).size!==assigned.length)throw Error('Choose fields from the tournament field list.');
      if(manualTeams.length>256||manualTeams.some(x=>x.length>80||manualNames.has(x.toLowerCase())))throw Error('Use unique team names across the event (up to 256 teams, 80 characters each).');
      manualTeams.forEach(x=>manualNames.add(x.toLowerCase()));
      if(manualTeams.length===1)throw Error('Add at least two manual teams to '+(profile.divisions[index]?.name||'each division')+'.');
      return {divisionId:profile.divisions[index].id,name:profile.divisions[index].name,prelimStartDate,prelimEndDate,playoffDate,matchesPerTeam,matchesPerDay,qualifiers,fieldNames:assigned,order,manualTeams};
    });
    if(divisions.length!==profile.divisions.length)throw Error('Add a schedule for every division.');
    const manualCount=divisions.reduce((n,d)=>n+d.manualTeams.length,0);
    if(manualCount>256)throw Error('A tournament can have up to 256 manually entered teams.');
    return {fields,alternateDivisions:section.querySelector('[data-plan-alternate]')?.checked!==false,playoffFormat:'SINGLE_ELIMINATION',tiebreakers:['MATCH_WINS','POINTS_SCORED','POINTS_CONCEDED','ACTIVE_GAME_TIME'],divisions};
  }
  function pairings(plan,eventId) {
    const matches=[];
    for(const division of plan.divisions){
      const teams=division.manualTeams.map((name,index)=>({id:division.divisionId+'-team-'+(index+1),name,divisionId:division.divisionId}));
      if(teams.length<2)continue;
      if(teams.length<division.matchesPerTeam+1)throw Error(division.name+' needs at least '+(division.matchesPerTeam+1)+' teams for '+division.matchesPerTeam+' preliminary matches per team.');
      const count=Math.max(1,Math.floor(teams.length/(division.matchesPerTeam+1))),base=Math.floor(teams.length/count),extra=teams.length%count;
      let offset=0;
      for(let b=0;b<count;b++){
        const size=base+(b<extra?1:0),group=teams.slice(offset,offset+size);offset+=size;
        const rotation=group.slice();if(rotation.length%2)rotation.push(null);
        const games=new Map(group.map(t=>[t.id,0])),maxRounds=(rotation.length-1)*Math.ceil(division.matchesPerTeam/(group.length-1));
        let round=0;
        while([...games.values()].some(n=>n<division.matchesPerTeam)&&round<maxRounds){
          round++;
          for(let i=0;i<rotation.length/2;i++){
            const left=rotation[i],right=rotation[rotation.length-1-i];
            if(!left||!right||games.get(left.id)>=division.matchesPerTeam||games.get(right.id)>=division.matchesPerTeam)continue;
            games.set(left.id,games.get(left.id)+1);games.set(right.id,games.get(right.id)+1);
            matches.push({id:eventId+'-'+division.divisionId+'-prelim-'+(b+1)+'-match-'+matches.length,divisionId:division.divisionId,bracketId:division.divisionId+'-prelim-'+(b+1),round,phase:'PRELIM',leftTeamId:left.id,rightTeamId:right.id,left:left.name,right:right.name});
          }
          const last=rotation.pop();rotation.splice(1,0,last);
        }
        if([...games.values()].some(n=>n!==division.matchesPerTeam))throw Error('Could not schedule the selected preliminary matches without repeating opponents.');
      }
    }
    return matches;
  }
  function schedule(plan,eventId,startTime,slotMinutes,fields) {
    const pending=pairings(plan,eventId), divisions=new Map(plan.divisions.map(d=>[d.divisionId,d])), scheduled=[],lastDivision=new Map();
    if(!pending.length)return [];
    if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(startTime)||!Number.isInteger(slotMinutes)||slotMinutes<1||slotMinutes>240)throw Error('Choose a valid first match time and match slot length.');
    const first=Math.min(...plan.divisions.map(d=>Date.parse(d.prelimStartDate+'T00:00:00Z'))),last=Math.max(...plan.divisions.map(d=>Date.parse(d.prelimEndDate+'T00:00:00Z'))),start=Number(startTime.slice(0,2))*60+Number(startTime.slice(3));
    for(let day=first;day<=last&&pending.length;day+=86400000){
      const date=new Date(day).toISOString().slice(0,10),daily=new Map();
      for(let minute=start;minute+slotMinutes<=1440&&pending.length;minute+=slotMinutes){
        const atTime=new Set();
        for(const field of fields){
          const eligible=pending.map((match,index)=>({match,index,division:divisions.get(match.divisionId)})).filter(item=>item.division&&item.division.prelimStartDate<=date&&date<=item.division.prelimEndDate&&item.division.fieldNames.includes(field.name)&&[item.match.leftTeamId,item.match.rightTeamId].every(id=>!atTime.has(id)&&(daily.get(id)||0)<item.division.matchesPerDay));
          if(!eligible.length)continue;
          eligible.sort((a,b)=>a.division.order-b.division.order);
          let choice=eligible[0];if(plan.alternateDivisions&&eligible.length>1){const previous=lastDivision.get(field.name);choice=eligible.find(x=>x.match.divisionId!==previous)||eligible[0];}
          const match=pending.splice(choice.index,1)[0], division=choice.division;
          for(const id of [match.leftTeamId,match.rightTeamId]){atTime.add(id);daily.set(id,(daily.get(id)||0)+1);}
          lastDivision.set(field.name,match.divisionId);
          scheduled.push({...match,field:field.name,fieldId:field.id,date,time:String(Math.floor(minute/60)).padStart(2,'0')+':'+String(minute%60).padStart(2,'0'),status:scheduled.length?'Scheduled':'On deck'});
        }
      }
    }
    if(pending.length)throw Error(pending.length+' preliminary matches do not fit the selected dates, fields and daily team limits.');
    return scheduled;
  }
  window.PbnTournamentPlanner={inheritedDeadline,defaults,render,capture,read,schedule};
})();
// Compiled from game-time-tournament-schedule.ts. Keep both runtimes in sync.
(()=>{
function rankDivisionStandings(teamIds, results) {
    const standings = new Map(teamIds.map(teamId => [teamId, {
            teamId,
            matchWins: 0,
            pointsScored: 0,
            pointsConceded: 0,
            activeGameMs: 0,
        }]));
    for (const result of results) {
        const left = standings.get(result.leftTeamId);
        const right = standings.get(result.rightTeamId);
        if (!left || !right || result.leftScore < 0 || result.rightScore < 0 || result.elapsedGameMs < 0)
            continue;
        left.pointsScored += result.leftScore;
        left.pointsConceded += result.rightScore;
        left.activeGameMs += result.elapsedGameMs;
        right.pointsScored += result.rightScore;
        right.pointsConceded += result.leftScore;
        right.activeGameMs += result.elapsedGameMs;
        if (result.leftScore > result.rightScore)
            left.matchWins += 1;
        if (result.rightScore > result.leftScore)
            right.matchWins += 1;
    }
    return [...standings.values()].sort((left, right) => right.matchWins - left.matchWins ||
        right.pointsScored - left.pointsScored ||
        left.pointsConceded - right.pointsConceded ||
        right.activeGameMs - left.activeGameMs ||
        left.teamId.localeCompare(right.teamId));
}
function seedOrder(size) {
    let seeds = [1, 2];
    for (let bracketSize = 4; bracketSize <= size; bracketSize *= 2) {
        seeds = seeds.flatMap(seed => [seed, bracketSize + 1 - seed]);
    }
    return seeds;
}
function generatePlayoffBracket(divisionId, seededTeamIds, eventId, rules) {
    if (!seededTeamIds.length || seededTeamIds.length > 256 || new Set(seededTeamIds).size !== seededTeamIds.length) {
        throw new Error('Choose 1-256 unique playoff teams.');
    }
    if (!rules && seededTeamIds.length === 5) {
        const [one, two, three, four, five] = seededTeamIds;
        const firstA = eventId + '-' + divisionId + '-playoff-r1-1';
        const firstB = eventId + '-' + divisionId + '-playoff-r1-2';
        const semiA = eventId + '-' + divisionId + '-playoff-r2-1';
        const semiB = eventId + '-' + divisionId + '-playoff-r2-2';
        return [
            { id: firstA, divisionId, round: 1, leftTeamId: two, rightTeamId: five, phase: 'PLAYOFF', status: 'SCHEDULED' },
            { id: firstB, divisionId, round: 1, leftTeamId: three, rightTeamId: four, phase: 'PLAYOFF', status: 'SCHEDULED' },
            { id: semiA, divisionId, round: 2, leftTeamId: one, rightTeamId: null, rightSourceMatchId: firstA, phase: 'PLAYOFF', status: 'SCHEDULED' },
            { id: semiB, divisionId, round: 2, leftTeamId: null, rightTeamId: null, leftSourceMatchId: firstB, phase: 'PLAYOFF', status: 'BYE' },
            { id: eventId + '-' + divisionId + '-playoff-r3-1', divisionId, round: 3, leftTeamId: null, rightTeamId: null, leftSourceMatchId: semiA, rightSourceMatchId: semiB, phase: 'PLAYOFF', status: 'SCHEDULED' },
        ];
    }
    let size = 2;
    while (size < seededTeamIds.length)
        size *= 2;
    // Award empty first-round slots in seed order, or to the selected seed numbers.
    if (rules?.manual) {
        const picks = rules.byes;
        if (!Array.isArray(picks) || picks.length !== size - seededTeamIds.length ||
            new Set(picks).size !== picks.length ||
            picks.some(i => !Number.isInteger(i) || i < 1 || i > seededTeamIds.length)) {
            throw Error('Choose exactly ' + (size - seededTeamIds.length) + ' distinct bye seeds.');
        }
        const order = seededTeamIds.map((_, i) => i + 1);
        seededTeamIds = [...order.filter(i => picks.includes(i)), ...order.filter(i => !picks.includes(i))].map(i => seededTeamIds[i - 1]);
    }
    const teamsBySeed = new Map(seededTeamIds.map((teamId, index) => [index + 1, teamId]));
    const slots = seedOrder(size).map(seed => teamsBySeed.get(seed) ?? null);
    const matches = [];
    let previousRoundIds = [];
    const roundCount = Math.log2(size);
    for (let round = 1; round <= roundCount; round += 1) {
        const matchCount = size / 2 ** round;
        const roundIds = [];
        for (let index = 0; index < matchCount; index += 1) {
            const id = eventId + '-' + divisionId + '-playoff-r' + round + '-' + (index + 1);
            const leftTeamId = round === 1 ? slots[index * 2] : null;
            const rightTeamId = round === 1 ? slots[index * 2 + 1] : null;
            const leftSourceMatchId = round > 1 ? previousRoundIds[index * 2] : undefined;
            const rightSourceMatchId = round > 1 ? previousRoundIds[index * 2 + 1] : undefined;
            matches.push({
                id,
                divisionId,
                round,
                leftTeamId,
                rightTeamId,
                ...(leftSourceMatchId ? { leftSourceMatchId } : {}),
                ...(rightSourceMatchId ? { rightSourceMatchId } : {}),
                phase: 'PLAYOFF',
                status: round === 1 && (leftTeamId || rightTeamId) && !(leftTeamId && rightTeamId) ? 'BYE' : 'SCHEDULED',
            });
            roundIds.push(id);
        }
        previousRoundIds = roundIds;
    }
    if (rules) {
        for (const m of matches) {
            const capacity = size / 2 ** (m.round - 1);
            const label = capacity === 2 ? 'Final' : capacity === 4 ? 'Semifinals' : capacity === 8 ? 'Quarterfinals' : 'Round of ' + capacity;
            m.roundLabel = capacity > rules.startRound ? 'Play-in · ' + label : label;
        }
        if (rules.third && seededTeamIds.length >= 4) {
            const final = matches[matches.length - 1];
            matches.splice(-1, 0, { ...final, id: final.id + '-third', placement: true, roundLabel: 'Third place' });
        }
    }
    return matches;
}
/** Select the configured top X after standings are final, then seed a full advancement bracket. */
function playoffBracketForDivision(division, standings, eventId) {
    const advancing = standings.slice(0, Math.min(division.qualifiers, standings.length)).map(row => row.teamId);
    return advancing.length < 2 ? [] : generatePlayoffBracket(division.divisionId, advancing, eventId);
}
/** Resolve winners into the next playoff round and carry single-team byes forward. */
function advancePlayoffBracket(matches, reportedWinners) {
    const resolved = matches.map(match => ({ ...match }));
    const byId = new Map(resolved.map(match => [match.id, match]));
    const emptySource = (id) => {
        if (!id)
            return true;
        const source = byId.get(id);
        return source?.status === 'BYE' && !source.winnerTeamId;
    };
    for (const match of resolved.sort((left, right) => left.round - right.round)) {
        const sourceTeam = (id) => {
            const source = byId.get(id);
            if (!source?.winnerTeamId)
                return null;
            if (!match.placement)
                return source.winnerTeamId;
            return source.leftTeamId === source.winnerTeamId ? source.rightTeamId : source.leftTeamId;
        };
        if (match.leftSourceMatchId)
            match.leftTeamId = sourceTeam(match.leftSourceMatchId);
        if (match.rightSourceMatchId)
            match.rightTeamId = sourceTeam(match.rightSourceMatchId);
        const reportedWinner = reportedWinners[match.id];
        if (reportedWinner) {
            if (reportedWinner !== match.leftTeamId && reportedWinner !== match.rightTeamId)
                throw new Error('A playoff winner must be one of the teams in that match.');
            match.winnerTeamId = reportedWinner;
            match.status = 'COMPLETED';
        }
        else if (match.leftTeamId && !match.rightTeamId && emptySource(match.rightSourceMatchId) ||
            match.rightTeamId && !match.leftTeamId && emptySource(match.leftSourceMatchId)) {
            match.winnerTeamId = match.leftTeamId || match.rightTeamId || undefined;
            match.status = 'BYE';
        }
        else if (match.leftTeamId || match.rightTeamId || match.leftSourceMatchId || match.rightSourceMatchId) {
            match.status = 'SCHEDULED';
            delete match.winnerTeamId;
        }
    }
    return resolved;
}
function resolveTournament(snapshot, eventId, byId) {
    const plan = snapshot.tournamentPlan;
    if (!plan || snapshot.scheduleDraft?.published !== true)
        return snapshot;
    const schedule = Array.isArray(snapshot.schedule) ? snapshot.schedule : [];
    const controller = snapshot.controller;
    const completed = { ...(controller?.completedMatches ?? {}) };
    const active = controller?.activeMatch;
    const inactive = controller?.inactiveMatch;
    for (const m of [active, inactive])
        if (m?.complete)
            completed[m.id] = m;
    const finalFor = (row) => {
        const result = completed[row.id] ?? (active?.id === row.id ? active : undefined);
        if (!result || result.complete !== true)
            return undefined;
        const leftEntryId = result.leftEntryId ?? row.leftEntryId, rightEntryId = result.rightEntryId ?? row.rightEntryId;
        if (![leftEntryId, rightEntryId].includes(row.leftEntryId) || ![leftEntryId, rightEntryId].includes(row.rightEntryId) || leftEntryId === rightEntryId)
            return undefined;
        const leftScore = leftEntryId === row.leftEntryId ? Number(result.leftScore) : Number(result.rightScore);
        const rightScore = rightEntryId === row.rightEntryId ? Number(result.rightScore) : Number(result.leftScore);
        if (!Number.isInteger(leftScore) || !Number.isInteger(rightScore) || leftScore < 0 || rightScore < 0)
            return undefined;
        const terms = snapshot.event?.matchTerms ?? {};
        const regulationMs = Math.max(0, Number(terms.matchMinutes ?? 0) * 60000);
        const elapsed = Number.isFinite(Number(result.elapsedGameMs ?? result.activeGameMs)) ? Number(result.elapsedGameMs ?? result.activeGameMs) : Math.max(0, regulationMs - Math.max(0, Number(result.gameMs ?? regulationMs)));
        return { leftScore, rightScore, elapsedGameMs: elapsed, leftEntryId, rightEntryId };
    };
    for (const row of schedule) {
        if (row.phase !== 'PRELIM')
            continue;
        for (const side of ['left', 'right']) {
            const id = row[side + 'EntryId'] ?? row[side + 'TeamId'];
            if (id && !byId.has(id))
                byId.set(id, { name: row[side] || id });
        }
    }
    const nextPlayoffs = {};
    const standingsOutput = [];
    const playoffSchedule = [];
    const fields = (snapshot.fields ?? []);
    const start = String(snapshot.scheduleDraft?.start || '09:00');
    const terms = snapshot.event?.matchTerms ?? {};
    const slotMinutes = Math.max(1, Number(snapshot.scheduleDraft?.matchMinutes) || Math.ceil(Number(terms.matchMinutes || 10) + Number(terms.betweenMatchesSeconds || 0) / 60));
    // Reserve actual field slots, including pending rounds. Times are venue-local.
    const available = new Map();
    const at = (date, time) => Date.parse(date + 'T00:00:00Z') / 60000 + Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
    for (const row of schedule) {
        if (row.phase !== 'PRELIM')
            continue;
        row.leftEntryId ??= row.leftTeamId;
        row.rightEntryId ??= row.rightTeamId;
        const offset=snapshot.scheduleDraft.deckBOffset;
      const end=at(row.date,String(row.time||start))+slotMinutes-(row.deck==='B'&&row.mixedDeck&&Number.isInteger(offset)&&offset>0&&offset<slotMinutes?offset:0);
        if (Number.isFinite(end))
            available.set(row.field, Math.max(available.get(row.field) ?? 0, end));
    }
    const options = snapshot.scheduleDraft?.playoffRules;
    const waiting = options && schedule.some(row => row.phase === 'PRELIM' && !finalFor(row));
    for (const division of [...plan.divisions].sort((a, b) => a.playoffDate.localeCompare(b.playoffDate) || a.order - b.order)) {
        const prelim = schedule.filter(row => row.divisionId === division.divisionId && row.phase === 'PRELIM');
        const knockout = snapshot.scheduleDraft?.libraryFormat === 'knockout';
        if (!prelim.length && !knockout)
            continue;
        const results = prelim.map(row => ({ row, result: finalFor(row) }));
        const teamIds = [...new Set(prelim.flatMap(row => [row.leftEntryId, row.rightEntryId]).filter(Boolean))];
        const rankingResults = results.filter(item => item.result).map(({ row, result }) => ({
            divisionId: division.divisionId, leftTeamId: String(row.leftEntryId), rightTeamId: String(row.rightEntryId),
            leftScore: result.leftScore, rightScore: result.rightScore, elapsedGameMs: result.elapsedGameMs,
        }));
        const ranked = rankDivisionStandings(teamIds, rankingResults);
        standingsOutput.push({ divisionId: division.divisionId, teams: ranked.map((row, index) => ({ ...row, seed: index + 1, name: byId.get(row.teamId)?.name ?? row.teamId })) });
        const rules = options?.[division.divisionId];
        if (waiting || rules?.count === 0 || results.some(item => !item.result))
            continue;
        let qualifiers = knockout ? division.manualTeams.map((name, i) => {
            const id = division.divisionId + '-team-' + (i + 1);
            byId.set(id, { name });
            return id;
        }) : ranked.slice(0, Math.min(division.qualifiers, ranked.length)).map(row => row.teamId);
        if (rules?.perBracket && !knockout) {
            const first = new Set(division.manualTeams.slice(0, rules.cut).map((_, i) => division.divisionId + '-team-' + (i + 1)));
            const taken = [0, 0];
            qualifiers = ranked.filter(row => ++taken[first.has(row.teamId) ? 0 : 1] <= rules.count / 2).map(row => row.teamId);
            if (rules.playoffSeeding === 'crossover' && rules.count === 4) {
              // Standard slots 1/4 and 2/3 become A1/B2 and A2/B1.
              const a = qualifiers.filter(id => first.has(id));
              const b = qualifiers.filter(id => !first.has(id));
              if (a.length !== 2 || b.length !== 2) throw Error('Crossover semifinals require two qualifiers from each bracket.');
              qualifiers = [...a, ...b];
            } else if (rules.playoffSeeding === 'perMatch') {
              // Qualify by the existing prelim standings first. Count all games, including draws.
              const games = new Map(teamIds.map(id => [id, 0]));
              for (const {leftTeamId, rightTeamId} of rankingResults) {
                for (const id of [leftTeamId, rightTeamId]) games.set(id, (games.get(id) || 0) + 1);
              }
              const selected = new Set(qualifiers);
              const seeds = ranked.filter(row => selected.has(row.teamId)).map(row => ({
                ...row, played: games.get(row.teamId) || 1
              }));
              // Cross multiply before comparing so rounding cannot break ties.
              // Stable sort keeps prelim order if every rate ties.
              seeds.sort((a, b) =>
                b.matchWins * a.played - a.matchWins * b.played ||
                (b.pointsScored - b.pointsConceded) * a.played - (a.pointsScored - a.pointsConceded) * b.played ||
                b.pointsScored * a.played - a.pointsScored * b.played ||
                a.pointsConceded * b.played - b.pointsConceded * a.played
              );
              qualifiers = seeds.map(row => row.teamId);
              standingsOutput[standingsOutput.length - 1].playoffSeeds = seeds.map((row, index) => ({
                teamId: row.teamId, seed: index + 1, played: row.played, wins: row.matchWins
              }));
            }
        }
        if (qualifiers.length < 2)
            continue;
        let bracket = generatePlayoffBracket(division.divisionId, qualifiers, eventId, rules);
        const reportedWinners = {};
        for (const match of bracket) {
            const row = schedule.find(item => item.id === match.id);
            const result = row && finalFor(row);
            if (result) {
                if (result.leftScore > result.rightScore)
                    reportedWinners[match.id] = String(row.leftEntryId);
                else if (result.rightScore > result.leftScore)
                    reportedWinners[match.id] = String(row.rightEntryId);
                else {
                    const savedMatch = completed[match.id] ?? (active?.id === match.id ? active : undefined);
                    const overtimeWinner = savedMatch?.overtimeWinnerTeamId ?? savedMatch?.winnerTeamId;
                    if (overtimeWinner === row.leftEntryId || overtimeWinner === row.rightEntryId)
                        reportedWinners[match.id] = String(overtimeWinner);
                }
            }
        }
        bracket = advancePlayoffBracket(bracket, reportedWinners);
        nextPlayoffs[division.divisionId] = bracket;
        const divisionFieldNames = division.fieldNames.length ? division.fieldNames : plan.fields;
        let earliest = at(division.playoffDate, start);
        for (const row of prelim) {
            const offset=snapshot.scheduleDraft.deckBOffset;
      const end=at(row.date,String(row.time||start))+slotMinutes-(row.deck==='B'&&row.mixedDeck&&Number.isInteger(offset)&&offset>0&&offset<slotMinutes?offset:0);
            if (Number.isFinite(end))
                earliest = Math.max(earliest, end);
        }
        const rest = Number.isInteger(rules?.rest) && rules.rest > 0 && rules.rest <= 180 ? Number(rules.rest) : 0;
        if (prelim.length && rest)
            earliest = Math.max(earliest, available.get(divisionFieldNames[0]) ?? 0) + rest;
        let round = 0, roundEnd = earliest;
        for (const match of bracket) {
            if (match.round !== round) {
                earliest = roundEnd + (round ? rest : 0);
                round = match.round;
            }
            const bye = match.status === 'BYE' || (!match.rightSourceMatchId && !match.rightTeamId && match.leftSourceMatchId);
            const opens = (name) => Math.max(earliest, available.get(name) ?? 0);
            const field = divisionFieldNames.reduce((a, b) => opens(b) < opens(a) ? b : a);
            const minute = opens(field);
            if (!bye) {
                available.set(field, minute + slotMinutes);
                roundEnd = Math.max(roundEnd, minute + slotMinutes);
            }
            const iso = Number.isFinite(minute) ? new Date(minute * 60000).toISOString() : '';
            const name = (id) => id ? byId.get(id)?.name ?? id : '';
            playoffSchedule.push({ ...(snapshot.scheduleDraft?.libraryFormat ? { prelimBlock: 10000 + playoffSchedule.length, deck: "A", divisionName: division.name } : {}), ...match, eventId, leftEntryId: match.leftTeamId, rightEntryId: match.rightTeamId,
                left: name(match.leftTeamId), right: name(match.rightTeamId), field: bye ? '' : field,
                fieldId: bye ? null : fields.find(f => f.name === field)?.id ?? null,
                date: iso.slice(0, 10) || division.playoffDate, time: bye ? '' : iso.slice(11, 16),
                status: bye ? 'BYE' : match.winnerTeamId ? 'Completed' : match.leftTeamId && match.rightTeamId ? 'Scheduled' : 'Pending' });
        }
    }
  // Pair only explicitly linked four-seed brackets on the same field.
  // Seeding and winner resolution above stay independent for each division.
  if(options && [6,8].includes(playoffSchedule.length) && plan.divisions.length===2){
    const lanes=['A','B'].map(deck=>playoffSchedule.filter(m=>options[m.divisionId]?.deck===deck));
    const sets=playoffSchedule.length/2;
    if(lanes.every(lane=>lane.length===sets && (sets===3||lane[2].placement===true) && lane.every(m=>m.field===playoffSchedule[0].field && m.status!=='BYE'))){
      const first=playoffSchedule[0];
      const offset=snapshot.scheduleDraft.deckBOffset;
      const delay=Number.isInteger(offset)&&offset>0&&offset<slotMinutes?offset:0;
      const startAt=at(first.date,first.time);
      const rest=Number(options[first.divisionId].rest||0);
      const block=Math.max(0,...schedule.filter(m=>m.phase==='PRELIM').map(m=>Number(m.prelimBlock)||0));
      playoffSchedule.length=0;
      for(let i=0;i<sets;i++){
        const minute=startAt+i*slotMinutes+(i>=2?rest:0);
        const pair=lanes.map(lane=>lane[i]);
        const waitingForSeeds=pair.some(m=>!m.leftTeamId||!m.rightTeamId);
        pair.forEach((m,j)=>{
          const iso=new Date((minute+j*delay)*60000).toISOString();
          Object.assign(m,{mixedDeck:true,deck:'AB'[j],prelimBlock:block+i+1,date:iso.slice(0,10),time:iso.slice(11,16)});
          if(waitingForSeeds&&m.status==='Scheduled')m.status='Pending';
          playoffSchedule.push(m);
        });
      }
    }
  }
    snapshot.standings = standingsOutput;
    snapshot.playoffs = nextPlayoffs;
    const prelim = schedule.filter(row => row.phase !== 'PLAYOFF');
    const existingIds = new Set(prelim.map(row => String(row.id)));
    snapshot.schedule = [...prelim, ...playoffSchedule.filter(row => !existingIds.has(String(row.id)))];
    return snapshot;
}

window.PbnTournamentPlanner.generatePlayoffBracket=generatePlayoffBracket;
window.PbnTournamentPlanner.resolveTournament=resolveTournament;
})();
