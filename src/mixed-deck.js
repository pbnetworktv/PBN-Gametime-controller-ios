// One field, two divisions. A set is the unit of rest even when it has two matches.
(() => {
  const esc = v => String(v).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
  const key = n => n.trim().toLowerCase();
  function check(ok,message){ if(!ok) throw Error(message); }
  function minutes(c){return Number(c.start.slice(0,2))*60+Number(c.start.slice(3));}
  function clock(c,i,short=false){
    const gaps=Object.entries(c.breaks||{}).reduce((s,[k,v])=>s+(+k<=i?Number(v):0),0);
    const n=minutes(c)+i*c.slot+gaps,h=Math.floor(n/60),m=String(n%60).padStart(2,'0');
    return short?(h%12||12)+':'+m+(h>=12?' PM':' AM'):String(h).padStart(2,'0')+':'+m;
  }
  function validate(c){
    check(/^([01]\d|2[0-3]):[0-5]\d$/.test(c.start),'Choose a valid first horn.');
    for(const [k,min,max] of [['slot',1,180],['games',1,20],['rest',0,8],['minutes',1,180],['race',0,7],['pause',10,1800]])
      check(Number.isInteger(c[k])&&c[k]>=min&&c[k]<=max,'Check the timing and match limits.');
    check(c.slot>=c.minutes,'Allow at least one full game clock per set.');
    const seen=new Set();
    check(c.ds.length===2&&c.ds[0].id!==c.ds[1].id,'Choose two different divisions.');
    for(const d of c.ds){
      const n=d.names.length;
      check(n>=2&&Number.isInteger(d.cut)&&d.cut>=0&&d.cut<=n,'Check the roster and bracket split for '+d.name+'.');
      for(const name of d.names){
        check(key(name)&&!seen.has(key(name)),'Give every team a distinct name. Check '+name+'.');
        seen.add(key(name));
      }
      for(const size of (c.cross?[n]:[d.cut,n-d.cut].filter(Boolean))){
        check(size>1&&(c.repeat||size>c.games),d.name+' needs more opponents. Allow crossovers or reduce the guarantee.');
        check(size*c.games%2===0,d.name+' has an odd number of team appearances. Allow crossovers or choose an even guarantee.');
      }
    }
    check(seen.size<=256,'Use up to 256 teams.');
  }
  // Search each division independently with shared set numbers. Prune branches
  // where a team can no longer fit its remaining appearances into the free sets.
  function pair(c,d,slots,deadline){
    const n=d.names.length,remaining=Array(n).fill(c.games),last=Array(n).fill(-100),
      used=Array.from({length:n},()=>new Set()),result=[];
    const cap=slots.map((_,i)=>slots.slice(i).filter((s,j,a)=>!j||s!==a[j-1]));
    const edges=[];
    for(let a=0;a<n;a++)for(let b=a+1;b<n;b++)
      if(c.cross||(a<d.cut)===(b<d.cut))edges.push([a,b]);
    let visits=0;
    function search(i){
      if(i===slots.length)return true;
      if(++visits>35000||((visits&31)===0&&Date.now()>deadline))return false;
      const s=slots[i],weight=[],must=[];
      for(let t=0;t<n;t++){
        if(!remaining[t])continue;
        let count=0,prev=last[t];
        for(const k of cap[i])if(k-prev>c.rest){prev=k;count++}
        if(count<remaining[t])return false;
        if(last[t]+c.rest>=s)continue;
        if(s+1+(remaining[t]-1)*(c.rest+1)>slots.at(-1)&&slots[i+1]!==s)must.push(t);
        weight[t]=remaining[t]*12+Math.min(9,s-last[t]);
      }
      if(must.length>2)return false;
      const candidates=[];
      for(const [a,b] of edges){
        if(!weight[a]||!weight[b]||(!c.repeat&&used[a].has(b))||must.some(t=>t!==a&&t!==b))continue;
        const group=(a<d.cut)===(b<d.cut)?Number(a>=d.cut):-1;
        const score=weight[a]+weight[b]+(group===s%2?10:group>=0?6:0)-(used[a].has(b)?35:0);
        candidates.push({a,b,score});
      }
      candidates.sort((x,y)=>y.score-x.score);
      for(const {a,b} of candidates){
        const before=[last[a],last[b]],fresh=!used[a].has(b);
        last[a]=last[b]=s;remaining[a]--;remaining[b]--;used[a].add(b);
        result.push({division:d.id,left:d.names[a],right:d.names[b]});
        if(search(i+1))return true;
        result.pop();if(fresh)used[a].delete(b);
        [last[a],last[b]]=before;remaining[a]++;remaining[b]++;
        if(visits>35000||Date.now()>deadline)return false;
      }
      return false;
    }
    return search(0)?result:null;
  }
  function generate(c){
    validate(c);
    const totals=c.ds.map(d=>d.names.length*c.games/2),common=Math.min(...totals);
    check(minutes(c)+Math.ceil((totals[0]+totals[1])/2)*c.slot<=1440,'Prelims run past midnight. Shorten the sets or start earlier.');
    const sets=[],deadline=Date.now()+1500;
    for(const [j,d] of c.ds.entries()){
      let extra=c.pack?Math.floor((totals[j]-common)/2):0;
      let games,slots;
      while(extra>=0){
        slots=Array.from({length:totals[j]},(_,i)=>i<totals[j]-2*extra?i:totals[j]-2*extra+Math.floor((i-totals[j]+2*extra)/2));
        games=pair(c,d,slots,deadline);
        if(games||Date.now()>deadline)break;
        extra--;
      }
      check(games,'Could not fit '+d.name+' with these rest and opponent rules. Try fewer rest sets or another bracket split.');
      games.forEach((m,i)=>{
        const row=sets[slots[i]]??=[null,null];
        row[slots[i]<common?j:row[0]?1:0]=m;
      });
    }
    const errors=inspect(c,sets);
    check(!errors.length,errors[0]);return sets;
  }
  function inspect(c,sets){
    const errors=[],seen=new Set(),last=new Map(),counts=new Map();
    if(minutes(c)+sets.length*c.slot>1440)errors.push('Prelims run past midnight.');
    const totals=c.ds.map(d=>d.names.length*c.games/2);
    sets.forEach((row,i)=>{
      if(!row[0]||row.length!==2)errors.push('Check set '+(i+1)+'.');
      row.forEach((m,j)=>{
        if(!m)return;
        const d=c.ds.find(d=>d.id===m.division);
        if(!d||![m.left,m.right].every(t=>d.names.includes(t))){errors.push('Check teams in set '+(i+1)+'.');return}
        if(i<Math.min(...totals)&&d.id!==c.ds[j].id)errors.push('Set '+(i+1)+' needs '+c.ds[j].name+' on deck '+('AB'[j])+'.');
        if(!c.cross&&(d.names.indexOf(m.left)<d.cut)!==(d.names.indexOf(m.right)<d.cut))errors.push('Crossover in set '+(i+1)+'.');
        const id=JSON.stringify([m.left,m.right].sort());
        if(!c.repeat&&seen.has(id))errors.push('Repeated opponent in set '+(i+1)+'.');
        seen.add(id);
        for(const t of [m.left,m.right]){
          if(last.has(t)&&i-last.get(t)<=c.rest)errors.push(t+' needs rest between sets '+(last.get(t)+1)+' and '+(i+1)+'.');
          last.set(t,i);counts.set(t,(counts.get(t)||0)+1);
        }
      });
    });
    for(const d of c.ds)for(const t of d.names)if(counts.get(t)!==c.games)errors.push(t+' needs '+c.games+' matches.');
    return errors;
  }
  function rows(c,sets,eventId,date,field,divisions){
    validate(c);const errors=inspect(c,sets);check(!errors.length,errors[0]);
    return sets.flatMap((row,i)=>row.flatMap((m,j)=>{
      if(!m)return [];
      const d=divisions.find(d=>d.id===m.division);
      const team=name=>{
        const k=d.teamNames.indexOf(name);
        check(k>=0,'Roster changed. Reopen the builder.');
        const entries=d.registeredEntries?.filter(e=>e.name===name)||[];
        check(entries.length<2,'Check duplicate registrations for '+name+'.');
        return entries[0]?.id||d.id+'-team-'+(k+1);
      };
      const leftTeamId=team(m.left),rightTeamId=team(m.right);
      return [{eventId,id:eventId+'-split-'+(i+1)+'-'+j,divisionId:d.id,divisionName:d.name,field:field.name,fieldId:field.id,date,time:clock(c,i),
        prelimBlock:i+1,deck:'AB'[j],mixedDeck:true,round:i+1,phase:'PRELIM',bracketId:d.id+'-prelim-1',left:m.left,right:m.right,
        leftTeamId,rightTeamId,leftEntryId:leftTeamId,rightEntryId:rightTeamId,status:i?'Scheduled':'On deck'}];
    }));
  }
  window.PbnMixed={generate,inspect,rows,validate,clock,esc};
})();

