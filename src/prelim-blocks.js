(() => {
  const key = s => s.trim().toLowerCase();
  const clock = n => [Math.floor(n/60),n%60].map(i=>String(i).padStart(2,'0')).join(':');
  const esc = s => String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
  function build(draw,start,dual,single){
    if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(start)||![dual,single].every(n=>Number.isInteger(n)&&n>0&&n<=180))throw Error('Check first horn and block lengths.');
    let t=+start.slice(0,2)*60 + +start.slice(3);
    const games=new Set(), last=new Map(), warnings=[];
    const blocks=draw.trim().split(/\r?\n/).map((line,i)=>{
      const [division,...cells]=line.split('|').map(x=>x.trim());
      if(!division||!cells.length||cells.length>2)throw Error('Check block '+(i+1)+'. Use one or two matches.');
      const teams=new Set();
      const matches=cells.map(cell=>{
        const [ref,left,right,...rest]=cell.split('/').map(x=>x.trim());
        if(!ref||!left||!right||rest.length)throw Error('Check the match details in block '+(i+1)+'.');
        for(const name of [left,right]){
          const id=key(name);
          if(teams.has(id))throw Error(name+' appears twice in block '+(i+1)+'.');
          if(last.get(id)===i-1)warnings.push(name+' plays consecutive blocks '+i+' and '+(i+1)+'.');
          teams.add(id);last.set(id,i);
        }
        const id=JSON.stringify([key(division),...[key(left),key(right)].sort()]);
        if(games.has(id))throw Error('Repeated matchup in block '+(i+1)+'.');
        games.add(id);
        return {ref,left,right};
      });
      const time=clock(t);
      t+=matches.length===2?dual:single;
      if(t>1440)throw Error('Prelims run past midnight. Adjust the timing.');
      return {division,time,matches};
    });
    return {blocks,warnings,end:clock(t),count:games.size};
  }
  function bind(plan,rows,field,date,divisions){
    const pool=rows.filter(m=>m.phase!=='PLAYOFF'), output=[];
    if(plan.warnings.length)throw Error('Resolve consecutive matches before applying.');
    for(const [i,b] of plan.blocks.entries())for(const m of b.matches){
      const ids=pool.filter(r=>{
        const d=divisions.find(d=>d.id===r.divisionId)?.name||r.divisionName||r.division;
        return d && key(String(d))===key(b.division)&&[m.left,m.right].every(n=>[key(r.left),key(r.right)].includes(key(n)));
      });
      if(ids.length!==1)throw Error('Check the existing draw for '+b.division+' · '+m.left+' vs '+m.right+'. Match the division and both team names.');
      const r=ids[0];pool.splice(pool.indexOf(r),1);
      output.push({...r,date,time:b.time,fieldId:field.id,field:field.name,prelimBlock:i+1,status:i?'Scheduled':'On deck'});
    }
    if(pool.length||!output.length)throw Error('Include every existing prelim match exactly once.');
    return output;
  }
  function fromRoster(plan,divisions,eventId){
    const seen=new Set(), rows=[];
    for(const b of plan.blocks){
      const ds=divisions.filter(d=>key(d.name)===key(b.division));
      if(ds.length!==1)throw Error('Match the division name for '+b.division+'.');
      const d=ds[0];
      function lookup(name){
        const names=d.teamNames?.filter(t=>key(t)===key(name));
        if(names?.length!==1)throw Error('Check the roster for '+name+'.');
        seen.add(JSON.stringify([d.id,names[0]]));
        const entries=d.registeredEntries?.filter(e=>e.name===names[0])||[];
        if(entries.length>1)throw Error('Give each squad a unique name.');
        return [names[0],entries[0]?.id??null];
      }
      for(const m of b.matches){
        const [left,leftEntryId]=lookup(m.left),[right,rightEntryId]=lookup(m.right);
        rows.push({id:eventId+'-prelim-'+(rows.length+1),eventId,divisionId:d.id,left,right,leftEntryId,rightEntryId});
      }
    }
    if(rows.length>500||seen.size!==divisions.reduce((n,d)=>n+(d.teamNames?.length||0),0))throw Error('Include every rostered team and use at most 500 matches.');
    return rows;
  }
  function partner(active,row){
    return active.prelimBlock==null ? row.prelimBlock==null :
      row.prelimBlock===active.prelimBlock && active.date===row.date && active.fieldId===row.fieldId && (active.mixedDeck && row.mixedDeck ? active.deck!==row.deck : active.divisionId===row.divisionId);
  }
  function show(host,draw,apply,timing){
    const root=host.attachShadow({mode:'open'});
    root.innerHTML=`<style>
    *{box-sizing:border-box}main{--lime:#c1fa58;background:#0c121a;color:#f3f7fb;font:15px/1.4 Arial,sans-serif;padding:clamp(14px,3vw,35px);margin:auto;max-width:1020px}
    h1{margin:9px 0;font-size:clamp(28px,5vw,48px);letter-spacing:-.045em}small,b{font:bold 12px monospace;letter-spacing:1px;color:var(--lime)}
    p,label{color:#bac6d5}section,nav{display:flex;align-items:center;gap:10px;flex-wrap:wrap}label{flex:1;min-width:105px;font-size:13px}
    input,textarea,button{font:inherit;background:#1d2939;color:white;border:1px solid #384556;border-radius:6px;padding:10px}input,textarea{display:block;width:100%;margin-top:5px;font-size:16px}
    textarea{font:14px/1.6 monospace}button,summary{cursor:pointer;font-weight:bold}button:hover,button.primary{background:var(--lime);color:#101620}
    article{display:grid;grid-template-columns:62px 46px 1fr;gap:9px;align-items:center;padding:13px 8px;border-top:1px solid #344153;break-inside:avoid}
    article:nth-child(odd){background:#121d29}article span{display:block;color:#97abc1;font:12px monospace}article strong{font-size:17px}article b{font-size:17px}article.d5 b{color:#72d0ff}
    .matches{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,265px),1fr));gap:9px}details,nav{margin:18px 0}
    output{display:block;padding:14px 0;color:var(--lime);font-weight:bold}#warn{color:#ffc875;margin:6px 0}
    @media print{main,article,article *{color:black!important;background:white!important}nav,details,button,section{display:none}article{padding:6px}h1{font-size:24px}main{padding:0}p,output,small{color:black}}
    </style><main><small>PBN &nbsp; / &nbsp; FIELD MANAGER &nbsp; · &nbsp; DRAFT</small><h1>Prelim rotation</h1>
    <p>One field &nbsp;·&nbsp; Alternate points within each split block. Times are estimates and include changeover.</p>
    <section><label>First horn<input id="start" type="time" value="09:00"></label><label>Split block · min<input id="dual" type="number" min="1" max="180" value="20"></label><label>Single · min<input id="single" type="number" min="1" max="180" value="15"></label></section>
    <details><summary>Edit matchups &amp; block order</summary><p>One block per line. Separate matches with | and enter each as bracket letter / team / opponent. Use distinct squad names. The event keeps its existing pit sides.</p><textarea aria-label="Draw" rows="10"></textarea></details>
    <nav><button id="export">Save draw</button><button id="load">Load draw</button><input type="file" accept=".json" hidden style="display:none"><button id="csv">CSV</button>${apply?'<button class="primary" id="apply">Apply to draft</button><button id="close">Close</button>':'<button id="print">Print</button>'}</nav>
    <div id="warn" role="alert"></div><output></output><div id="rows"></div></main>`;
    const $=s=>root.querySelector(s), area=$('textarea');
    area.value=draw;
    if(timing){
      $('#start').value=timing.start||'09:00';
      $('#dual').value=timing.matchMinutes||20;
      $('#single').value=timing.singleMinutes||15;
    }
    const values=()=>[area.value,$('#start').value,+$('#dual').value,+$('#single').value];
    function render(){
      $('#warn').textContent=$('output').textContent=$('#rows').textContent='';
      try{
        const p=build(...values());
        $('#warn').textContent=p.warnings.join(' ');
        $('output').textContent=p.count+' matches   /   '+p.blocks.length+' blocks   /   Estimated finish '+p.end;
        $('#rows').innerHTML=p.blocks.map((b,i)=>`<article class="${key(b.division)==='d5'?'d5':''}"><strong><span>№ ${i+1}</span>${b.time}</strong><b>${esc(b.division)}<span>${b.matches.length===2?'SPLIT':'SINGLE'}</span></b><div class="matches">${b.matches.map((m,j)=>`<div><span>DECK ${j+1} &nbsp; · &nbsp; ${esc(m.ref)}</span>${esc(m.left)} vs ${esc(m.right)}</div>`).join('')}</div></article>`).join('');
        return p;
      }catch(e){$('#warn').textContent=e.message}
    }
    root.addEventListener('input',render);
    const file=$('[type=file]');
    $('#load').onclick=()=>file.click();
    file.onchange=async()=>{
      try{
        const data=JSON.parse(await file.files[0].text());
        if(!Array.isArray(data)||data.length!==4||typeof data[0]!=='string'||typeof data[1]!=='string')throw Error();
        build(...data);
        [area.value,$('#start').value,$('#dual').value,$('#single').value]=data;render();
      }catch{$('#warn').textContent='Choose a valid saved draw JSON file.'}
      file.value='';
    };
    function save(name,body,type){
      const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([body],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000);
    }
    $('#export').onclick=()=>render()&&save('prelims.json',JSON.stringify(values()),'application/json');
    $('#csv').onclick=()=>{
      const p=render();if(!p)return;
      const quote=v=>'"'+String(v).replace(/^[=+@-]/,"'$&").replace(/"/g,'""')+'"';
      save('prelims.csv',['Block,Estimated start,Division,Deck,Bracket,Team,Opponent',...p.blocks.flatMap((b,i)=>b.matches.map((m,j)=>[i+1,b.time,b.division,j+1,m.ref,m.left,m.right].map(quote).join(',')))].join('\r\n'),'text/csv');
    };
    if(apply){
      $('#close').onclick=()=>host.close();
      $('#apply').onclick=()=>{const p=render();if(p)try{apply(p,values());host.close()}catch(e){$('#warn').textContent=e.message}};
    }else $('#print').onclick=()=>window.print();
    if(!draw)$('details').open=true;
    render();
  }
  window.PbnBlocks={show,build,bind,partner,fromRoster};
})();
