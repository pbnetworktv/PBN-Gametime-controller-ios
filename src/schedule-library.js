// Private draws stay separate from event workspaces. Only materialize on assignment.
(() => {
  const M=window.PbnMixed,{clock,esc}=M;
  const copy=v=>JSON.parse(JSON.stringify(v));
  const check=(ok,msg)=>{if(!ok)throw Error(msg)};
  const blank=(i=0)=>({id:'d'+i,name:'D'+(4+i),names:[],cut:0});
  const fresh=()=>({id:crypto.randomUUID(),title:'',format:'fixed',ds:[blank(),blank(1)],games:4,rest:1,cross:true,pack:true,split:true,
    start:'07:30',slot:30,minutes:5,pause:120,race:4,qualifiers:4,sets:[],breaks:{}});
  function groups(c,d){
    if(d.mode==='pool'||(!d.mode&&c.cross))return [d.names];
    if(!c.guided)return [d.names.slice(0,d.cut),d.names.slice(d.cut)].filter(a=>a.length);
    let offset=0;
    return d.sizes.map(size=>{const start=offset;offset+=size;return d.names.slice(start,offset)});
  }
  function validate(c){
    check(c.title.trim()&&c.title.length<=90,'Name this schedule.');
    check(['fixed','ranch','round','knockout'].includes(c.format)&&c.ds.length&&c.ds.length<=16,'Check format and divisions.');
    check(/^([01]\d|2[0-3]):[0-5]\d$/.test(c.start),'Enter the first horn.');
    for(const [k,min,max] of [['minutes',1,180],['slot',c.minutes,180],['pause',10,1800],['race',0,7],['games',1,20],['rest',0,8],['qualifiers',0,256]])
      check(Number.isInteger(c[k])&&c[k]>=min&&c[k]<=max,'Check '+k+' ('+min+'–'+max+').');
    check(c.qualifiers!==1,'Choose 0 or at least two playoff teams.');
    const teams=new Set(),divs=new Set();
    c.ds.forEach((d,i)=>{
      check(d.id==='d'+i&&d.name&&d.name.length<=60&&!divs.has(d.name.toLowerCase()),'Give each division a unique name.');
      divs.add(d.name.toLowerCase());
      check(d.names.length>=2&&Number.isInteger(d.cut)&&d.cut>=0&&d.cut<=d.names.length,'Check teams and bracket size in '+d.name+'.');
      for(const n of d.names){
        check(n.trim()&&n.length<=80&&!teams.has(n.toLowerCase()),'Use unique team names up to 80 characters. Check '+n+'.');
        teams.add(n.toLowerCase());
      }
      if(c.guided&&d.mode){
        check(['pool','brackets'].includes(d.mode)&&c.cross===c.ds.every(v=>v.mode==='pool'),'Review division formats before building.');
        check(d.sizes.every(n=>Number.isInteger(n)&&n>0)&&d.sizes.reduce((sum,n)=>sum+n,0)===d.names.length&&
          d.cut===(d.sizes.length>1?d.sizes[0]:0)&&(d.mode!=='pool'||d.sizes.length===1),'Review the format for '+d.name+'.');
      }
      const r=rules(c,d);
      check(Number.isInteger(r.count)&&r.count>=0&&r.count!==1&&r.count<=d.names.length,d.name+' needs 0 or 2–'+d.names.length+' qualifiers.');
      check(!r.perBracket||d.cut>0&&d.cut<d.names.length,'Set a bracket split for '+d.name+' before qualifying by bracket.');
      check(!r.perBracket||Math.min(d.cut,d.names.length-d.cut)>=r.count/2,d.name+' needs enough teams in both brackets.');
      check(Number.isInteger(r.rest)&&r.rest>=0&&r.rest<=180,'Set round rest between 0 and 180 minutes.');
      if(r.count&&r.manual)window.PbnTournamentPlanner.generatePlayoffBracket(d.id,d.names.slice(0,r.count),'preview',r);
      if(c.format!=='knockout')for(const a of groups(c,d)){
        const g=c.format==='round'?a.length-1:c.games;
        if(d.mode){
          const group=d.name+(d.mode==='pool'?' pool':' bracket '+(d.sizes.indexOf(a.length)+1));
          check(g<a.length,group+' has '+a.length+' teams. Each can face at most '+(a.length-1)+' different opponents. '+(d.mode==='pool'?'Add teams or lower matches per team.':'Choose one division pool, increase bracket size or lower matches per team.'));
          check(!(a.length*g%2),group+' has an odd number of teams. Choose an even number of matches per team.');
        }
        check(g>0&&g<=20&&g<a.length&&!(a.length*g%2),d.name+' cannot give '+a.length+' teams '+g+' unique games each. Change the guarantee or bracket split.');
      }
    });
    check(teams.size<=256,'Use up to 256 teams.');
    if(c.format==='ranch')check(c.split&&c.ds.length===2,'The Ranch uses two divisions and split decks.');
  }
  function draw(c){
    validate(c);
    if(c.format==='knockout')return [];
    if(c.format==='ranch'||(c.guided&&c.format==='fixed'&&c.split&&c.cross&&c.pack&&c.rest<=1&&c.games===4&&
       c.ds.length===2&&c.ds[0].names.length===9&&c.ds[1].names.length===7&&(c.ds.every(d=>d.mode==='pool')||c.ds[0].cut===5&&c.ds[1].cut===4)))return M.seeded(c);
    if(c.format==='fixed'&&c.ds.length===2&&c.split&&(!c.guided||c.cross||c.ds.every(d=>d.sizes.length<=2)))return M.generate(c);
    const queues=c.ds.map(d=>{
      const q=[];
      for(const a of groups(c,d)){
        const g=c.format==='round'?a.length-1:c.games;
        // A regular graph on a circle, with opposite seeds paired for odd degrees.
        for(let step=1;step<=Math.floor(g/2);step++)a.forEach((left,i)=>q.push({division:d.id,left,right:a[(i+step)%a.length]}));
        if(g%2)for(let i=0;i<a.length/2;i++)q.push({division:d.id,left:a[i],right:a[i+a.length/2]});
      }
      return q;
    });
    const sets=[],last=new Map();
    while(queues.some(q=>q.length)){
      const row=[],i=sets.length;
      for(let j=0;j<(c.split?2:1);j++){
        const index=queues.length===2&&c.split?j:(i*(c.split?2:1)+j)%queues.length;
        for(let k=0;k<queues.length;k++){
          const q=queues[(index+k)%queues.length];
          if(j&&!c.pack&&row[0]?.division===q[0]?.division)continue;
          const pos=q.findIndex(m=>[m.left,m.right].every(n=>!last.has(n)||i-last.get(n)>c.rest));
          if(pos<0)continue;
          const [m]=q.splice(pos,1);row.push(m);last.set(m.left,i);last.set(m.right,i);break;
        }
      }
      check(row.length,'No eligible teams for set '+(i+1)+'. Reduce rest or change the draw.');
      sets.push([row[0],row[1]||null]);
    }
    return sets;
  }
  const expected=(c,d,n)=>c.format==='round'?groups(c,d).find(a=>a.includes(n)).length-1:c.games;
  function issues(c){
    try{
      validate(c);
      const errors=[],last=new Map(),seen=new Set(),counts=new Map();
      for(const [i,b] of Object.entries(c.breaks))check(Number.isInteger(+i)&&+i>0&&+i<c.sets.length&&Number.isInteger(b)&&b>0&&b<=360,'Check break lengths.');
      if(c.format!=='knockout'){
        check(c.sets.length,'Generate the schedule first.');
        c.sets.forEach((row,i)=>{
          check(row[0]&&row.length===2&&(!row[1]||c.split),'Check deck assignments in set '+(i+1)+'.');
          for(const m of row.filter(Boolean)){
            const d=c.ds.find(d=>d.id===m.division);
            check(m.left!==m.right&&d&&groups(c,d).some(a=>a.includes(m.left)&&a.includes(m.right)),'Check pairing in set '+(i+1)+'.');
            const key=JSON.stringify([m.left,m.right].sort());
            check(!seen.has(key),'Repeat match in set '+(i+1)+'.');seen.add(key);
            for(const n of [m.left,m.right]){
              if(last.has(n)&&i-last.get(n)+Object.entries(c.breaks).reduce((v,[k,b])=>v+(+k>last.get(n)&&+k<=i?Math.floor(b/c.slot):0),0)<=c.rest)errors.push(n+' needs rest between sets '+(last.get(n)+1)+' and '+(i+1)+'.');
              last.set(n,i);counts.set(n,(counts.get(n)||0)+1);
            }
          }
        });
        for(const d of c.ds)for(const n of d.names)check(counts.get(n)===expected(c,d,n),'Check match count for '+n+'.');
        if((!c.guided||c.flow==='pair')&&c.ds.length===2&&c.split&&['fixed','ranch'].includes(c.format))errors.push(...M.inspect(c,c.sets));
      }else check(c.generated&&!c.sets.length,'Generate the bracket first.');
      check(startMinute(c)+finish(c)<=1440,'Estimated finish is after midnight. Adjust the start or set length.');
      return [...new Set(errors)];
    }catch(e){return [e.message]}
  }
  function rules(c,d){
    const ko=c.format==='knockout',perBracket=!ko&&!!d.perBracket;
    const count=ko?d.names.length:perBracket?2*(d.advance??Math.min(2,d.cut,d.names.length-d.cut)):(d.advance??Math.min(c.qualifiers,d.names.length));
    const size=2**Math.ceil(Math.log2(Math.max(2,count)));
    const manual=!!d.manual&&size>count;
    return {count,perBracket,cut:d.cut,startRound:d.startRound||(size>count&&count>3?size/2:size),manual,rest:d.restMinutes??0,
      byes:manual?String(d.byeList||'').split(',').filter(v=>v.trim()).map(Number):[],third:!!d.third&&count>=4};
  }
  const playoffCount=c=>c.ds.reduce((v,d)=>{
    const r=rules(c,d);return v+Math.max(0,r.count-1)+Number(r.third);
  },0);
  function playoffDecks(c){
    if(!c.guided||c.flow==='single'||c.ds.length!==2||!c.ds.every(d=>{
      const r=rules(c,d);return r.count===4&&!r.third;
    }))return [];
    const [a,b]=c.ds;
    return /^d4$/i.test(b.name)&&/^d5$/i.test(a.name)?[b,a]:[a,b];
  }
  const paired=c=>c.splitPlayoffs&&playoffDecks(c).length===2;
  const sharedRest=c=>Math.max(...c.ds.map(d=>rules(c,d).rest));
  function finish(c){
    if(paired(c))return 3*c.slot+2*sharedRest(c);
    let extra=0;
    for(const d of c.ds){
      const r=rules(c,d);if(r.count<2)continue;
      if(c.sets.length)extra+=r.rest;
      extra+=(r.count-1+Number(r.third))*c.slot+(Math.ceil(Math.log2(r.count))-1)*r.rest;
    }
    return extra;
  }
  function startMinute(c){
    return Number(c.start.slice(0,2))*60+Number(c.start.slice(3))+c.sets.length*c.slot+Object.values(c.breaks).reduce((a,b)=>a+b,0);
  }
  const display=n=>clock({start:'00:00',slot:1},n,true);
  function materialize(template,input){
    const c={...copy(template),...input,format:template.format};
    const errors=issues(c);check(!errors.length,errors[0]);
    return {divisions:c.ds,sets:c.sets.map(r=>r.filter(Boolean).map(m=>({...m,division:c.ds.find(d=>d.id===m.division).name}))),
      playoffRules:c.ds.map(d=>paired(c)?{...rules(c,d),deck:'AB'[playoffDecks(c).indexOf(d)],rest:sharedRest(c)}:rules(c,d)),qualifiers:Math.max(...c.ds.map(d=>rules(c,d).count)),knockout:c.format==='knockout',breaks:c.breaks,config:c};
  }
  function bracket(c){
    const start=startMinute(c);let time=start;
    const split=paired(c);
    return (split?playoffDecks(c):c.ds).map((d,index)=>{
      if(split)time=start;
      const r=rules(c,d),n=r.count;if(!n)return '';
      if(split)r.rest=sharedRest(c);
      if(c.sets.length)time+=r.rest;
      const a=c.format==='knockout'?d.names:Array.from({length:n},(_,i)=>'Seed '+(i+1));
      const rows=window.PbnTournamentPlanner.generatePlayoffBracket(d.id,a,'preview',r);
      const numbers=new Map();let game=0,round=0;
      function side(m,k){
        const src=rows.find(x=>x.id===m[k+'SourceMatchId']);
        if(!src)return esc(m[k+'TeamId']);
        if(src.status==='BYE')return esc(src.leftTeamId||src.rightTeamId);
        return (m.placement?'Loser ':'Winner ')+numbers.get(src.id);
      }
      return '<section><h2>'+esc(d.name)+(split?' · Deck '+'AB'[index]:' · Single elimination')+'</h2>'+rows.map(m=>{
        let heading='';
        if(m.round!==round){
          if(round)time+=r.rest;
          round=m.round;heading='<h3>'+esc(m.roundLabel==='Third place'?'Finals':m.roundLabel)+'</h3>';
        }
        if(m.status==='BYE')return heading+'<p>'+esc(m.leftTeamId||m.rightTeamId)+' · Bye → '+(rows.at(-1).round===round+1?'final':'next round')+'</p>';
        numbers.set(m.id,++game);const at=display(time);time+=c.slot;
        return heading+'<p><b>'+at+(split?' · Set '+(c.sets.length+game):'')+' · '+(m.placement?'Third place':m.roundLabel==='Final'?'Championship':'Match '+game)+'</b> &nbsp; '+side(m,'left')+' vs '+side(m,'right')+'</p>';
      }).join('')+'</section>';
    }).join('');
  }
  function print(c){
    const tab=window.open('','_blank');check(tab,'Allow popups to print this schedule.');
    const games=c.format==='knockout'?0:Math.max(...c.ds.flatMap(d=>d.names.map(n=>expected(c,d,n))));
    const playoffs=bracket(c);
    const html=M.printHTML({...c,games},c.sets,c.title)+(playoffs?'<article class="playoffs"><header><img src="'+esc(new URL('./gametime-logo.png',document.baseURI).href)+'"><div>'+esc(c.title)+'<h1>Playoffs</h1></div></header><div class="rounds">'+playoffs+'</div></article>':'');
    tab.document.open();tab.document.write(html);tab.onload=()=>tab.print();tab.document.close();tab.focus();
  }
  async function show({request,events,assign,alive}){
    const dialog=document.createElement('dialog');
    dialog.style.cssText='width:min(960px,98vw);max-width:98vw;max-height:95dvh;border:0;border-radius:18px;padding:0;background:#edf2f6;color:#10243a';
    const host=document.createElement('div');dialog.append(host);document.body.append(dialog);
    const root=host.attachShadow({mode:'open'}),$=id=>root.getElementById(id);
    let list=[],version=0,c,selected,undo,dirty=false,busy=false;
    dialog.onclose=()=>dialog.remove();
    dialog.oncancel=e=>{if(busy||dirty&&!confirm('Discard unsaved changes?'))e.preventDefault()};
    root.innerHTML=`<style>
      *{box-sizing:border-box}main{font:15px/1.45 system-ui;text-align:left;overflow-wrap:anywhere;padding:clamp(12px,3vw,26px)}
      header,footer,.bar{display:flex;gap:8px;align-items:center;flex-wrap:wrap}header,footer{justify-content:space-between}
      header{background:#0c1b2c;color:white;padding:18px 22px;font:15px system-ui}small{color:#baf95c;letter-spacing:1.5px;font-weight:800}
      h1,h2,p{margin:4px 0 10px}h1{font-size:22px}h2{font-size:18px}p,label{color:#425873}
      button,select,input,textarea{font:16px system-ui;border:1px solid #c3ced9;border-radius:9px;background:white;color:#10243a;padding:10px;max-width:100%}
      label{display:block;font-size:13px;font-weight:650;min-width:0}input,textarea,select{display:block;width:100%;margin-top:4px}
      [type=checkbox]{display:inline;width:auto;accent-color:#29653b}button,summary{font-size:14px;font-weight:700;cursor:pointer}button:hover{border-color:#50831b}
      button:disabled{opacity:.5;cursor:default}.go{background:#bbf65c;border-color:#abd85c}.dark{background:#17314a;color:white}
      section,details{background:white;border-radius:13px;padding:16px;margin:12px 0;border:1px solid #d6dfe8}
      .grid{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(min(154px,100%),1fr));margin:10px 0}
      .rosters{grid-template-columns:repeat(auto-fit,minmax(min(290px,100%),1fr))}textarea{resize:vertical}
      .row{display:grid;grid-template-columns:100px 1fr 1fr;gap:6px;margin:6px 0;align-items:stretch}
      .row button{text-align:left;min-width:0;overflow-wrap:anywhere}.row input{padding:5px;font-size:14px}.row b{display:block;color:#14653e;font-size:12px}
      .row .picked{background:#ddffaf;border-color:#5b9a1f}.row .bad{background:#fff0e5;border-color:#c45e14}
      aside{color:#9c330c;white-space:pre-line;font-weight:650}footer{position:sticky;bottom:0;padding:12px 0;background:#edf2f6;border-top:1px solid #bccdda}
      @media(max-width:560px){.row{grid-template-columns:74px 1fr 1fr;font-size:13px}.row button{font-size:13px;padding:6px}section{padding:10px}header{padding:12px}h1{font-size:18px}}
      main:has(#guide){padding:0}#guide{overflow-wrap:anywhere}
    </style><header><img src="./gametime-logo.png" alt="PBN GameTime" style="width:clamp(76px,20vw,120px);aspect-ratio:2.5;object-fit:cover"><div style="flex:1"><small>FIELD MANAGER</small><h1 style="margin:0;font-size:clamp(15px,4vw,22px)">Schedule builder</h1></div><button id="close">Close</button></header>
    <main><aside id="error" role="alert"></aside><div id="body">Loading your schedules…</div></main>`;
    const close=()=>dialog.close(),body=$('body');
    $('close').onclick=()=>{if(!busy&&(!dirty||confirm('Discard unsaved changes?')))close()};
    dialog.showModal();
    const fail=e=>{$('error').textContent=e.message;dialog.scrollTop=0};
    async function save(items){
      check(alive(),'Sign in again to save.');
      busy=true;body.inert=true;
      try{
        const result=await request('schedule-library',{method:'POST',body:JSON.stringify({items,version})});
        version=result.version;list=items;library();
      }finally{busy=false;body.inert=false}
    }
    const button=(id,label,cls='')=>'<button class="'+cls+'" data-do="'+id+'">'+label+'</button>';
    const summary=d=>d.ds.reduce((s,a)=>s+a.names.length,0)+' teams · '+d.sets.flat().filter(Boolean).length+' prelims · '+playoffCount(d)+' playoff matches'+(d.guided?' · '+d.ds.map(v=>esc(v.name)+((v.mode?v.mode==='pool':d.cross)?' pool':' brackets')).join(' / '):'');
    function guided(template){
      c=null;
      body.innerHTML='<div id="guide"></div>';
      window.PbnGuided({host:$('guide'),template,events,alive,scroll:()=>dialog.scrollTop=0,
        change:()=>dirty=true,leave:()=>{if(!dirty||confirm('Discard unsaved changes?'))library()},
        load:async id=>{
          busy=true;body.inert=true;
          try{return await request('community-events/'+encodeURIComponent(id)+'/registrations',{})}
          finally{busy=false;body.inert=false}
        },
        save:async draw=>{
          if(draw.generated){const errors=issues(draw);check(!errors.length,errors[0])}
          await save([draw,...list.filter(d=>d.id!==draw.id)]);
        }});
    }
    function library(){
      dirty=false;c=null;$('error').textContent='';dialog.scrollTop=0;
      body.innerHTML='<header style="border-radius:12px"><h2>My schedules</h2>'+button('new','+ Build schedule','go')+'</header>'+
        (list.length?'':'<section><h2>Plan ahead or build for today</h2><p>Save your draw here. Each tournament gets its own copy, so future edits won’t affect a live event.</p></section>')+
        button('advanced','Advanced builder')+list.map((d,i)=>{
          const ready=!issues(d).length;
          return '<section><h2>'+esc(d.title)+'</h2><p><strong>'+(ready?'Ready':'Draft')+'</strong> · '+summary(d)+' · '+esc(d.start)+'</p><div class="bar">'+
            (ready?button('use:'+i,'Use for tournament','go')+button('print:'+i,'Print / PDF'):'')+button('edit:'+i,'Edit')+button('copy:'+i,'Duplicate')+button('remove:'+i,'Delete')+'</div></section>';
        }).join('');
    }
    function edit(d){
      c=copy(d);selected=undo=null;dialog.scrollTop=0;
      const field=(k,label,type='number')=>'<label>'+label+'<input type="'+type+'" id="'+k+'" value="'+esc(c[k])+'"></label>';
      body.innerHTML=`<div class="bar">${button('back','‹ My schedules')}<b>One field · Xball</b></div>
        <section>${field('title','Schedule name','text')}<div class="grid"><label>Draw<select id="format">
        <option value="fixed">Guaranteed matches</option><option value="ranch">The Ranch · 9 + 7</option><option value="round">Round robin</option><option value="knockout">Single elimination</option></select></label>
        ${field('start','First horn','time')}${field('slot','Minutes per set')}${field('minutes','Game minutes')}${field('pause','Point break · seconds')}${field('race','Race to · 0 = timed')}</div>
        <div id="pre"><div class="grid">${field('games','Games per team')}${field('rest','Prelim rest · full sets')}</div>
        <div class="bar">${[['split','Split decks'],['cross','Allow bracket crossovers'],['pack','Fill both decks when one division finishes']].map(([k,l])=>'<label><input id="'+k+'" type="checkbox" '+(c[k]?'checked':'')+'> '+l+'</label>').join('')}</div></div></section>
        <div class="bar"><h2>Divisions &amp; seeds</h2>${button('add','+ Division')}</div>
        ${events.length?'<div class="bar"><select style="width:auto" id="event" aria-label="Registration source">'+events.map((e,i)=>'<option value="'+i+'">'+esc(e.name)+'</option>').join('')+'</select>'+button('import','Import registered teams')+'</div>':''}
        <p id="hint"></p><div id="rosters" class="grid rosters"></div>
        ${button('generate','Generate schedule','dark')}<div id="review"></div>
        <footer><strong id="status"></strong><div class="bar">${button('preview','Print / PDF')}${button('save','Save schedule','go')}</div></footer>`;
      $('format').value=c.format;
      $('rosters').innerHTML=c.ds.map((d,i)=>`<section><label>Division ${i+1}<input maxlength="60" id="div${i}" value="${esc(d.name)}"></label>
        <label>Teams in seed order · one per line<textarea rows="6" id="teams${i}">${esc(d.names.join('\n'))}</textarea></label>
        <label>Bracket 1 size · 0 for one group<input type="number" min="0" id="cut${i}" value="${d.cut}"></label>
        <p id="count${i}"></p>
        <div class="po" style="padding:12px;background:#f0f6fa;border-radius:10px"><h2>Playoffs</h2>
        <div id="scope${i}"><label>Qualify by<select id="source${i}"><option value="overall">Division standings</option><option value="each" ${d.perBracket?'selected':''}>Top teams from each bracket</option></select></label>
        <label>Qualifiers per selected group · 0 for none<input type="number" min="0" max="256" placeholder="Auto · up to 4" id="advance${i}" value="${esc(d.advance??'')}"></label></div>
        <label>Starting round<select id="round${i}">${[0,2,4,8,16,32,64,128,256].map(n=>'<option value="'+n+'" '+(n===d.startRound?'selected':'')+'>'+({0:'Automatic',2:'Final',4:'Semifinals',8:'Quarterfinals'}[n]||'Round of '+n)+'</option>').join('')}</select></label>
        <label>Break before this division’s playoffs and between rounds (min)<input type="number" min="0" max="180" id="rest${i}" value="${esc(d.restMinutes??0)}"></label>
        <label id="manualRow${i}"><input type="checkbox" id="manual${i}" ${d.manual?'checked':''}> Choose bye seeds manually</label>
        <label id="listRow${i}">Bye seeds, separated by commas<input id="list${i}" value="${esc(d.byeList||'')}"></label>
        <label id="thirdRow${i}"><input type="checkbox" id="third${i}" ${d.third?'checked':''}> Third-place match</label>
        <p id="forecast${i}"></p></div>${c.ds.length>1?button('drop:'+i,'Remove division'):''}</section>`).join('');
      settings();review();
    }
    function settings(){
      $('pre').hidden=c.format==='knockout';$('games').disabled=c.format==='round';
      $('hint').textContent=c.format==='ranch'?'Deck A needs 5 + 4 teams. Deck B needs 4 + 3. Use four matches per team, crossovers and both decks.':c.format==='knockout'?'Seed from top to bottom. Elimination matches run one at a time.':'The first group fills bracket 1. Remaining teams fill bracket 2. Crossovers allow opponents from either bracket in the division.';
      c.ds.forEach((d,i)=>{
        const r=rules(c,d),n=r.count,rounds=Math.ceil(Math.log2(Math.max(n,2))),byes=2**rounds-n;
        $('scope'+i).hidden=c.format==='knockout';
        $('manualRow'+i).hidden=!byes||!n;
        $('listRow'+i).hidden=!r.manual||!n;
        $('thirdRow'+i).hidden=n<4;
        $('advance'+i).placeholder=r.perBracket?'Auto · up to 2 each':'Auto · up to 4';
        const play=Math.max(0,rounds-Math.log2(r.startRound));
        $('forecast'+i).textContent=n<2?'No playoffs':n+' teams · '+rounds+' rounds · '+(play?play+' play-in '+(play===1?'round':'rounds')+' · ':'')+(byes?(r.manual?byes+' manual byes':byes===1?'Seed 1 gets a bye':'Seeds 1–'+byes+' get byes'):'No byes')+(r.startRound>2**rounds?' · Empty rounds skipped':'');
      });
      c.ds.forEach((d,i)=>$('count'+i).textContent=d.names.length+' teams'+(d.cut?' · '+d.cut+' + '+(d.names.length-d.cut):''));
    }
    function read(){
      for(const k of ['title','start','format'])c[k]=$(k).value.trim();
      for(const k of ['slot','race','pause','minutes','games','rest'])c[k]=$(k).value===''?-1:+$(k).value;
      for(const k of ['split','cross','pack'])c[k]=$(k).checked;
      c.ds.forEach((d,i)=>{d.name=$('div'+i).value.trim();d.names=$('teams'+i).value.split(/\r?\n/).map(n=>n.trim()).filter(Boolean);d.cut=+$('cut'+i).value;
        d.advance=$('advance'+i).value===''?null:+$('advance'+i).value;
        d.perBracket=$('source'+i).value==='each';d.startRound=+$('round'+i).value;
        d.restMinutes=+$('rest'+i).value;d.third=$('third'+i).checked;
        d.manual=$('manual'+i).checked;d.byeList=$('list'+i).value;
      });
    }
    function reset(){c.sets=[];c.breaks={};c.generated=false;selected=undo=null}
    function review(){
      const errors=issues(c),ready=!errors.length;
      $('status').textContent=ready?'Ready · '+summary(c):'Draft';
      body.querySelector('[data-do=preview]').toggleAttribute('disabled',!ready);
      if(!c.generated){$('review').innerHTML='';return}
      try{validate(c)}catch(e){$('review').innerHTML='<aside>'+esc(e.message)+'</aside>';return}
      const rows=c.sets.map((r,i)=>'<div class="row"><div><strong>'+(i+1)+' · '+clock(c,i,true)+'</strong>'+(i?'<label>Break before (min)<input type="number" min="0" max="360" data-gap="'+i+'" value="'+(c.breaks[i]||0)+'"></label>':'')+'</div>'+
        r.map((m,j)=>m?'<button draggable="true" class="'+(selected===i+'-'+j?'picked':errors.some(s=>s.startsWith(m.left+' needs')||s.startsWith(m.right+' needs'))?'bad':'')+'" data-do="swap:'+i+'-'+j+'"><b>'+('AB'[j])+' · '+esc(c.ds.find(d=>d.id===m.division).name)+'</b>'+esc(m.left)+'<br>vs '+esc(m.right)+'</button>':'<span></span>').join('')+'</div>').join('');
      $('review').innerHTML='<section><h2>Estimated finish · '+display(startMinute(c)+finish(c))+'</h2><aside>'+errors.slice(0,5).map(esc).join('\n')+'</aside>'+
        (rows?'<p>Prelims through '+clock(c,c.sets.length,true)+'. Tap two matches or drag to swap. Breaks stay with their time slots.</p><div class="bar">'+(undo?button('undo','Undo swap'):'')+'</div><select aria-label="Team preview" id="team"><option value="">All teams</option>'+c.ds.flatMap(d=>d.names.map(n=>'<option>'+esc(n)+'</option>')).join('')+'</select><div id="teamList"></div>'+rows:'')+'</section>'+bracket(c);
      if($('team'))$('team').onchange=()=>{
        const n=$('team').value;
        $('teamList').innerHTML=c.sets.flatMap((r,i)=>r.map((m,j)=>m&&[m.left,m.right].includes(n)?'<p>'+clock(c,i,true)+' · Deck '+('AB'[j])+' vs '+esc(n===m.left?m.right:m.left)+'</p>':'')).join('');
      };
    }
    body.oninput=e=>{
      if(!c||['team','event'].includes(e.target.id)||e.target.dataset.gap)return;
      dirty=true;read();$('error').textContent='';
      if(!e.target.closest('.po')&&!['title','start','slot','minutes','pause','race','qualifiers'].includes(e.target.id))reset();
      if(e.target.id==='format'&&c.format==='ranch'){
        Object.assign(c,{split:true,cross:true,pack:true,games:4,rest:1});
        c.ds.forEach((d,i)=>d.cut=i?4:5);return edit(c);
      }
      settings();review();
    };
    body.onchange=e=>{
      const i=e.target.dataset.gap;if(!i)return;
      dirty=true;const v=+e.target.value;if(v)c.breaks[i]=v;else delete c.breaks[i];review();
    };
    function swap(key){
      if(selected&&selected!==key){
        const [a,b]=selected.split('-'),[x,y]=key.split('-');
        undo=copy(c.sets);dirty=true;[c.sets[a][b],c.sets[x][y]]=[c.sets[x][y],c.sets[a][b]];selected=null;
      }else selected=selected?null:key;
      review();
    }
    const cell=e=>e.target.closest('[draggable]')?.dataset.do.split(':')[1];
    body.ondragstart=e=>{if(cell(e))e.dataTransfer.setData('text/plain',cell(e))};
    body.ondragover=e=>{if(cell(e))e.preventDefault()};
    body.ondrop=e=>{e.preventDefault();const key=e.dataTransfer.getData('text/plain');if(cell(e)&&/^\d+-[01]$/.test(key)&&body.querySelector('[data-do="swap:'+key+'"]')){selected=key;swap(cell(e))}};
    body.onclick=async e=>{
      const action=e.target.closest('button')?.dataset.do;if(!action||busy)return;
      const [op,i]=action.split(':');$('error').textContent='';
      try{
        check(alive(),'Reopen the builder after signing in.');
        if(op==='new')guided();
        if(op==='advanced')edit(fresh());
        if(op==='back'&&(!dirty||confirm('Discard unsaved changes?')))library();
        if(op==='edit')(list[i].guided?guided:edit)(list[i]);
        if(op==='copy'){dirty=true;(list[i].guided?guided:edit)({...list[i],id:crypto.randomUUID(),title:list[i].title+' copy'})}
        if(op==='remove'&&confirm('Delete '+list[i].title+'? Assigned tournaments keep their copy.'))await save(list.filter(d=>d!==list[i]));
        if(op==='use'){check(!issues(list[i]).length,'Resolve schedule issues first.');close();assign(copy(list[i]))}
        if(op==='print'||op==='preview')print(c||list[i]);
        if(op==='save'){
          read();check(c.title&&c.title.length<=90,'Enter a schedule name up to 90 characters.');
          await save([c,...list.filter(d=>d.id!==c.id)]);
        }
        if(op==='add'||op==='drop'){
          check(op==='drop'||c.ds.length<16,'Use up to 16 divisions.');
          dirty=true;reset();if(op==='add')c.ds.push(blank(c.ds.length));else c.ds.splice(+i,1);
          c.ds.forEach((d,k)=>d.id='d'+k);edit(c);
        }
        if(op==='import'){
          const event=events[+$('event').value];
          if(c.ds.some(d=>d.names.length)&&!confirm('Replace the current rosters with registered teams?'))return;
          busy=true;body.inert=true;
          const data=await request('community-events/'+encodeURIComponent(event.id)+'/registrations',{});
          const divisions=new Map();
          for(const t of data.entries.filter(t=>t.kind==='TEAM')){
            const id=t.divisionId||'open';
            if(!divisions.has(id))divisions.set(id,{...blank(divisions.size),name:event.registrationProfile?.divisions?.find(d=>d.id===id)?.name||t.divisionName||'Division '+(divisions.size+1)});
            divisions.get(id).names.push(t.name);
          }
          check(divisions.size,'No registered teams found.');dirty=true;reset();c.ds=[...divisions.values()];edit(c);
        }
        if(op==='generate'){
          read();const sets=draw(c);dirty=true;reset();c.sets=sets;c.generated=true;review();$('review').scrollIntoView?.({block:'start'});
        }
        if(op==='swap')swap(i);
        if(op==='undo'){c.sets=undo;selected=undo=null;review()}
      }catch(err){fail(err)}finally{busy=false;body.inert=false}
    };
    try{const data=await request('schedule-library',{});if(!alive())return close();version=data.version;list=data.items;library()}catch(e){body.textContent='';fail(e)}
  }
  window.PbnLibrary={playoffDecks,show,draw,issues,materialize,fresh,bracket,print,validate,display,startMinute,finish};
})();