(() => {
  const api=window.PbnMixed,{esc,clock,inspect}=api;
  // Precomputed seeded rotation from the approved 9 + 7 draw. The seed lists
  // are editable. No event data or team names are bundled with the controller.
  function seeded(c){
    api.validate(c);
    if(c.ds[0].names.length!==9||c.ds[1].names.length!==7||(!c.ds.every(d=>d.mode==='pool')&&(c.ds[0].cut!==5||c.ds[1].cut!==4))||c.games!==4||!c.cross||!c.pack)
      throw Error('The Ranch rotation needs 5 + 4 teams on A, 4 + 3 on B, four matches, crossovers and consolidation.');
    const a=['12','67','34','89','16','35','27','68','45','79','13','58','24','69','14','59'];
    const b=['12','56','34','75','26','13','47','25','36','17','45','23','67','14','23','78'];
    function game(d,p){return {division:d.id,left:d.names[p[0]-1],right:d.names[p[1]-1]}}
    const sets=a.map((p,i)=>[game(c.ds[0],p),game(c.ds[Number(i<14)],b[i])]);
    const errors=inspect(c,sets);if(errors.length)throw Error(errors[0]);
    return sets;
  }
  function label(c,m){return esc(c.ds.find(d=>d.id===m.division).name)}
  function printHTML(c,sets,title){
    const logo=esc(new URL('./gametime-logo.png',document.baseURI).href);
    function tag(d,n){
      let i=d.names.indexOf(n);
      const suffix=d.mode==='brackets'?' · B'+(1+d.sizes.findIndex(size=>(i-=size)<0)):'';
      return '<b class="division '+(d.name==='D4'?'red':'')+'">'+esc(d.name)+suffix+'</b> ';
    }
    const pad=n=>String(n).padStart(2,'0');
    const sheets=Math.ceil(sets.length/8)+Math.ceil(c.games/4)*c.ds.reduce((n,d)=>n+Math.ceil(d.names.length/9),0);
    let page=0;
    function pages(rows,count,heading,cols,division){
      let html='';
      const decks=new Set();
      if(division)for(const row of sets)row.forEach((m,j)=>{if(m?.division===division.id)decks.add('AB'[j])});
      const format=c.guided?(division?[division]:c.ds).map(d=>esc(d.name)+((d.mode?d.mode==='pool':c.cross)?' pool':' brackets')).join(' / ')+' · '+c.games+' different opponents per team':'';
      const pause=c.pause%60?c.pause+' sec':c.pause/60+' min';
      for(let i=0;i<rows.length;i+=count){
        const chunk=rows.slice(i,i+count);
        const range=division?(decks.size>1?'Decks A &amp; B':decks.size?'Deck '+[...decks][0]:''):'Sets '+pad(i+1)+'–'+pad(i+chunk.length);
        const height=division?Math.min(60,Math.floor(424/chunk.length)):53;
        const note=division?'Check your deck before each match.':c.slot+' min per set · '+c.minutes+' min games · '+pause+' between points'+(c.race?' · Race to '+c.race:'');
        html+='<section class="'+(division?'checkin':'field')+'" style="--row:'+height+'pt">'+
          '<header><img alt="PBN GameTime" src="'+logo+'"><div>'+esc(title)+' &nbsp; / &nbsp; PRELIMS<h1>'+heading+'</h1></div>'+
          '<aside>PRELIMS &nbsp; / &nbsp; '+pad(++page)+' OF '+pad(sheets)+'<strong>'+range+'</strong></aside></header>'+
          '<table><thead><tr>'+cols.map(s=>'<th>'+s+'</th>').join('')+'</tr></thead><tbody>'+chunk.join('')+'</tbody></table>'+
          '<footer><div>'+format+'<span>'+note+'</span></div><div>Prelims end '+clock(c,sets.length,true)+'<span>All times are local estimates.</span></div></footer></section>';
      }
      return html;
    }
    const list=sets.map((r,i)=>{
      const same=r[0]&&r[1]&&r[0].division===r[1].division;
      const cell=m=>{
        if(!m)return '<td>—</td>';
        const d=c.ds.find(v=>v.id===m.division);
        return '<td>'+tag(d,m.left)+esc(m.left)+'<br><em>vs </em>'+tag(d,m.right)+esc(m.right)+'</td>';
      };
      return '<tr class="'+(same&&c.flow==='pair'?'shared':'')+'"><td>'+pad(i+1)+(c.breaks?.[i]?'<br>+'+Number(c.breaks[i])+' min':'')+'</td><td>'+clock(c,i,true)+'</td>'+r.map(cell).join('')+'</tr>';
    });
    let output=pages(list,8,'Field schedule',['Set','Start','Deck A','Deck B']);
    for(const d of c.ds){
      const sorted=d.names.slice().sort((a,b)=>a.localeCompare(b));
      for(let k=0;k<c.games;k+=4){
        const cols=Array.from({length:Math.min(4,c.games-k)},(_,i)=>'Match '+(i+k+1));
        const rows=sorted.map(n=>{
          const games=[];
          sets.forEach((row,i)=>row.forEach((m,j)=>{
            if(m&&[m.left,m.right].includes(n)){
              const opponent=n===m.left?m.right:m.left;
              games.push('<td><div class="when"><strong>'+clock(c,i,true)+'</strong><b class="deck'+j+'">Deck '+('AB'[j])+
                '</b></div><span class="opponent'+(opponent.length>16?' long':'')+'">vs '+esc(opponent)+'</span></td>');
            }
          }));
          return '<tr><td><div class="team">'+tag(d,n)+'<strong>'+esc(n)+'</strong></div></td>'+cols.map((_,j)=>games[k+j]||'<td>—</td>').join('')+'</tr>';
        });
        output+=pages(rows,9,esc(d.name)+' team check-in',['Team',...cols],d);
      }
    }
    return `<!doctype html><meta charset="utf-8"><title>Prelims · ${esc(title)}</title><meta name="viewport" content="width=1056"><style>
      @page{size:letter landscape;margin:0}
      *{box-sizing:border-box;print-color-adjust:exact;-webkit-print-color-adjust:exact}
      body{margin:0;color:#0b1929;font:12pt Lato,Arial,sans-serif}
      body>section,.playoffs{background:white;padding-bottom:5pt;overflow-wrap:anywhere}
      body>section:not(:last-child){break-after:page}
      header{display:flex;align-items:center;background:#0b1929;color:#c1f664;height:84pt;padding:0 26pt 0 23pt;gap:9pt;font-size:11pt;font-weight:700;text-transform:uppercase}
      header img{width:126pt;height:76pt;object-fit:cover;flex:none}
      header div{border-left:1pt solid #42546a;padding-left:19pt;line-height:1.15;min-width:0}
      h1{margin:6pt 0 0;color:white;font-size:28pt;text-transform:none;line-height:1.05}
      aside{margin-left:auto;min-width:140pt;color:white}
      aside strong{display:block;color:#c1f664;margin-top:11pt;font-size:15pt;text-transform:none}
      table{margin:16pt 26pt 9pt;width:calc(100% - 52pt);table-layout:fixed;border-spacing:0}
      th,td{padding:2pt 8pt;text-align:left}
      th{height:25pt;background:#253952;color:white;text-transform:uppercase;font-size:11pt}
      tr{break-inside:avoid}
      tbody tr{height:var(--row)}
      tbody tr:nth-child(odd){background:#eaf0f5}
      tbody tr.shared{background:#f2f8ec}
      tbody tr.shared:nth-child(odd){background:#e6f3da}
      td{position:relative}
      .field td:nth-child(n+3)::before,.checkin td:not(:first-child)::before{content:'';position:absolute;left:0;top:5pt;bottom:5pt;border-left:.7pt solid #bdcbd7}
      .field th:first-child{width:41pt}.field th:nth-child(2){width:90pt}
      .field td{font-size:15pt;font-weight:bold;line-height:22pt}
      .field td:first-child,em{font-weight:bold;font-style:normal;color:#42546a;font-size:14pt}
      em{display:inline-block;min-width:22pt}
      .division{display:inline-block;text-align:center;min-width:24pt;background:#005c91;color:white;padding:0 4pt;font-size:11pt;line-height:16pt;vertical-align:1pt;margin-right:3pt}
      .red{background:#ad2942}
      .checkin th:first-child{width:156pt}
      .team,.when{display:flex;align-items:center;gap:4pt}
      .team{font-size:14pt;line-height:16pt}.team b{flex:none}
      .when{justify-content:space-between;font-size:13pt;line-height:16pt}
      .when b{font-size:11pt;white-space:nowrap;padding-right:6pt}
      .deck0{color:#ad2942}.deck1{color:#005c91}
      .opponent{display:block;margin-top:2pt;line-height:14pt}.long{font-size:11pt;line-height:12pt}
      footer{border-top:1pt solid #b6c5d0;padding-top:5pt;margin:0 26pt;display:flex;justify-content:space-between;gap:12pt;font-weight:bold;font-size:11pt;line-height:14pt;break-inside:avoid}
      footer div:last-child{text-align:right;flex:none}
      footer span{display:block;color:#42546a;font-weight:normal}
      .rounds{margin:16pt 26pt;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16pt}
      .rounds h2{background:#253952;color:white;padding:10pt;font-size:14pt;margin:0}
      .rounds p{background:#eaf0f5;padding:10pt;margin:4pt 0;break-inside:avoid;font-size:14pt}
      .rounds h3{break-after:avoid}.rounds b{display:block;margin-bottom:4pt;color:#005c91}
      @media screen{body{background:#dae3ea}body>section,.playoffs{width:792pt;min-height:612pt;margin:16pt auto}}
      </style>`+output;
  }
  function project(schedule,c,finished,at){
    if(!c||!finished?.mixedDeck)return;
    const next=finished.prelimBlock;
    const start=clock(c,next);
    const planned=Number(start.slice(0,2))*60+Number(start.slice(3));
    const delay=Math.max(0,at-planned);
    for(const row of schedule){
      if(!row.mixedDeck||row.prelimBlock<=next)continue;
      const projected=Number(row.time.slice(0,2))*60+Number(row.time.slice(3))+delay;
      row.projectedTime=delay?String(Math.floor(projected/60)%24).padStart(2,'0')+':'+String(projected%60).padStart(2,'0'):null;
    }
  }
  function show(host,initial,prior,title,save,locked){
    const root=host.attachShadow({mode:'open'}), $=s=>root.querySelector(s);
    const number=(id,label,min,max)=>'<label>'+label+'<input id="'+id+'" type="number" min="'+min+'" max="'+max+'" value="'+esc(initial[id])+'"></label>';
    const toggle=(id,label)=>'<label><input type="checkbox" id="'+id+'" '+(initial[id]?'checked':'')+'> '+label+'</label>';
    const seeds=initial.ds.map((d,i)=>'<label>'+esc(d.name)+' · '+d.names.length+' teams<textarea rows="5" id="names'+i+'">'+esc(d.names.join('\n'))+'</textarea>Bracket 1 team count<input id="cut'+i+'" type="number" min="0" max="'+d.names.length+'" value="'+esc(d.cut)+'"></label>').join('');
    root.innerHTML=`<style>
    *{box-sizing:border-box}main{background:#0d1621;min-height:100%;color:#f2f6fd;font:15px/1.4 system-ui;text-align:left;padding:clamp(13px,3vw,30px);--accent:#c3fa60}
    header,nav,.checks{display:flex;flex-wrap:wrap;align-items:center;gap:10px}header{justify-content:space-between}h2{font-size:25px;margin:0}small{font:bold 11px monospace;letter-spacing:1.3px;color:var(--accent)}
    label,p{color:#c2d0e0;font-size:13px}input,select,textarea,button{background:#1a293b;border:1px solid #455872;padding:10px;border-radius:7px;color:white;font:inherit;max-width:100%}input:not([type=checkbox]),textarea,select{width:100%;margin-top:4px;display:block;font-size:16px}input[type=checkbox]{accent-color:var(--accent)}
    button,summary{cursor:pointer;font-weight:650}button:disabled{opacity:.45;cursor:default}button.primary,button.chosen{background:var(--accent);color:#102011}
    fieldset{padding:0;border:none;margin:16px 0;min-width:0}section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(144px,100%),1fr));gap:12px}details,.checks,nav{margin:14px 0}details section{grid-template-columns:1fr 1fr}output{display:block;color:var(--accent);font-weight:bold}aside{color:#ffcb84;white-space:pre-line;margin:10px 0}
    article{display:grid;grid-template-columns:94px 1fr 1fr;gap:10px;padding:10px 0;border-top:1px solid #314252;align-items:stretch}article button{text-align:left;font-size:14px;overflow-wrap:anywhere}article strong{align-self:center}article span{display:block;color:#9fdaff;font:700 12px monospace;margin-bottom:4px}article .chosen span{color:#173126}article .bad{border:2px solid #ffb054}
    @media(max-width:550px){article{grid-template-columns:1fr;gap:5px}article strong span{display:inline;margin-right:10px}article button{width:100%}details section{grid-template-columns:1fr}}
    </style><main><header><div><small>FIELD MANAGER / ONE FIELD</small><h2>Mixed division split deck</h2></div><button id="close">Close</button></header>
    <p></p><fieldset><section>
    <label>Deck A first<select id="first">${initial.ds.map((d,i)=>'<option value="'+i+'">'+esc(d.name)+'</option>').join('')}</select></label>
    <label>First horn<input id="start" type="time" value="${esc(initial.start)}"></label>
    ${number('slot','Set length · min',1,180)}${number('games','Games per team',1,20)}${number('rest','Full sets off',0,8)}
    ${number('minutes','Xball clock · min',1,180)}${number('pause','Point break · sec',10,1800)}${number('race','Race to · 0 for timed only',0,7)}
    </section><div class="checks">${toggle('cross','Allow bracket crossovers')}${toggle('repeat','Allow repeat opponents')}${toggle('pack','Fill both decks after one division finishes')}${toggle('staff','Staff-only timeouts and concessions')}</div>
    <details><summary>Bracket seeds and draw order</summary><p>One team per line in seed order. Bracket 1 takes the first names, bracket 2 takes the rest. Reorder existing teams here. Edit team names on the event roster.</p><section>${seeds}</section></details>
    <nav><button class="primary" id="generate">Generate schedule</button><button id="ranch">The Ranch rotation</button></nav>
    <p>The Ranch uses the printed 9 + 7 seed order, 7:30 AM, 30-minute sets, four games, a five-minute clock, two-minute breaks and race to four. Confirm the race limit before applying.</p></fieldset>
    <output></output><aside role="alert"></aside><nav><button id="undo">Undo swap</button><button id="print">Print schedule + check-in</button><button class="primary" id="save">Apply to draft</button></nav><div id="list"></div></main>`;
    let sets=prior,c=initial,picked=null,undo=[],dirty=false;
    const hint=$('main>p'), warn=$('aside');
    function read(){
      const cfg={...initial,start:$('#start').value};
      for(const k of ['slot','games','rest','minutes','pause','race'])cfg[k]=+$('#'+k).value;
      for(const k of ['cross','pack','repeat','staff'])cfg[k]=$('#'+k).checked;
      cfg.ds=initial.ds.map((d,i)=>{
        const names=$('#names'+i).value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
        if(names.length!==d.names.length||new Set(names).size!==names.length||names.some(x=>!d.names.includes(x)))throw Error('Keep every rostered team exactly once in '+d.name+'.');
        return {...d,names,cut:+$('#cut'+i).value};
      });
      if($('#first').value==='1')cfg.ds.reverse();
      return cfg;
    }
    function render(){
      const errors=sets.length?inspect(c,sets):[];
      const blocked=dirty||!sets.length||errors.length>0;
      $('#save').disabled=locked||blocked;$('#print').disabled=blocked;$('#undo').disabled=locked||dirty||!undo.length;
      $('fieldset').disabled=locked;
      hint.textContent=locked?'Read-only schedule. Print the current draw.':'Deck B starts with the other division. Select two matches to exchange their positions. Conflicts must be resolved before applying.';
      warn.textContent=dirty?'Settings changed. Generate again to refresh the review.':errors.join('\n');
      $('output').textContent=sets.length?sets.flat().filter(Boolean).length+' matches · '+sets.length+' sets · Finish '+clock(c,sets.length,true)+(errors.length?'':' · '+c.games+' per team'):'';
      $('#list').innerHTML=sets.map((row,i)=>'<article><strong><span>SET '+(i+1)+'</span>'+clock(c,i,true)+'</strong>'+row.map((m,j)=>m?'<button data-pos="'+(2*i+j)+'" class="'+(picked===2*i+j?'chosen':'')+'" '+(locked||dirty?'disabled':'')+'><span>DECK '+('AB'[j])+' · '+label(c,m)+'</span>'+esc(m.left)+' vs '+esc(m.right)+'</button>':'<div>Open</div>').join('')+'</article>').join('');
    }
    $('fieldset').oninput=()=>{dirty=true;picked=null;render()};
    function run(template){
      try{
        if(template){
          for(const [k,v] of Object.entries({start:'07:30',slot:30,games:4,minutes:5,pause:120,race:4,rest:1}))$('#'+k).value=v;
          for(const k of ['cross','pack','staff'])$('#'+k).checked=true;
          $('#repeat').checked=false;
        }
        const cfg=read(),next=template?seeded(cfg):api.generate(cfg);
        c=cfg;sets=next;dirty=false;picked=null;undo=[];render();
      }catch(error){dirty=true;render();warn.textContent=error.message}
    }
    $('#generate').onclick=()=>run(false);$('#ranch').onclick=()=>run(true);
    $('#close').onclick=()=>host.close();
    $('#list').onclick=e=>{
      const b=e.target.closest('button[data-pos]');if(!b||locked||dirty)return;
      const pos=+b.dataset.pos;
      if(picked===null)picked=pos;
      else{
        if(picked!==pos){
          undo.push(sets);const flat=sets.flat();[flat[pos],flat[picked]]=[flat[picked],flat[pos]];
          sets=sets.map((_,i)=>flat.slice(i*2,i*2+2));
        }
        picked=null;
      }
      render();
      if(warn.textContent)warn.scrollIntoView?.({block:'nearest'});
    };
    $('#undo').onclick=()=>{sets=undo.pop()||sets;picked=null;render()};
    $('#print').onclick=()=>{
      const tab=window.open('','_blank');
      if(!tab){warn.textContent='Allow the print window for this site.';return}
      tab.document.open();tab.document.write(printHTML(c,sets,title));tab.document.close();
      Promise.all([...tab.document.images].map(img=>img.decode().catch(()=>{}))).then(()=>tab.print());
    };
    $('#save').onclick=()=>{try{if(!locked&&save(c,sets)!==false)host.close()}catch(e){warn.textContent=e.message}};
    render();
  }
  Object.assign(api,{show,seeded,printHTML,project});
})();
