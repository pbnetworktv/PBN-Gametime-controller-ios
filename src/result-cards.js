// Field Manager • read-only snapshots of the planner's standings and completed scores.
(() => {
  const root = document.currentScript.src;
  const lime = '#c2ff34', white = '#f6faff', muted = '#b5c3d6';
  let assets;
  function load() {
    if (!assets) {
      const logo = new Image();
      logo.src = new URL('result-logo.png', root);
      const font = new FontFace('PbnCard', 'url("' + new URL('result-type.woff', root) + '")');
      assets = Promise.all([logo.decode(), font.load()]).then(() => {
        document.fonts.add(font);
        return logo;
      }).catch(err => { assets = null; throw err; });
    }
    return assets;
  }

  function cards(state, finals) {
    const {event, schedule, standings, scheduleDraft} = state;
    const plan = state.tournamentPlan || event.tournamentPlan;
    const output = [];
    const meta = {
      title: event.name, date: event.startDate, venue: event.venue,
      practice: event.registrationProfile?.competitionType === 'PRACTICE' || /^test\b/i.test(event.name)
    };
    for (const group of standings) {
      const id = group.divisionId;
      const division = plan?.divisions.find(d => d.divisionId === id);
      if (!division) continue;
      const rules = scheduleDraft?.playoffRules?.[id];
      const split = rules?.perBracket && rules.cut > 0;
      const cut = split ? rules.count / 2 : rules?.count ?? division.qualifiers ?? 0;
      const bracket = key => !split ? '' : Number(key.split('-team-').pop()) <= rules.cut ? 'A' : 'B';
      const rows = group.teams.map(t => ({...t, pool:bracket(t.teamId), losses:0, draws:0}));
      const byId = new Map(rows.map(t => [t.teamId,t]));
      let played = 0, total = 0;
      const matches = [];
      for (const m of schedule) {
        if (m.divisionId !== id || m.status === 'BYE') continue;
        const prelim = m.phase === 'PRELIM';
        if (prelim) total++;
        const r = finals[m.id];
        if (!r?.complete || !m.left || !m.right) continue;
        const left = m.leftEntryId ?? m.leftTeamId, right = m.rightEntryId ?? m.rightTeamId;
        const reversed = r.leftTeam === m.right && r.rightTeam === m.left;
        const a = r.leftEntryId ?? (reversed ? right : left), b = r.rightEntryId ?? (reversed ? left : right);
        if (!a || !b || a === b || ![a,b].includes(left) || ![a,b].includes(right)) continue;
        const scores = a === left ? [r.leftScore,r.rightScore] : [r.rightScore,r.leftScore];
        if (!scores.every(v => Number.isInteger(v) && v >= 0)) continue;
        if (prelim) {
          played++;
          [left,right].forEach((key,i) => {
            const t = byId.get(key);
            if (!t) return;
            if (scores[i] < scores[1-i]) t.losses++;
            if (scores[i] === scores[1-i]) t.draws++;
          });
        }
        const winner = r.overtimeWinnerTeamId ?? r.winnerTeamId ?? m.winnerTeamId;
        const overtime = scores[0] === scores[1] && !prelim ? [left,right].indexOf(winner) : -1;
        const stage = prelim ? 'Prelims' + (split ? '  /  Bracket ' + bracket(left) : '') : m.roundLabel || 'Playoffs';
        const detail = [stage, m.prelimBlock && 'Set ' + m.prelimBlock, m.deck && 'Deck ' + m.deck].filter(Boolean).join('  /  ');
        matches.push({...meta, date:m.date || meta.date, division:division.name, detail,
          names:[m.left,m.right], scores, overtime, mercy:r.finishReason === 'MERCY_RULE',
          label:division.name+' · '+m.left+' '+scores[0]+'–'+scores[1]+' '+m.right+' · '+detail});
      }
      if (played && rows.length) {
        const pools = (split ? ['A','B'] : ['']).map(pool => rows.filter(t => t.pool === pool));
        const final = played === total;
        const board = [];
        for (const pool of pools) {
          for (let i = 0; i < pool.length; i++) {
            board.push({...pool[i], rank:i+1, first:i===0});
          }
        }
        for (let i = 0; i < board.length; i+=10) {
          const page = board.length > 10 ? ' · '+(i/10+1)+'/'+Math.ceil(board.length/10) : '';
          output.push({...meta, division:division.name, rows:board.slice(i,i+10), final, cut, split, played,total,page,
            label:division.name+' · Prelim standings'+page});
        }
      }
      output.push(...matches.reverse());
    }
    return output;
  }

  // Trim only empty, transparent or black letterbox rows on the display copy.
  async function badge(source) {
    if (!source) return null;
    try {
      const url = new URL(source,root);
      if (url.origin !== location.origin && !/^data:image\/(png|jpeg|webp);base64,/i.test(source)) return null;
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.src = url.href;
      await img.decode();
      const copy = document.createElement('canvas');
      const scale = Math.min(1, 800/Math.max(img.width,img.height));
      const w = copy.width = Math.max(1,Math.round(img.width*scale));
      const h = copy.height = Math.max(1,Math.round(img.height*scale));
      const ctx = copy.getContext('2d');
      ctx.drawImage(img,0,0,w,h);
      const pixels = ctx.getImageData(0,0,w,h).data;
      function blank(y) {
        const inset=Math.min(4,Math.floor(w*.02))*4;
        for(let i=4*w*y+inset;i<4*w*(y+1)-inset;i+=4)
          if(pixels[i+3]>10 && Math.max(pixels[i],pixels[i+1],pixels[i+2])>27) return false;
        return true;
      }
      let first=0,last=h-1;
      while(first<h && blank(first)) first++;
      while(last>=first && blank(last)) last--;
      if(last<first) return null;
      const result = document.createElement('canvas');
      result.width=w;
      result.height=last-first+1;
      result.getContext('2d').drawImage(copy,0,-first);
      return result;
    } catch { return null; }
  }

  async function render(card,brand) {
    const logo = await load();
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1350;
    const c = canvas.getContext('2d');
    function rect(x,y,w,h,color) {
      c.fillStyle = color;
      c.fillRect(x,y,w,h);
    }
    function bar(x,y,w,h,color,slope=.34) {
      c.save();
      c.translate(x,y);
      c.transform(1,0,-slope,1,0,0);
      rect(0,0,w,h,color);
      c.restore();
    }
    function gradient(w,h,...colors) {
      const g = c.createLinearGradient(0,0,w,h);
      colors.forEach((v,i) => g.addColorStop(i/(colors.length-1),v));
      return g;
    }
    function type(value,x,y,size,color=white,max=960,align='left',skew=0) {
      c.save();
      c.translate(x,y);
      c.transform(1,0,-skew,1,0,0);
      c.fillStyle = color;
      c.font = size+'px PbnCard, sans-serif';
      c.textAlign = align;
      c.fillText(String(value).toUpperCase(),0,0,max);
      c.restore();
    }
    function stripes(x,y,n,h,color) {
      for(let i=0;i<n;i++) bar(x+17*i,y,8,h,color,.42);
    }
    rect(0,0,1080,1350,gradient(620,1270,'#1a293d','#080f1c','#101b2c'));
    for(let i=0;i<16;i++) bar(210+i*98,0,64,1350,'#ffffff03',.45);
    for(let x=0;x<1080;x+=16) for(let y=0;y<1350;y+=16)
      if(x+y*.45>900) rect(x,y,3,3,'#ffffff16');
    bar(947,0,80,480,'#ffffff08',.45);
    stripes(1025,0,10,420,'#ffffff0e');
    rect(0,0,1080,9,lime);
    const date = new Date(card.date+'T12:00:00');
    const stamp = Number.isFinite(+date) ? date.toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}) : '';
    if (brand) {
      const scale=Math.min(380/brand.width,230/brand.height);
      const w=brand.width*scale,h=brand.height*scale;
      c.save();
      c.beginPath();
      c.rect(0,9,1080,230);
      c.clip();
      c.filter='blur(26px)';
      c.drawImage(brand,-65,-165,1210,562);
      c.restore();
      const shade=c.createLinearGradient(0,0,1080,0);
      ['#06101ff7','#041022b5','#081b3300','#041022b5','#06101ff7'].forEach((v,i)=>shade.addColorStop(i/4,v));
      rect(0,9,1080,230,shade);
      const x=540-w/2;
      c.drawImage(brand,x,124-h/2,w,h);
      for(const side of [-1,1]) {
        c.save();
        c.translate(540,9);
        c.scale(side,1);
        const edge=Math.max(198,w/2+38);
        if(h>=229 && w>=230) {
          // Sample the outer texture only, inside a pair of angled rails.
          c.beginPath();
          c.moveTo(w/2-1,0);
          c.lineTo(edge+48,0);
          c.lineTo(edge-36,230);
          c.lineTo(w/2-1,230);
          c.clip();
          c.translate(w/2,0);
          c.scale(-side,1);
          c.drawImage(brand,side===1?brand.width*.92:0,0,brand.width*.08,brand.height,side===1?-153:-1,0,154,230);
        }
        c.restore();
        c.save();
        c.translate(540,9);
        c.scale(side,1);
        bar(edge+46,0,5,230,'#b2edff',84/230);
        bar(edge+59,0,9,230,'#69cfff77',84/230);
        bar(edge+75,0,4,230,'#69cfff44',84/230);
        c.restore();
      }
      c.drawImage(logo,55,86,200,74);
      type(stamp,1020,card.practice?107:136,41,white,225,'right',.08);
      if(card.practice) {
        bar(837,130,192,48,'#ffc85b');
        type('Practice',925,166,34,'#091222',170,'center',.10);
      }
      rect(0,239,1080,2,'#ffffff55');
      type(card.title,540,287,37,white,960,'center',.06);
    } else {
      c.drawImage(logo,60,47,200,74);
      if(card.practice) {
        bar(322,62,205,49,'#ffc85b');
        type('Practice',416,98,34,'#091222',175,'center',.10);
      }
      type(stamp,1020,99,38,white,420,'right');
      rect(60,153,960,2,'#73819966');
      type(card.title,60,213,43,white,956);
    }
    const board = !!card.rows;
    if(brand) {
      type(board?'STANDINGS':'FINAL SCORE',53,board?385:414,board?116:132,white,750,'left',.12);
      bar(856,board?309:322,184,board?79:94,lime);
      type(card.division,934,board?372:396,board?67:79,'#07101b',142,'center',.12);
    } else {
      const title = board ? 'STANDINGS' : 'FINAL SCORE';
      const size = board ? 136 : 158;
      type(title,53,board?355:391,size,white,760,'left',.12);
      bar(865,board?261:283,178,board?96:112,lime);
      type(card.division,934,board?337:371,board?79:92,'#07101b',146,'center',.12);
    }
    if(!board) {
      type(card.detail,63,460,39,lime,945);
      const tie = card.scores[0]===card.scores[1];
      for(let i=0;i<2;i++) {
        const y = 515+i*296, win = tie ? card.overtime===i : card.scores[i]>card.scores[1-i];
        c.save();
        c.translate(0,y);
        rect(0,0,1080,274,i ? gradient(1030,260,'#106bff','#0744b6','#052052') : gradient(1030,260,'#ff274f','#bd0e36','#5b0b27'));
        bar(248,0,230,274,'#0000000f',.52);
        stripes(65,0,9,274,'#ffffff12');
        bar(822,0,410,274,'#040a18aa');
        bar(809,0,5,274,'#ffffff88');
        bar(845,0,31,274,'#ffffff0e');
        if(win) {
          bar(76,35,162,50,lime);
          type('Winner',149,73,38,'#091222',142,'center',.1);
        }
        type(card.names[i],53,win?211:180,120,white,665,'left',.11);
        type(card.scores[i],900,219,240,win?lime:white,222,'center',.10);
        rect(0,0,1080,3,'#ffffff45');
        c.restore();
      }
      type(card.overtime>=0?'Overtime':tie?'Draw':card.mercy?'Mercy rule':'Match complete',60,1174,52,white,870,'left',.11);
      stripes(912,1138,7,36,lime);
    } else {
      type((card.final?'Final prelims':'Prelims')+'  /  '+card.played+' of '+card.total+' matches'+card.page,61,brand?435:416,35,muted,505);
      if(card.cut) type('Top '+card.cut+(card.split?' per bracket':'')+' advance',1020,brand?435:416,35,'#65ffad',435,'right');
      const columns = [755,860,970];
      const heading = (s,x,w) => type(s,x,480,29,muted,w,'center');
      heading('Pos',108,88);
      type('Team',179,480,29,muted);
      ['W–L–T','PF','PA'].forEach((s,i)=>heading(s,columns[i],94));
      const gap = card.rows.some((r,i)=>i && r.first) ? 22 : 0;
      const step = Math.min(112,(712-gap)/card.rows.length);
      let y = 498;
      for(const [i,r] of card.rows.entries()) {
        if(i && r.first) y+=gap;
        const on = r.rank<=card.cut, h=step-6, base=y+h*.5+15;
        rect(60,y,959,h,on?gradient(1020,0,'#11613f','#0d4537','#093128'):gradient(1020,0,'#374457','#202c3e','#192337'));
        rect(60,y,96,h,on?'#62ffab':'#aeb9ca');
        type(r.pool+r.rank,108,base,43,'#071524',86,'center',.09);
        type(r.name,178,base,44,on?white:'#c6cfdb',487);
        [r.matchWins+'–'+r.losses+'–'+r.draws,r.pointsScored,r.pointsConceded].forEach((v,j)=>type(v,columns[j],base,40,on?white:'#c6cfdb',j?85:125,'center'));
        y+=step;
      }
    }
    rect(60,1240,960,2,'#70829877');
    stripes(69,1280,4,30,lime);
    type(card.venue,150,1309,36,white,495);
    type('PBNETWORK.TV',1020,1309,36,lime,345,'right',.12);
    return canvas;
  }

  function open(state,finals,modal,body,toast,getBrand,nativeShare) {
    const list = cards(state,finals);
    if(!list.length) return toast('Finish a match to create a graphic.');
    body.innerHTML = '<h2>Share results</h2><label>Standings or match<select style="width:100%;min-width:0"></select></label><div aria-live="polite" style="text-align:center;margin:12px 0"></div><div style="display:flex;gap:8px"><button type="button" class="primary wide">Share</button><button type="button" class="secondary wide">Save PNG</button></div>';
    const select = body.querySelector('select'), preview = body.querySelector('div');
    const [share,save] = body.querySelectorAll('button');
    list.forEach((item,i)=>select.add(new Option(item.label,i)));
    const brand = Promise.race([
      Promise.resolve().then(()=>state.event.registrationProfile?.leagueLogoUrl || getBrand?.()).then(badge).catch(()=>null),
      new Promise(resolve=>setTimeout(()=>resolve(null),3500))
    ]);
    let file,version=0;
    save.onclick=()=>{
      const a=document.createElement('a');
      a.href=URL.createObjectURL(file);
      a.download=file.name;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(()=>URL.revokeObjectURL(a.href),60000);
    };
    if(nativeShare) {
      save.hidden=true;
      save.style.display='none';
      share.textContent='Share or save image';
    }
    share.onclick=async()=>{
      if(nativeShare) {
        const ticket=version;
        share.disabled=true;
        try {
          const png=await new Promise((resolve,reject)=>{
            const reader=new FileReader();
            reader.onload=()=>resolve(reader.result.split(',')[1]);
            reader.onerror=()=>reject(reader.error);
            reader.readAsDataURL(file);
          });
          if(ticket===version) await nativeShare(png);
        } catch { toast('Could not open sharing. Reopen the graphic and try again.'); }
        finally { if(ticket===version) share.disabled=false; }
        return;
      }
      try { await navigator.share({files:[file]}); }
      catch(e) { if(e.name!=='AbortError') toast('Use Save PNG to share this image.'); }
    };
    select.onchange=async()=>{
      const ticket=++version, item=list[select.selectedIndex];
      share.disabled=save.disabled=true;
      preview.textContent='Preparing graphic…';
      try {
        const canvas=await render(item,await brand);
        const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
        if(ticket!==version || !preview.isConnected) return;
        if(!blob) throw Error('PNG unavailable');
        const name=(item.division+'-'+(item.names?.join('-vs-')||'Standings'+item.page)).replace(/[^a-z0-9]+/gi,'-');
        file=new File([blob],(item.practice?'Practice-':'')+name+'.png',{type:blob.type});
        const img=new Image();
        img.src=URL.createObjectURL(file);
        img.alt=item.label;
        img.style.cssText='width:auto;height:auto;max-height:49vh;max-width:100%';
        preview.replaceChildren(img);
        save.disabled=false;
        share.hidden=!nativeShare && !(navigator.share && navigator.canShare?.({files:[file]}));
        share.style.display=share.hidden?'none':'';
        share.disabled=share.hidden;
      } catch { if(ticket===version) preview.textContent='Could not prepare graphic. Check your connection and reopen.'; }
    };
    const clear=()=>{const img=preview.querySelector('img');if(img) URL.revokeObjectURL(img.src);};
    select.addEventListener('change',clear,true);
    modal.addEventListener('close',()=>{version++;clear();},{once:true});
    modal.showModal();
    select.onchange();
  }
  window.PbnResultCards={cards,render,open,badge};
})();
