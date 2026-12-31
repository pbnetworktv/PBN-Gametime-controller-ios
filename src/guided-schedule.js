window.PbnGuided=function({host,template,save,leave,change,scroll,events,load,alive}){
const root=host.attachShadow({mode:'open'});
root.innerHTML=`<style>
*{box-sizing:border-box}:host{display:block;overflow-wrap:anywhere;margin:0;background:#f0f4f6;color:#10263a;font:16px/1.45 system-ui,sans-serif}header{background:#0c1d30;color:white}
header div,main{max-width:800px;margin:auto;padding:16px 22px}header div,.bar,nav,footer,.entry{display:flex;gap:10px;align-items:center;justify-content:space-between}header img{width:110px;height:42px;object-fit:contain}header small{color:#c0f668;letter-spacing:1.3px}nav{gap:5px;margin:9px 0 26px}nav span{flex:1;border-top:4px solid #d2dde5;padding-top:7px;color:#617389;font-size:13px}nav .current{color:#124934;font-weight:800;border-color:#67ae39}nav .done{border-color:#aacb86}
main{padding-bottom:12px}h1{font-size:clamp(25px,5vw,34px);line-height:1.15;letter-spacing:-1px;margin:8px 0}h2{font-size:18px;margin:6px 0}h3{font-size:15px}p{margin:5px 0 14px;color:#53667a}section,details,.box{background:white;border:1px solid #d9e3ea;border-radius:15px;padding:18px;margin:14px 0}label,summary{font-size:14px;font-weight:700}summary{cursor:pointer}button,input,textarea,select{border-radius:9px;border:1px solid #c9d6e0;background:white;padding:11px 12px;color:#112940;font:16px system-ui;min-width:0}button{font-size:14px;cursor:pointer;font-weight:700}button:hover{border-color:#548532}button:focus-visible,input:focus,select:focus,textarea:focus{outline:3px solid #43965b;outline-offset:1px}
input,textarea,select{width:100%;margin:5px 0}textarea{resize:vertical}.entry span{color:#6c8193;font-variant-numeric:tabular-nums;font-size:13px}.entry button{padding:8px;color:#657687;border:0;font-size:20px}.bar,footer{flex-wrap:wrap}.actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}footer{position:sticky;bottom:0;background:#f0f4f6;padding:12px 0 max(12px,env(safe-area-inset-bottom));border-top:1px solid #d4e0e7;z-index:2}.primary{background:#bbf659;border-color:#a5da53;padding:13px 21px}.link{border:0;color:#1a5b44;background:transparent;padding:8px 3px}.pill{border-radius:20px;background:#e6f6d7;color:#225536;padding:5px 11px;font-size:13px;font-weight:750}.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.grid section{margin:6px 0}ol{padding-left:27px}li{padding:6px 0;border-bottom:1px solid #eef2f4;overflow-wrap:anywhere}li::marker{color:#798d9d;font-size:13px}
#error:not(:empty){color:#922c0a;background:#ffebe1;padding:14px;border-radius:9px;margin-bottom:12px}.choice{display:block;width:100%;text-align:left;padding:15px;margin:10px 0;font-size:16px}.choice small{display:block;font-weight:400;color:#516577;margin-top:6px}.chosen{border:2px solid #40844c;background:#f4ffeb}.set{display:grid;grid-template-columns:90px 1fr 1fr;gap:10px;padding:13px 0;border-bottom:1px solid #d8e1e9;font-size:14px;overflow-wrap:anywhere}.set b{display:block;font-size:12px;color:#327257;margin-bottom:5px}.set em{font-style:normal;font-size:12px;color:#637687}.set strong{font-variant-numeric:tabular-nums}.set div{min-width:0}.note{font-size:13px;color:#52677b;margin:12px 0}.rule{display:flex;align-items:center;gap:8px;margin:10px 0}.rule input{width:auto}.tab{background:#132c42;color:white}small{font-size:13px}.entry input{flex:1}.divider{border-top:1px solid #e0e7ed;margin:12px 0}
@media(max-width:560px){header div,main{padding:12px 14px}section,details{padding:13px}nav span{font-size:11px}nav{margin-bottom:20px}.groups{grid-template-columns:1fr}.set{grid-template-columns:62px 1fr 1fr;gap:7px;font-size:13px}footer button{flex:auto}header img{width:88px}.bar{gap:4px}}
@media print{button,nav,footer,details,header small,#error,.note{display:none!important}:host{display:block;overflow-wrap:anywhere;background:white}section{border:none;margin:0}.set{break-inside:avoid}header{print-color-adjust:exact}h2,h3{break-after:avoid}}

[hidden]{display:none!important}main{padding-top:4px;padding-bottom:6px}.entry input{width:0}.rule input{width:20px}.toolbar{display:flex;justify-content:space-between;gap:6px;flex-wrap:wrap}nav span{letter-spacing:-.2px}.warning{background:#fff0d5;padding:12px;color:#713b0a;border-radius:10px}.chosen:before{content:'✓ ';color:#236339}.banner{background:#0b1929;color:white;border-radius:12px;padding:12px;display:flex;align-items:center;gap:14px;margin-bottom:14px}.banner img{width:28%;max-width:115px;height:56px;object-fit:cover}.banner div{border-left:1px solid #42546a;padding-left:12px}.banner small{color:#c1f664;font-size:12px}.banner h2{margin:0}.sheet{padding:0;overflow:hidden}.set{padding:13px 10px;font-weight:600}.set:nth-child(odd){background:#eaf0f5}.set b{color:#42546a}.tag{background:#005c91;color:white;padding:1px 4px;display:inline-block}.red{background:#ad2942}.set em{font-weight:400}.set strong{font-size:12px}
@media(max-width:560px){.set{grid-template-columns:1fr 1fr;gap:7px 14px;font-size:15px}.set strong{grid-column:1/-1;display:flex;justify-content:space-between;background:#253952;color:white;padding:7px 11px;margin:-13px -10px 4px;font-size:14px}.set strong b{color:#c1f664;margin:0}.set b{font-size:13px}.banner img{height:40px}}
</style><main><div class="toolbar"><button data-id="exit" class="link">‹ My schedules</button><button id="draft" data-id="draft" class="link">Save draft</button></div><nav></nav><div id="error" role="alert"></div><article></article></main>`;
const M=window.PbnMixed,L=window.PbnLibrary,E=M.esc,$=s=>root.querySelector(s);
const div=i=>({id:'d'+i,name:'D'+(4+i),names:[],cut:0,mode:'pool',max:5,rows:['','','']});
const copy=v=>JSON.parse(JSON.stringify(v));
let c=template?copy(template):{...L.fresh(),guided:true,splitPlayoffs:true,ds:[div(0)],flow:'pair'},index=0,page=0,output,tab=0;
function syncMode(){c.cross=c.ds.every(d=>d.mode==='pool')}
c.ds.forEach(d=>{
 d.mode??=c.cross?'pool':'brackets';
 if(d.mode==='pool'){d.sizes=[d.names.length];d.cut=0}
 d.rows=d.names.length?d.names.slice():['','','']});
syncMode();
if(c.generated)output=copy(c);
function snapshot(ready){
 const x=copy(ready?output:c);
 x.ds.forEach(d=>delete d.rows);
 x.title=x.title||x.ds.map(d=>d.name).join(' + ').slice(0,65)+' schedule';
 if(!ready){x.generated=false;x.sets=[];x.breaks={}}
 return x;
}
const active=()=>c.ds[index],btn=(id,text,cls='')=>'<button class="'+cls+'" data-id="'+id+'">'+text+'</button>',primary=(id,t)=>btn(id,t,'primary'),link=(id,t)=>btn(id,t,'link');
const field=(id,label,v,type='number',attrs='')=>'<label>'+label+'<input id="'+id+'" type="'+type+'" value="'+E(v)+'" '+attrs+'></label>';
const foot=(a,b)=>'<footer>'+a+b+'</footer>';
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
function fail(e){$('#error').textContent=e.message;scroll()}
function buckets(d){
 if(d.mode==='pool')return [d.names];
 const n=d.names.length,k=Math.ceil(n/d.max),size=Math.floor(n/k),r=n%k;let i=0;
 return Array.from({length:k},(_,j)=>{const start=i;i+=size+Number(j<r);return d.names.slice(start,i)});
}
function balance(d){membership.delete(d);const a=buckets(d);d.cut=a.length>1?a[0].length:0;d.sizes=a.map(g=>g.length);syncMode()}
function entry(v,i){return '<div class="entry"><span>'+String(i+1).padStart(2,'0')+'</span><input maxlength="80" placeholder="Team name" aria-label="Team '+(i+1)+'" value="'+E(v)+'">'+btn('remove-'+i,'×')+'</div>'}
function getRows(){return Array.from(root.querySelectorAll('.entry input'),el=>el.value)}
function sync(){active().rows=getRows();active().name=$('#division').value;$('#count').textContent=active().rows.filter(n=>n.trim()).length+' teams'}
function paintRows(){ $('#rows').innerHTML=active().rows.map(entry).join('');sync();root.querySelectorAll('.entry button').forEach((b,i)=>b.setAttribute('aria-label','Remove team '+(i+1)))}
function roster(){
 const d=active();
 return '<h1>Who’s playing?</h1><p>Enter one division at a time. Next, choose who plays whom.</p>'+
 (events.length?'<details><summary>Import registered teams</summary><select id="source" aria-label="Event">'+events.map((v,i)=>'<option value="'+i+'">'+E(v.name)+'</option>').join('')+'</select>'+btn('import','Import divisions')+'</details>':'')+
 '<section>'+field('division','Division name',d.name,'text','maxlength="60"')+'<div class="bar"><h2>Teams</h2><span class="pill" id="count"></span></div><div id="rows"></div>'+
 '<div class="actions">'+btn('add','＋ Add team')+btn('bulk','Add in bulk')+'</div><div hidden id="paste"><label>Paste one team per line<textarea id="bulkText" rows="5"></textarea></label><div class="actions">'+btn('append','Add to list','tab')+link('cancel','Cancel')+'</div></div></section>'+
 foot(c.ds.length===1?'':link('discard','Remove division'),primary('create','Choose format →'));
}
function cards(d){return '<div class="grid groups">'+buckets(d).map((g,j)=>'<section><div class="bar"><h2>Bracket '+(j+1)+'</h2><span class="pill">'+g.length+' teams</span></div><ol>'+g.map(n=>'<li>'+E(n)+'</li>').join('')+'</ol></section>').join('')+'</div>'}
function formatLine(d){
 return E(d.name)+' · '+(d.mode==='pool'?'One division pool':d.sizes.length+' bracket'+(d.sizes.length===1?'':'s')+' · No crossovers');
}
function brackets(){
 const d=active(),pool=d.mode==='pool',games=c.games;
 const choice=(mode,title,desc)=>'<button class="choice '+(mode===d.mode?'chosen':'')+'" aria-pressed="'+(mode===d.mode)+'" data-id="mode-'+mode+'">'+title+'<small>'+desc+'</small></button>';
 const limit=Math.min(...d.sizes)-1;
 return '<h1>Who can '+E(d.name)+' teams play?</h1><div class="actions">'+c.ds.map((v,i)=>btn('division-'+i,E(v.name),i===index?'tab':'')).join('')+'</div>'+
 choice('pool','One division pool','All '+d.names.length+' teams in '+E(d.name)+' share one pool. Each team plays '+games+' different opponents. Change the count in Rules.')+
 choice('brackets','Separate brackets','Create balanced brackets. Teams only play opponents in their own bracket.')+
 (limit<games?'<p class="warning">The smallest group has '+(limit+1)+' teams. That allows at most '+limit+' different opponents. '+(pool?'Add teams':'Choose one pool or increase bracket size')+' or reduce matches in Rules.</p>':'')+
 (pool?'<details><summary>View all '+d.names.length+' teams</summary><ol>'+d.names.map(n=>'<li>'+E(n)+'</li>').join('')+'</ol></details>':
 '<div class="bar">'+field('max','Maximum teams per bracket',d.max,'number','min="2" max="256"')+btn('rebalance','Rebalance brackets')+'</div>'+cards(d))+
 '<div class="bar">'+link('edit','Edit teams')+btn('another','＋ Add division')+'</div>'+foot('<span>'+c.ds.length+' division'+(c.ds.length===1?'':'s')+'</span>',primary('rules','Tournament rules →'));
}
function rules(){

 return '<h1>Tournament rules</h1><p>'+c.ds.map(formatLine).join('<br>')+'</p><section>'+field('title','Schedule name',c.title,'text','placeholder="Optional" maxlength="90"')+
 '<div class="grid">'+field('start','First game',c.start,'time')+field('games','Matches per team',c.games)+field('minutes','Game minutes',c.minutes)+field('race','Race to',c.race)+field('pause','Point break (seconds)',c.pause)+field('slot','Minutes per set',c.slot)+'</div></section>'+
 '<details><summary>Playoffs · '+c.ds.map(d=>E(d.name)+' top '+(d.advance??Math.min(4,d.names.length))).join(' / ')+'</summary><p class="note">Top teams qualify across each division. Single elimination with automatic play-ins and byes for the highest seeds.</p>'+
 c.ds.map((d,i)=>'<h2>'+E(d.name)+'</h2><div class="grid">'+field('adv'+i,'Teams advancing (0 disables)',d.advance??Math.min(4,d.names.length))+field('rest'+i,'Rest between rounds (min)',d.restMinutes??0)+'</div><label class="rule"><input type="checkbox" id="third'+i+'" '+(d.third?'checked':'')+'>Third-place match</label>').join('')+'</details>'+
 foot(link('groups','‹ Format'),primary('flow','Match flow →'));
}
function readRules(){
 if(+$('#games').value!==c.games)c.customGames=true;
 for(const k of ['title','start','games','minutes','race','pause','slot'])c[k]=['title','start'].includes(k)?$('#'+k).value.trim():+$('#'+k).value;
 c.ds.forEach((d,i)=>{d.advance=+$('#adv'+i).value;d.restMinutes=+$('#rest'+i).value;d.third=$('#third'+i).checked});
}
function playoffOption(x){
 const decks=L.playoffDecks(x);
 if(!decks.length)return '';
 return '<section><label class="rule"><input type="checkbox" id="paired" '+(x.splitPlayoffs?'checked':'')+'>Split-deck playoffs</label><small>'+
  E(decks[0].name)+' on Deck A · '+E(decks[1].name)+' on Deck B. Two semifinal sets, then both finals. The longer rest setting applies to both divisions.</small></section>';
}
function flow(){
 const names=c.ds.map(d=>E(d.name));
 const order=Array.from({length:Math.max(...c.ds.map(d=>d.sizes.length))},(_,j)=>names.flatMap((n,i)=>c.ds[i].sizes[j]?[c.ds[i].mode==='pool'?n:n+' Bracket '+(j+1)]:[])).flat().slice(0,6);
 const option=(key,title,desc)=>btn('flow-'+key,title+'<small>'+desc+'</small>','choice '+(key===c.flow?'chosen':''));
 return '<h1>How should matches rotate?</h1><p>In split-deck play, two matches alternate points. Opponents follow your format.</p><p>'+c.ds.map(formatLine).join('<br>')+'</p>'+
 (names.length===2?option('pair','One division per deck',names[0]+' on A and '+names[1]+' on B. Fill both decks when one division finishes.'):'')+
 option('rotate',names.length>1?'Alternate divisions by set':'Use both decks',names.length>1?order.join(' → ')+'. Both decks play the same division when possible.':'Play two matches per set when possible.')+
 option('single','One match at a time','Play each match on Deck A.')+
 playoffOption(c)+'<details><summary>Rest between matches</summary>'+field('gap','Full sets off between matches',c.rest)+'</details>'+
 foot(link('rules','‹ Rules'),primary('generate','Build schedule →'));
}
const membership=new WeakMap();
function group(d,n){
 if(!membership.has(d))membership.set(d,new Map(buckets(d).flatMap((a,i)=>a.map(name=>[name,i]))));
 return membership.get(d).get(n);
}
function badge(m){
 const d=c.ds.find(a=>a.id===m.division);
 return '<span class="tag '+(d.name==='D4'?'red':'')+'">'+E(d.name)+'</span>'+(d.mode==='pool'?'':' Bracket '+(group(d,m.left)+1));
}
function readFlow(){if($('#paired'))c.splitPlayoffs=$('#paired').checked;syncMode();c.rest=+$('#gap').value;c.split=c.flow!=='single'}
function generate(){
 c.breaks={};const x=JSON.parse(JSON.stringify(c));assert(Number.isInteger(x.rest)&&x.rest>=0&&x.rest<=8,'Choose 0–8 full sets of rest.');x.title=x.title||x.ds.map(d=>d.name).join(' + ').slice(0,65)+' schedule';
 if(x.flow==='pair')x.sets=L.draw(x);
 else{
  const base={...x,rest:0,split:false};
  const pool=L.draw(base).flat().filter(Boolean);
  // Within each division, prefer the next bracket and retain a full rest set.
  let best=null,score=-1;
  for(let attempt=0;attempt<75;attempt++){
   const q=pool.slice(),sets=[],gaps={},last=new Map(),turn=x.ds.map(()=>0);let next=0,value=0,elapsed=0;
   // Prefer teams with more matches left, so the last set can fill both decks.
   const remaining=new Map();
   for(const m of q)for(const n of [m.left,m.right])remaining.set(n,(remaining.get(n)||0)+1);
   while(q.length){
    const i=elapsed++;
    const legal=m=>[m.left,m.right].every(n=>!last.has(n)||i-last.get(n)>x.rest);
    let idx=-1;
    for(let j=0;j<x.ds.length;j++){
     const v=(next+j)%x.ds.length;
     if(q.some(m=>m.division===x.ds[v].id&&legal(m))){idx=v;break}
    }
    if(idx<0){gaps[sets.length]=(gaps[sets.length]||0)+x.slot;value-=20;continue}
    const d=x.ds[idx],g=turn[idx]++%d.sizes.length,row=[null,null];
    if(idx===next)value+=4;next=(idx+1)%x.ds.length;
    for(let deck=0;deck<(x.split?2:1);deck++){
     let chosen=-1,rank=-Infinity;
     q.forEach((m,k)=>{
      if(m.division!==d.id||!legal(m))return;
      const a=group(d,m.left),b=group(d,m.right);
      const degree=remaining.get(m.left)+remaining.get(m.right);
      const s=degree*2+(a===g&&b===g?10:a===b?3:0)+(attempt?Math.sin((k+1)*attempt*31+i*53)*2:0);
      if(s>rank){rank=s;chosen=k}
     });
     if(chosen<0)break;
     const m=q.splice(chosen,1)[0];row[deck]=m;
     if(group(d,m.left)===g&&group(d,m.right)===g)value+=2;
     for(const n of [m.left,m.right])remaining.set(n,remaining.get(n)-1);
     last.set(m.left,i);last.set(m.right,i);
    }
    sets.push(row);
   }
   value-=sets.length*8;
   if(!q.length&&(!best||value>score)){best={sets,gaps};score=value}
   if(pool.length>100||best&&attempt>=12&&best.sets.length===Math.ceil(pool.length/(x.split?2:1)))break;
  }
  assert(best,'Could not fit the rest requirement. Try a single deck or adjust rest.');x.sets=best.sets;x.breaks=best.gaps;
 }
 x.generated=true;const errors=L.issues(x);assert(!errors.length,errors[0]);return x;
}
function review(){
 const x=output;
 const cell=(m,j)=>m?'<div><b>'+'Deck '+('AB'[j])+' &nbsp; '+badge(m)+'</b>'+E(m.left)+'<br><em>vs</em> '+E(m.right)+'</div>':'<div>—</div>';
 const prelim=x.sets.map((row,i)=>(x.breaks[i]?'<div class="note">'+x.breaks[i]+' min rest before set '+(i+1)+'</div>':'')+'<div class="set"><strong>'+M.clock(x,i,true)+'<b>Set '+(i+1)+'</b></strong>'+row.map(cell).join('')+'</div>').join('');
 const teams=x.ds.map(d=>'<section><h2>'+E(d.name)+'</h2>'+d.names.map(n=>'<h3>'+E(n)+'</h3>'+x.sets.flatMap((r,i)=>r.map((m,j)=>m&&[m.left,m.right].includes(n)?'<p>'+M.clock(x,i,true)+' · Deck '+('AB'[j])+' vs '+E(m.left===n?m.right:m.left)+'</p>':'')).join('')).join('')+'</section>').join('');
 return '<div class="banner"><img alt="GameTime" src="./gametime-logo.png"><div><small>'+E(x.title)+' / PRELIMS</small><h2>'+['Field schedule','Team check-in','Playoffs'][tab]+'</h2></div></div><p>'+x.ds.map(formatLine).join('<br>')+'</p><p>'+x.sets.length+' sets · '+x.games+' different opponents per team · Estimated finish '+L.display(L.startMinute(x)+L.finish(x))+'</p>'+link('format','Edit prelim format')+'<div class="actions">'+['Field','By team','Playoffs'].map((n,i)=>btn('tab-'+i,n,i===tab?'tab':'')).join('')+'</div>'+
 ['<section class="sheet">'+prelim+'</section>',teams,playoffOption(x)+(L.bracket(x)||'<p>No playoffs selected.</p>')][tab]+
 foot(link('backFlow','‹ Match flow'),btn('print','Print / PDF')+primary('save','Save schedule'));
}
function render(step=page){
 page=step;$('#draft').hidden=page===0||page===4||!!template?.generated;$('#error').textContent='';
 $('nav').innerHTML=['Teams','Format','Rules','Flow','Review'].map((s,i)=>'<span class="'+(page===i?'current':page>i?'done':'')+'">'+(i+1)+' '+s+'</span>').join('');
 $('article').innerHTML=[roster,brackets,rules,flow,review][page]();
 if(page===0)paintRows();
 scroll();
}
function create(){
 sync();const d=active(),names=d.rows.map(n=>n.trim()).filter(Boolean);
 assert($('#paste').hidden||!$('#bulkText').value.trim(),'Add the pasted names to your list first.');
 d.name=d.name.trim();assert(d.name&&!c.ds.some(v=>v!==d&&v.name.toLowerCase()===d.name.toLowerCase()),'Choose a unique division name.');
 assert(names.length>=2,'Add at least two teams.');
 const seen=new Set(c.ds.filter(v=>v!==d).flatMap(v=>v.names.map(n=>n.toLowerCase())));
 for(const n of names){assert(n.length<=80&&!seen.has(n.toLowerCase()),'Check “'+n+'”. Give each squad a unique name up to 80 characters.');seen.add(n.toLowerCase())}
 d.names=names;d.rows=names.slice();balance(d);render(1);
}
root.addEventListener('input',e=>{change();if(page===0&&e.target.matches('input'))sync()});
root.addEventListener('change',e=>{
 if(page!==4||e.target.id!=='paired')return;
 const proposed={...output,splitPlayoffs:e.target.checked};
 const errors=L.issues(proposed);
 if(errors.length){e.target.checked=!!output.splitPlayoffs;return fail(Error(errors[0]))}
 change();c.splitPlayoffs=proposed.splitPlayoffs;output=proposed;render(4);
});
root.addEventListener('keydown',e=>{
 if(e.target.matches('.entry input')&&e.key==='Enter'){
 e.preventDefault();const next=e.target.closest('.entry').nextElementSibling;
 if(next)next.querySelector('input').focus();else $('[data-id=add]').click()
 }
});
root.addEventListener('click',async e=>{
 const id=e.target.closest('button')?.dataset.id;if(!id)return;
 const [op,k]=id.split('-'),d=active();$('#error').textContent='';
 try{
 assert(alive(),'Sign in again to manage schedules.');
 if(op==='exit')return leave();
 if(op==='save')return await save(snapshot(true));
 if(op==='draft'){
   if(page===2)readRules();
   if(page===3)readFlow();
   return await save(snapshot(false));
 }
 if(['add','remove','append','rebalance','another','create','flow','discard','generate'].includes(op))change();
 if(op==='add'){sync();d.rows.push('');paintRows();$('.entry:last-child input').focus()}
 if(op==='remove'){sync();d.rows.splice(+k,1);if(!d.rows.length)d.rows.push('');paintRows()}
 if(op==='bulk'){$('#paste').hidden=false;$('#bulkText').focus()}
 if(op==='cancel')$('#paste').hidden=true;
 if(op==='append'){
 const add=$('#bulkText').value.split(/\r?\n/).map(n=>n.trim()).filter(Boolean);
 assert(add.length,'Paste a list of team names first.');sync();d.rows=d.rows.filter(n=>n.trim()).concat(add);paintRows();$('#bulkText').value='';$('#paste').hidden=true;
 }
 if(op==='import'){
   if(c.ds.some(v=>v.rows.some(n=>n.trim()))&&!confirm('Replace your team lists with registered teams?'))return;
   const event=events[+$('#source').value];
   const data=await load(event.id);
   const imported=new Map();
   for(const team of data.entries.filter(t=>t.kind==='TEAM')){
     const key=team.divisionId||'open';
     if(!imported.has(key))imported.set(key,{...div(imported.size),rows:[],name:event.registrationProfile?.divisions?.find(v=>v.id===key)?.name||team.divisionName||'Division '+(imported.size+1)});
     const v=imported.get(key);v.names.push(team.name);v.rows.push(team.name);
   }
   assert(imported.size&&imported.size<=16,'Select an event with 1–16 registered divisions.');
   change();c.ds=Array.from(imported.values());c.ds.forEach(balance);index=0;render(0);
 }
 if(op==='mode'){change();d.mode=k;balance(d);render(1)}
 if(op==='create')create();
 if(op==='rebalance'){const v=+$('#max').value;assert(Number.isInteger(v)&&v>=2&&v<=256,'Choose a maximum between 2 and 256.');d.max=v;balance(d);render(1)}
 if(op==='division'){index=+k;render(1)}
 if(op==='another'){if(c.ds.length===1)c.flow='pair';assert(c.ds.length<16,'Up to 16 divisions are supported.');index=c.ds.length;c.ds.push(div(index));render(0);$('#division').select()}
 if(op==='discard'&&(!d.rows.some(n=>n.trim())||confirm('Remove this division?'))){c.ds.splice(index,1);c.ds.forEach((v,i)=>v.id='d'+i);index=0;syncMode();render(1)}
 if(op==='edit')render(0);
 if(op==='rules'){if(page===3)readFlow();render(2)}
 if(op==='format')render(1);
 if(op==='groups'){readRules();render(1)}
 if(op==='flow'&&k){readFlow();c.flow=k;c.split=k!=='single';render(3)}
 if(op==='flow'&&!k){
 readRules();
 for(const d of c.ds){
   assert(d.names.length>=2,'Add at least two teams to '+d.name+' under Format.');
 }
 if(c.ds.length!==2&&c.flow==='pair')c.flow='rotate';
 assert(c.start,'Choose a first game time.');
 L.validate({...c,title:c.title||'Tournament'});render(3)
 }
 if(op==='generate'){readFlow();output=generate();tab=0;render(4)}
 if(op==='tab'){tab=+k;render(4)}
 if(op==='backFlow')render(3);
 if(op==='print')L.print(output)
 }catch(err){fail(err)}
});
render(output?4:template?1:0);
};
