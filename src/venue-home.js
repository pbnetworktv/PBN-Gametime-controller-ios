// The workspace owns navigation. Keep the same feed and editors mounted while
// the controller refreshes its calendar, so in-progress posts survive a redraw.
(() => {
  'use strict';
  const icons = {
    camera: '<path d="m8 6 2-3h4l2 3h4a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2Z"/><circle cx="12" cy="13" r="4"/>',
    check: '<circle cx="12" cy="12" r="10" fill="currentColor" stroke="none"/><path d="m7.5 12 3 3 6-6" stroke="#113025" stroke-width="2.6"/>',
    post: '<path d="M13 5H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8M18 3l3 3-10 10-4 1 1-4Z"/>',
    poll: '<path d="M5 20V9m7 11V4m7 16v-6" stroke-width="3.3"/>',
    event: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m-9 3v5m-2.5-2.5h5"/>'
  };
  const icon = name => '<svg aria-hidden="true" viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">'+icons[name]+'</svg>';
  async function request(url, signal, body) {
    const response=await fetch(url,{credentials:'same-origin',cache:'no-store',signal,...(body?{method:'POST',body}:{})});
    const result=await response.json().catch(()=>null);
    if(!response.ok || !result?.data) throw Error(result?.error || 'Could not reach GameTime. Please try again.');
    return result.data;
  }

  function photoEditor(kind, fieldId, signal, current, done) {
    const cover=kind==='cover', label=cover?'cover photo':'profile logo';
    const dialog=document.createElement('dialog');
    dialog.className='vh-editor';
    dialog.setAttribute('aria-labelledby','vh-photo-title');
    dialog.innerHTML='<form><fieldset><h2 id="vh-photo-title"></h2><p class="vh-caption"></p>'+
      '<canvas hidden aria-label="Image preview"></canvas>'+
      '<label class="vh-choose">Choose '+label+'<input type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif"></label>'+
      '<label hidden class="vh-position">Photo position<input type="range" min="0" max="100" value="50"></label>'+
      '<p role="alert"></p><div class="vh-editor-actions"><button type="button" data-cancel>Cancel</button>'+
      '<button type="submit" disabled>Save '+label+'</button></div>'+
      (cover && current?'<button type="button" data-remove>Remove cover photo</button>':'')+'</fieldset></form>';
    const q=s=>dialog.querySelector(s);
    q('h2').textContent=cover?'Cover photo':'Profile logo';
    q('.vh-caption').textContent=cover?'Choose a wide photo for Field Manager and GameTime.':'Your logo appears on your community page, posts and replies.';
    const canvas=q('canvas'), input=q('[type=file]'), slider=q('[type=range]'), submit=q('[type=submit]'), error=q('[role=alert]');
    const fieldset=q('fieldset');
    if(!cover)canvas.className='vh-round';
    let image=null, selection=0, saving=false;
    const dispose=()=>{selection++;image=null;dialog.remove()};
    dialog.onclose=()=>{signal.removeEventListener('abort',dispose);dispose()};
    signal.addEventListener('abort',dispose,{once:true});
    dialog.oncancel=e=>{if(saving)e.preventDefault()};
    q('[data-cancel]').onclick=()=>dialog.close();
    function preview(){
      const w=image.naturalWidth, h=image.naturalHeight;
      const scale=cover?Math.max(1600/w,500/h):Math.min(1,1000/w,1000/h);
      canvas.width=cover?1600:Math.max(1,Math.round(w*scale));
      canvas.height=cover?500:Math.max(1,Math.round(h*scale));
      const ctx=canvas.getContext('2d');
      const pos=Number(slider.value)/100;
      ctx.drawImage(image,(canvas.width-w*scale)*pos,(canvas.height-h*scale)*pos,w*scale,h*scale);
      canvas.hidden=false;
      q('.vh-position').hidden=!cover || Math.abs(w/h - 3.2)<.01;
    }
    slider.oninput=()=>{if(image)preview()};
    input.onchange=async()=>{
      const file=input.files[0], attempt=++selection;
      error.textContent='';submit.disabled=true;canvas.hidden=true;q('.vh-position').hidden=true;image=null;
      if(!file)return;
      if(!/^image\/(jpeg|png|webp|heic|heif)$/i.test(file.type) || file.size>24*1024*1024){
        error.textContent='Choose a JPG, PNG, WebP or supported iPhone photo up to 24 MB.';return;
      }
      const temp=URL.createObjectURL(file);
      try {
        const source=new Image();
        source.src=temp;await source.decode();
        if(signal.aborted || attempt!==selection)return;
        image=source;slider.value='50';preview();submit.disabled=false;
      }catch { if(attempt===selection)error.textContent='Could not open this photo. Try a JPG or PNG.'; }
      finally{URL.revokeObjectURL(temp)}
    };
    async function save(remove){
      if(saving || (!image&&!remove) || signal.aborted)return;
      saving=true;fieldset.disabled=true;error.textContent='';submit.textContent='Saving…';
      try{
        const form=new FormData();
        if(remove)form.set('action','remove');
        else {
          const blob=await new Promise(resolve=>canvas.toBlob(resolve,cover?'image/jpeg':'image/png',.92));
          if(!blob || blob.size>4*1024*1024)throw Error('Try a smaller photo.');
          form.set('file',blob,cover?'cover.jpg':'logo.png');
        }
        if(signal.aborted)return;
        const result=await request('/api/game-time/field-'+kind+'/'+encodeURIComponent(fieldId),signal,form);
        if(signal.aborted)return;
        dialog.close();done(result,remove);
      }catch(e){error.textContent=e.message;}
      finally{saving=false;fieldset.disabled=false;submit.textContent='Save '+label}
    }
    q('form').onsubmit=e=>{e.preventDefault();void save(false)};
    const remove=q('[data-remove]');
    if(remove)remove.onclick=()=>{
      if(remove.dataset.confirm)return void save(true);
      remove.dataset.confirm='yes';remove.textContent='Confirm removal';
      q('.vh-caption').textContent='The original background will replace your cover. Your logo will stay.';
    };
    document.body.append(dialog);dialog.showModal();
  }

  window.createVenueHome=(fieldId,name,panel,openPoll,league=false)=>{
    const abort=new AbortController(), signal=abort.signal;
    const banner=document.createElement('section'), compose=document.createElement('div');
    banner.className='vh-profile';
    banner.innerHTML='<div class="vh-picture"><img class="vh-cover" hidden alt="">'+
      '<button type="button" class="vh-camera" data-photo="cover" aria-label="Edit cover photo">'+icon('camera')+'<span>Cover</span></button>'+
      '<div class="vh-id"><button type="button" data-photo="logo" class="vh-avatar" aria-label="Edit profile logo"><span class="vh-logo"></span><i>'+icon('camera')+'</i></button>'+
      '<div><h1><span></span>'+icon('check')+'</h1><div class="vh-town"></div></div></div></div>'+
      (league?
      '<div class="vh-stats"><button type="button" data-switch="players" aria-expanded="false"><b>–</b>Players</button>'+
      '<button type="button" data-switch="teams" aria-expanded="false"><b>–</b>Teams</button>'+
      '<button type="button" data-switch="upcoming"><b>–</b>Upcoming</button></div>'+
      '<div hidden class="vh-followers">Players and teams registered for current and upcoming league events. Each GameTime ID counts once.</div>':
      '<div class="vh-stats"><button type="button" data-switch="players" aria-expanded="false"><b>–</b>Players following</button>'+
      '<button type="button" data-switch="teams" disabled><b>–</b>Teams here</button>'+
      '<button type="button" data-switch="upcoming" disabled><b>–</b>Upcoming</button></div>'+
      '<div hidden class="vh-followers">Players who follow this venue on GameTime. Team affiliations are counted separately.</div>')+
      '<div class="vh-notice" role="status"></div>';
    compose.className='vh-compose';
    compose.hidden=true;
    compose.innerHTML='<button type="button" class="vh-prompt" data-write="post"><span class="vh-logo"></span><span></span></button>'+
      '<div>'+(league?['post','event']:['post','poll','event']).map(key=>'<button type="button" data-write="'+key+'">'+icon(key)+key[0].toUpperCase()+key.slice(1)+'</button>').join('')+'</div>';
    const q=s=>banner.querySelector(s);
    const path=encodeURIComponent(fieldId);
    const images=banner.querySelectorAll('[data-photo]');
    images.forEach(button=>button.disabled=true);
    const cover=q('.vh-cover'), notice=q('.vh-notice');
    const initials=name.trim().split(/\s+/).map(v=>v[0]).slice(0,2).join('').toUpperCase();
    q('h1 span').textContent=name;
    compose.querySelector('.vh-prompt span:last-child').textContent=(league?'Share an update from ':'What’s happening at ')+name+(league?'…':'?');
    let home, info={}, requestIndex=0, brandRevision=0;
    function logo(url){
      for(const slot of [q('.vh-logo'),compose.querySelector('.vh-logo')]){
        slot.textContent=initials;
        if(!url)continue;
        const img=new Image();img.alt='';img.onerror=()=>img.remove();
        img.src=url;slot.append(img);
      }
    }
    function paint(){
      const src=info.coverUrl || info.defaultCover;
      cover.hidden=!src;
      if(src){cover.src=src;cover.classList.toggle('is-preset',!info.coverUrl)}
      q('.vh-town').textContent=league?'League':[info.city,info.state].filter(Boolean).join(', ');
      logo(info.logoUrl);
    }
    function stat(key,n,suffix=''){
      q('[data-switch='+key+'] b').textContent=Number.isFinite(n)?n.toLocaleString()+suffix:'–';
    }
    async function load(){
      const turn=++requestIndex, before=brandRevision;
      notice.replaceChildren();
      const failed=()=>{
        if(signal.aborted || turn!==requestIndex || notice.querySelector('button'))return;
        const retry=document.createElement('button');
        retry.type='button';retry.textContent='Retry';retry.onclick=load;
        notice.replaceChildren('Some page details are unavailable. ',retry);
      };
      if(!league)request('/api/game-time/field-community/'+path+'/activity?section=upcoming',signal).then(data=>{
        if(signal.aborted || turn!==requestIndex)return;
        if(!Array.isArray(data.upcoming) || data.unavailableSources?.length){failed();return}
        stat('upcoming',data.upcoming.length,data.upcoming.length===80?'+':'');
      }).catch(failed);
      try{
        const result=await request('/api/game-time/field-home/'+path,signal);
        if(signal.aborted || turn!==requestIndex)return;
        if(result.id!==fieldId || !!result.isLeague!==league)throw Error('Workspace changed.');
        info=before===brandRevision ? result : {...result,coverUrl:info.coverUrl,logoUrl:info.logoUrl};
        images.forEach(button=>button.disabled=false);
        paint();stat('players',info.players);stat('teams',info.teams);
        if(info.players==null || info.teams==null)failed();
      } catch {failed()}
    }
    cover.onerror=()=>{cover.hidden=true};
    banner.onclick=e=>{
      const photo=e.target.closest('[data-photo]')?.dataset.photo;
      if(photo){
        photoEditor(photo,fieldId,signal,info.coverUrl,(result,removed)=>{
          brandRevision++;
          if(photo==='logo')info.logoUrl=league?result.logoUrl:result.logoUrl+'?v='+encodeURIComponent(result.updatedAt);
          else info.coverUrl=result.coverUrl;
          paint();
          notice.textContent=removed?'Cover removed.':photo==='logo'?'Profile logo saved.':'Cover photo saved.';
          document.dispatchEvent(new CustomEvent('venue-brand-updated',{detail:fieldId}));
        });
        return;
      }
      const target=e.target.closest('[data-switch]'), action=target?.dataset.switch;
      if(league && action==='upcoming'){
        home.querySelector('.vh-plan [data-route]:not([data-booking-request])')?.click();
      }else if(action==='players' || (league && action==='teams')){
        const note=q('.vh-followers');note.hidden=!note.hidden;
        for(const button of banner.querySelectorAll('[aria-expanded]'))button.setAttribute('aria-expanded',String(!note.hidden));
      }else if(action){
        const tab=panel.querySelector('#gt-field-tab-'+action);
        if(tab?.getAttribute('aria-selected')==='true')panel.querySelector('#gt-field-tab-community')?.click();
        else tab?.click();
      }
    };
    compose.onclick=e=>{
      const action=e.target.closest('[data-write]')?.dataset.write;
      if(!panel.querySelector('.gt-social-prompt'))return;
      if(action==='post')panel.querySelector('.gt-social-prompt').click();
      if(action==='poll')openPoll();
      if(action==='event')window.dispatchEvent(new Event('venue-compose-event'));
    };
    logo();void load();
    return {
      attach(node) {
        if(node===home)return;
        home=node;
        if(league)stat('upcoming',node.dataset.upcomingCount===''?null:Number(node.dataset.upcomingCount));
        home.querySelector('.vh-back').onclick=()=>panel.querySelector('#gt-field-tab-community')?.click();
        node.querySelector('[data-home-banner]').append(banner);
        node.querySelector('[data-home-composer]').append(compose);
      },
      syncFeed(){
        const tab=panel.querySelector('[role=tab][aria-selected=true]')?.id.replace('gt-field-tab-','');
        const heading=home.querySelector('.vh-community h2');
        const title=tab==='teams'?'Teams here':tab==='upcoming'?'Upcoming':'Community';
        if(heading.textContent!==title)heading.textContent=title;
        home.querySelector('.vh-back').hidden=!tab || tab==='community';
        compose.hidden=!panel.querySelector('.gt-social-prompt');
        if(league)return;
        home.querySelector('.vh-community [data-route]').hidden=!!tab && tab!=='community';
        for(const name of ['teams','upcoming']){
          const button=q('[data-switch='+name+']');
          button.disabled=!tab;
          button.setAttribute('aria-pressed',String(name===tab));
        }
      },
      destroy(){abort.abort()}
    };
  };
})();
