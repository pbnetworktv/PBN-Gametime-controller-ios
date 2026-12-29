(()=>{
  const base=new URL('./draw-assets/',document.currentScript?.src||document.baseURI);
  const asset=name=>new URL(name,base).href;
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
  const template='Time,Team A,Team B,Division,Field,Date';
  async function lib(name,key){
    if(!window[key])await new Promise((ok,no)=>{
      const s=document.createElement('script');s.src=asset(name);s.onload=ok;s.onerror=()=>no(Error('Could not load file reader. Try pasting the schedule.'));document.head.append(s);
    });
    return window[key];
  }
  function parse(source){
    const data=source.trim().replace(/\r\n?/g,'\n'),header=data.split('\n')[0];
    const sep=header.includes('\t')?'\t':header.includes(';')?';':',';
    const lines=[];let row=[],cell='',quoted=false;
    for(let i=0;i<=data.length;i++){
      const ch=data[i]??'\n';
      if(ch==='"'&&(quoted||!cell)){
        if(quoted&&data[i+1]==='"'){cell+='"';i++}else quoted=!quoted;
      }else if(!quoted&&(ch===sep||ch==='\n')){
        row.push(cell.trim());cell='';
        if(ch==='\n'){if(row.some(Boolean))lines.push(row);row=[]}
      }else cell+=ch;
    }
    if(quoted)throw Error('Close the quotation marks in the schedule.');
    const names=(lines.shift()||[]).map(x=>x.toLowerCase().replace(/[^a-z0-9]/g,''));
    const aliases={time:['time','start','starttime','matchtime'],left:['teama','team1','home','hometeam','left','leftteam','pit1'],right:['teamb','team2','away','awayteam','right','rightteam','pit2'],date:['date','matchdate','day'],division:['division','div','category'],field:['field','fieldname','court','location']};
    const cols=Object.entries(aliases).map(([k,list])=>{
      const matches=names.flatMap((v,i)=>list.includes(v)?[i]:[]);
      if(matches.length>1||!matches.length&&['time','left','right'].includes(k))throw Error('Check column headings. Use '+template+'.');
      return [k,matches[0]];
    });
    if(!lines.length)throw Error('Add at least one match.');
    return lines.map((values,i)=>{
      if(values.length>names.length)throw Error('Extra column in match '+(i+1)+'. Quote team names containing commas.');
      const r=Object.fromEntries(cols.map(([k,j])=>[k,values[j]||'']));
      const date=r.date.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
      const pad=v=>String(v).padStart(2,'0');
      if(date)r.date=date[3]+'-'+pad(date[1])+'-'+pad(date[2]);
      else if(/^\d{5}$/.test(r.date))r.date=new Date((Number(r.date)-25569)*86400000).toISOString().slice(0,10);
      if(/^0(?:\.\d+)?$/.test(r.time)){
        const m=Math.round(+r.time*1440);r.time=pad(Math.floor(m/60))+':'+pad(m%60);
      }
      const t=r.time.match(/^(\d{1,2})(?::(\d\d)(?::00)?)?\s*(am|pm)?$/i);
      if(!t||(!t[2]&&!t[3])||(t[3]&&(+t[1]>12||+t[1]<1)))throw Error('Check time for match '+(i+1)+'. Use 09:00 or 9:00 AM.');
      r.time=pad(t[3]?+t[1]%12+(/pm/i.test(t[3])?12:0):+t[1])+':'+(t[2]||'00');
      return r;
    });
  }
  async function excel(file){
    const {unzipSync}=await lib('zip.js','fflate');
    let size=0;
    const parts=unzipSync(new Uint8Array(await file.arrayBuffer()),{filter:f=>{
      if(!/^xl\/(?:sharedStrings|workbook|worksheets\/sheet1)\.xml$/.test(f.name))return false;
      if((size+=f.originalSize)>8000000)throw Error('Export the first worksheet as CSV.');
      return true;
    }});
    const xml=k=>new DOMParser().parseFromString(new TextDecoder().decode(parts['xl/'+k+'.xml']),'application/xml');
    if(/^(1|true)$/.test(xml('workbook').querySelector('workbookPr')?.getAttribute('date1904')))throw Error('Export this workbook as CSV for correct dates.');
    const shared=Array.from(xml('sharedStrings').querySelectorAll('si'),n=>n.textContent);
    return Array.from(xml('worksheets/sheet1').querySelectorAll('row'),row=>{
      const out=[];
      for(const c of row.querySelectorAll('c')){
        const col=c.getAttribute('r').match(/^[A-Z]+/)[0].split('').reduce((n,x)=>n*26+x.charCodeAt(0)-64,0)-1;
        if(col>100)continue;
        const val=c.querySelector('v')?.textContent??c.querySelector('is')?.textContent??'';
        out[col]=String(c.getAttribute('t')==='s'?shared[+val]:val).replace(/[\t\r\n]/g,' ');
      }
      return out.join('\t');
    }).join('\n');
  }
  async function extract(file){
    if(file.size>8000000)throw Error('Use a file under 8 MB.');
    if(/\.xlsx$/i.test(file.name))return excel(file);
    if(!/\.(pdf|png|jpe?g|webp)$/i.test(file.name))return file.text();
    let worker;
    async function scan(input){
      const engine=await lib('ocr.js','Tesseract');
      worker??=await engine.createWorker('eng',1,{workerPath:asset('worker.min.js'),corePath:asset('tesseract-core-lstm.wasm.js'),langPath:base.href.slice(0,-1),workerBlobURL:false});
      return (await worker.recognize(input)).data.text;
    }
    try{
      if(!/\.pdf$/i.test(file.name))return await scan(file);
      const pdf=await import(asset('pdf.mjs'));
      pdf.GlobalWorkerOptions.workerSrc=asset('pdf.worker.mjs');
      const doc=await pdf.getDocument({data:await file.arrayBuffer(),isEvalSupported:false}).promise;
      const lines=[];
      try{
        if(doc.numPages>12)throw Error('Choose a PDF of up to 12 pages.');
        for(let i=1;i<=doc.numPages;i++){
          const page=await doc.getPage(i),rows=[];
          for(const item of (await page.getTextContent()).items){
            if(!item.str?.trim())continue;
            const y=item.transform[5];
            let row=rows.find(r=>Math.abs(r.y-y)<3);
            if(!row){row={y,items:[]};rows.push(row)}
            row.items.push(item);
          }
          if(!rows.length){
            const canvas=document.createElement('canvas'),viewport=page.getViewport({scale:2});
            if(viewport.width*viewport.height>10000000)throw Error('Choose a smaller page.');
            canvas.width=viewport.width;canvas.height=viewport.height;
            await page.render({canvasContext:canvas.getContext('2d'),viewport}).promise;
            lines.push(await scan(canvas));
          }else for(const row of rows.sort((a,b)=>b.y-a.y))lines.push(row.items.sort((a,b)=>a.transform[4]-b.transform[4]).map(x=>x.str.trim()).join('\t'));
        }
        return lines.join('\n');
      }finally{await doc.destroy()}
    }finally{if(worker)await worker.terminate()}
  }
  window.PbnDraw={parse,extract};
  window.PbnDraw.open=(ev,request,refresh)=>{
    const dialog=document.createElement('dialog');
    dialog.style.cssText='margin:auto;width:min(95vw,640px);max-height:90dvh;overflow:auto;background:#111d2a;color:#f4f7fa;padding:20px;border:1px solid #456078;border-radius:18px;font:15px/1.5 system-ui';
    dialog.setAttribute('aria-label','Tournament schedule and team links');
    dialog.innerHTML=`<style>
      .pbn-draw button{padding:11px 14px;border-radius:10px;border:1px solid #527189;background:#203749;color:white;font:600 14px system-ui;min-height:44px}
      .pbn-draw button.go{color:#05251b;background:#70edbb;border:0}
      .pbn-draw button:disabled{opacity:.5}
      .pbn-draw p,.pbn-draw h2{margin:8px 0 14px;color:inherit}
      .pbn-draw p{color:#c2d3e1}.pbn-draw section{padding:12px 0;border-top:1px solid #375065}
      .pbn-draw textarea{width:100%;padding:12px;background:#07131e;border:1px solid #54738a;color:white;border-radius:10px;min-height:160px;font:16px monospace}
      .pbn-draw input[type=checkbox]{width:20px;height:20px;vertical-align:middle}
      .pbn-draw [role=status]{color:#ffd58a;white-space:pre-wrap;margin:10px 0}
    </style><div class="pbn-draw"><button style="float:right" data-close>Close</button><small>FIELD MANAGER</small><h2>${esc(ev.name)}</h2>
    <button data-import>Import schedule</button> <button data-links>Team links</button>
    <div role="status"></div><div data-view></div></div>`;
    document.body.append(dialog);dialog.onclose=()=>dialog.remove();dialog.showModal();
    const $=s=>dialog.querySelector(s),view=$('[data-view]'),status=$('[role=status]');
    const url='/api/game-time/player/community-events/'+encodeURIComponent(ev.id)+'/';
    const send=(path,body)=>request(url+path,body?{method:'POST',body:JSON.stringify(body)}:{});
    let busy=false,source='',rows,review;
    async function run(work){
      if(busy)return;
      busy=true;status.textContent='Working…';
      try{await work();if(status.textContent==='Working…')status.textContent=''}
      catch(error){status.textContent=error.message}
      finally{busy=false}
    }
    function edit(){
      status.textContent='';
      view.innerHTML=`<h2>Preliminary matches</h2><p>Use local field time. Match the event’s division and field names. Leave those columns or the date blank when there’s only one choice.</p>
        <input type="file" aria-label="Schedule file" style="max-width:100%" accept=".csv,.tsv,.txt,.xlsx,.pdf,.png,.jpg,.jpeg,.webp">
        <p>CSV, Excel (sheet 1), PDF or screenshot. Check extracted text and separate columns with commas or tabs.</p>
        <button data-example>Insert example</button><p>${template}</p>
        <textarea aria-label="Schedule rows" spellcheck="false" placeholder="${template}"></textarea>
        <button class="go" data-preview>Review matches</button>`;
      $('textarea').value=source;
      $('input').onchange=e=>run(async()=>{
        const file=e.target.files[0];if(!file)return;
        status.textContent='Reading schedule on this device…';
        const text=await extract(file);
        if(!text.trim())throw Error('No readable rows. Paste the schedule below.');
        source=$('textarea').value=text;
        status.textContent='Check the headings, columns and every match against the original.';
      });
      $('[data-example]').onclick=()=>{if(!$('textarea').value||confirm('Replace the current draft with an example?'))$('textarea').value=template+'\n9:00 AM,Alpha,Bravo,,,\n9:20 AM,Charlie,Delta,,,'};
      $('[data-preview]').onclick=()=>run(async()=>{
        source=$('textarea').value;rows=parse(source);
        const result=await send('schedule',{action:'review',rows});
        showReview(result.review);
      });
    }
    function showReview(value){
      review=value;
      if(!review?.preview)throw Error('Update Field Manager before importing.');
      view.innerHTML=`<h2>${review.preview.length} matches · ${review.total} teams</h2>
        <p>${review.added.length} new entries · ${review.total-review.added.length} existing</p>
        ${review.added.length?'<p>New teams — '+esc(review.added.join(', '))+'</p>':''}
        ${review.replacing?'<p>Replaces the existing '+review.replacing+' matches.</p>':''}
        ${review.omitted.length?'<p>Still registered but left off this draw — '+esc(review.omitted.join(', '))+'</p>':''}
        ${review.preview.map(m=>'<section><small>'+esc([m.date,m.time,m.field,m.division].join(' · '))+'</small><br><b>'+esc(m.left)+' vs '+esc(m.right)+'</b></section>').join('')}
        ${review.unpaid.map((u,i)=>'<section><label><input type="checkbox" data-unpaid="'+i+'"> Include unpaid team '+esc(u.name)+' · '+esc(u.division)+' ($'+(u.amountCents/100).toFixed(2)+')</label></section>').join('')}
        <section><label><input type="checkbox" data-confirm> I checked all rows and approve this schedule.</label></section>
        <button data-back>Edit rows</button> <button class="go" data-publish>Publish schedule</button>`;
      $('[data-back]').onclick=edit;
      $('[data-publish]').onclick=()=>run(async()=>{
        if(dialog.querySelector('input:not(:checked)'))throw Error('Confirm the schedule and review each unpaid team, or edit the rows.');
        const result=await send('schedule',{action:'publish',rows,token:review.token,includeUnpaid:review.unpaid.map(u=>u.id)});
        if(!result.published){showReview(result.review);status.textContent='Entries changed. Check this updated review.';return}
        dialog.close();await refresh();
      });
      dialog.scrollTop=0;
    }
    const endpoint='team-links?manage=1';
    async function links(){
      const data=await send(endpoint);
      view.innerHTML='<h2>Team requests</h2><p>'+data.entries.length+' unlinked entries · '+data.requests.length+' pending</p>'+
        data.requests.map((r,i)=>{
          const slot=data.entries.find(x=>x.id===r.entryId);
          return '<section><b>'+esc(r.team)+'</b> → '+esc(r.name)+' · '+esc(slot?.division)+'<p>'+r.count+' players · '+esc(r.teamId)+'</p><button data-approve="'+i+'" class="go">Approve</button> <button data-decline="'+i+'">Decline</button></section>';
        }).join('')+'<p>Teams can request their spot from the tournament in GameTime Events. Approving keeps the scheduled name and matchups.</p>';
      for(const button of view.querySelectorAll('button'))button.onclick=()=>run(async()=>{
        const action=button.hasAttribute('data-approve')?'approve':'decline';
        const {teamId,requestId}=data.requests[button.dataset[action]];
        await send(endpoint,{action,teamId,requestId});await links();
        status.textContent=action==='approve'?'Team linked.':'Request declined.';
      });
    }
    $('[data-close]').onclick=()=>dialog.close();
    $('[data-import]').onclick=()=>{if(!busy)edit()};
    $('[data-links]').onclick=()=>{if($('textarea'))source=$('textarea').value;run(links)};
    edit();
  };
})();
