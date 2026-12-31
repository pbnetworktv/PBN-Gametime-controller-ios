(() => {
  const {esc,clock}=window.PbnMixed;
  const requireValue=(ok,msg)=>{if(!ok)throw Error(msg)};
  const lines=s=>s.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
  function parse(input){
    const {start,slot,minutes,pause,race}=input;
    requireValue(/^([01]\d|2[0-3]):[0-5]\d$/.test(start),'Choose the first horn.');
    for(const [v,min,max] of [[minutes,1,180],[slot,1,180],[pause,10,1800],[race,0,7]])
      requireValue(Number.isInteger(v)&&v>=min&&v<=max,'Check the timing and race limits.');
    const divisions=[],teams=new Map(),warnings=[];
    function add(name,t,existing=false){
      requireValue(name&&name.length<=60&&t.length&&t.length<=80&&!/[<>"`]/.test(t),'Check team and division names.');
      let d=divisions.find(x=>x.name.toLowerCase()===name.toLowerCase());
      if(!d){d={name,names:[]};divisions.push(d)}
      const id=t.toLowerCase();
      if(teams.has(id))requireValue(existing&&d.names.includes(t),'Use a unique, consistent team name for '+t+'.');
      else {teams.set(id,d);d.names.push(t)}
      return d.name;
    }
    let sets=[];
    if(input.mode==='pairs'){
      const last=new Map();
      sets=lines(input.draw).map((line,i)=>{
        const games=line.split('|');
        requireValue(games.length<=2,'Set '+(i+1)+' has more than two matches.');
        return games.map(g=>{
          const parts=g.split(':'),name=parts.length===1?'Open':parts.shift().trim();
          const pair=parts.join(':').trim().split(/\s+vs\.?\s+/i);
          requireValue(pair.length===2,'Use Team A vs Team B in set '+(i+1)+'.');
          const [left,right]=pair;
          const division=add(name,left,true);add(name,right,true);
          for(const team of pair){
            requireValue(last.get(team)!==i,team+' is booked twice in set '+(i+1)+'.');
            if(last.get(team)===i-1)warnings.push(team+' plays consecutive sets '+i+' and '+(i+1)+'.');
            last.set(team,i);
          }
          return {left,right,division};
        });
      });
      requireValue(sets.length>0,'Paste one set per line.');
      requireValue(Number(start.slice(0,2))*60+Number(start.slice(3))+sets.length*slot<=1440,'The last set runs past midnight. Check the first horn and set length.');
    }else{
      for(const [name,list] of input.rosters){
        const names=lines(list);
        requireValue(names.length>=2,'Enter at least two teams per division.');
        for(const t of names)add(name.trim(),t);
      }
      requireValue(divisions.length===2,'Use two different division names.');
    }
    requireValue(divisions.length<=16&&teams.size<=256,'Use up to 16 divisions and 256 teams.');
    return {divisions,sets,warnings};
  }
  function show({hosts,today,time,create,manage,library,template}){
    const dialog=document.createElement('dialog');
    dialog.style.cssText='width:min(740px,96vw);max-width:96vw;max-height:94dvh;border:1px solid #344454;background:#0c1520;padding:0;border-radius:14px;overflow:auto';
    const host=document.createElement('div');dialog.append(host);document.body.append(dialog);
    const root=host.attachShadow({mode:'open'}),$=id=>root.getElementById(id);
    dialog.onclose=()=>dialog.remove();
    root.innerHTML=`<style>
    *{box-sizing:border-box}main{color:#f5f8fb;padding:clamp(14px,4vw,28px);font:15px/1.4 system-ui;text-align:left}
    header,footer{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}h2,p{margin:6px 0 12px}small{color:#c5fa66;font-weight:750;letter-spacing:1px}
    label,p{color:#c4d2e1;font-size:14px}section{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:14px 0}
    button,select,textarea,input{font:16px system-ui;border:1px solid #485b70;color:white;background:#162435;padding:10px;border-radius:7px;color-scheme:dark}
    label{display:block;min-width:0}input,select,textarea{width:100%;margin-top:5px}textarea{resize:vertical}button{font-size:14px;cursor:pointer;font-weight:bold}button.primary{background:#bffc55;color:#101725}
    [hidden]{display:none}aside{color:#ffca85;margin:12px 0;white-space:pre-line}summary{cursor:pointer}footer{margin-top:16px}#review{white-space:pre-line;overflow-wrap:anywhere}
    @media(max-width:480px){section.names{grid-template-columns:1fr}}
    </style><main><header><div><small>FIELD MANAGER / PRIVATE</small><h2>Run a tournament</h2></div><button id="close">Close</button></header>
    <p>Run today or save a future date. No public listing, registration or payment setup. Staff control timeouts and concessions. Choose your league or verified venue for Roku.</p>
    <form id="form">
    <label>Event name<input id="name" required minlength="3" maxlength="100" placeholder="The Ranch"></label>
    <section class="names"><label>Organizer<select id="org">${hosts.map((s,i)=>'<option value="'+i+'">'+esc(s.name)+' · '+(s.type==='FIELD'?'Venue':'League')+'</option>').join('')}<option value="-1">Local only · no Roku sync</option></select></label>
    <label>Venue<input id="venue" required maxlength="160"></label></section>
    <section><label>Event date<input id="date" type="date" required value="${today}"></label><label>First horn<input id="start" type="time" required value="${time}"></label></section>
    <section class="names"><label>Event type<select id="ranking"><option value="PRACTICE">Unranked</option><option value="RANKED">Ranked</option></select></label>
    <label>Venue time zone<select id="zone">${[...new Set([Intl.DateTimeFormat().resolvedOptions().timeZone||'America/Chicago','America/Chicago','America/New_York','America/Denver','America/Los_Angeles','America/Phoenix','UTC'])].map(z=>'<option>'+esc(z)+'</option>').join('')}</select></label></section>
    <label>Schedule<select id="mode">${library?'<option value="library">'+(template?esc(template.title):'Use a saved schedule')+'</option>':''}<option value="teams">Build from two divisions</option><option value="pairs">Use existing matchups</option></select></label>
    <section id="teams" class="names">${['D4','D5'].map((n,i)=>'<label>Division '+(i+1)+'<input id="d'+i+'" maxlength="60" value="'+n+'"><textarea id="t'+i+'" rows="5" aria-label="Teams for division '+(i+1)+'" placeholder="Paste one team per line"></textarea></label>').join('')}</section>
    <div id="pairs" hidden><p>One set per line. Use “vs” between teams and | between decks. Division names are optional.</p><textarea id="draw" rows="6" aria-label="Matchups" placeholder="D4: Mismatch vs TTG | D5: Skittles vs MWR 1"></textarea></div>
    <details><summary>Clock and schedule settings</summary><section>
    ${[['slot','Minutes per set',30,1,180],['minutes','Game minutes',5,1,180],['pause','Break seconds',120,10,1800],['race','Race to · 0 for timed only',4,0,7]].map(([id,label,v,min,max])=>'<label>'+label+'<input id="'+id+'" type="number" required min="'+min+'" max="'+max+'" value="'+v+'"></label>').join('')}
    </section></details><p id="summary"></p>
    <aside id="issue" role="alert"></aside><div id="review"></div>
    <footer><button id="manage" type="button">Manage organizers</button><button type="submit" id="submit" class="primary"></button></footer></form></main>`;
    const close=()=>dialog.close();$('close').onclick=close;
    $('manage').onclick=()=>{close();manage()};
    const pick=()=>{const o=hosts[+$('org').value];if(o?.type==='FIELD')$('venue').value=o.name};
    $('org').onchange=pick;pick();
    if(template){
      for(const k of ['start','slot','minutes','pause','race'])$(k).value=template[k];
      $('name').value=template.title;$('mode').disabled=true;
    }else $('mode').value='teams';
    let confirmed=false;
    function refresh(){
      confirmed=false;
      const manual=$('mode').value==='pairs';
      $('teams').hidden=manual||!!template;$('pairs').hidden=!manual;
      $('issue').textContent=$('review').textContent='';
      $('submit').textContent=template?'Create private tournament':manual?'Review matchups':'Continue to schedule';
      $('summary').textContent=$('minutes').value+' min game · '+$('pause').value+' sec break · '+(+$('race').value?'Race to '+$('race').value:'Timed only')+' · '+$('slot').value+' min sets';
    }
    $('form').oninput=refresh;$('mode').onchange=()=>{if($('mode').value==='library'&&!template){close();library()}else refresh()};refresh();
    $('form').onsubmit=e=>{
      e.preventDefault();
      try{
        const v=id=>$(id).value.trim();
        const input={ranking:v('ranking'),zone:v('zone'),mode:v('mode'),date:v('date'),name:v('name'),venue:v('venue'),org:hosts[+v('org')],start:v('start'),slot:+v('slot'),minutes:+v('minutes'),pause:+v('pause'),race:+v('race'),draw:v('draw'),rosters:[0,1].map(i=>[v('d'+i),v('t'+i)])};
        requireValue(input.org||input.ranking==='PRACTICE','Select a league or verified venue for a ranked event.');
        requireValue(input.name.length>=3&&input.venue,'Enter an event name and venue.');
        const data=template?window.PbnLibrary.materialize(template,input):parse(input);
        if(template)input.breaks=data.breaks;
        if(input.mode==='pairs'&&!confirmed){
          $('issue').textContent=data.warnings.join('\n');
          $('review').textContent=data.sets.map((r,i)=>clock(input,i,true)+'   '+r.map(m=>m.division+' · '+m.left+' vs '+m.right).join('   /   ')).join('\n');
          $('submit').textContent='Save private draft';confirmed=true;return;
        }
        if(create(input,data)!==false)close();
      }catch(e){$('issue').textContent=e.message}
    };
    dialog.showModal();
  }
  window.PbnGameDay={parse,show};
})();
