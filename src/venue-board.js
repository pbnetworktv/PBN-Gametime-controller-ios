/* Owner board inside the existing Field Manager shell. Its primary navigation,
   field picker, verification flow and event workspaces keep their own routing. */
(() => {
  const root = document.getElementById('app');
  const tabs = ['Community', 'Teams', 'Upcoming'];
  const escape = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const attr = escape;
  const image = (src, label = '') => src ? '<img loading="lazy" src="' + attr(src) + '" alt="' + attr(label) + '">' : '';
  const btn = (action,label,extra='') => '<button type="button" data-board="' + action + '" ' + extra + '>' + label + '</button>';
  const flyer = id => id ? '/api/fields/flyer/' + encodeURIComponent(id) : '';
  const json = async (url, body) => {
    const init = {credentials:'same-origin',cache:'no-store'};
    if (body) Object.assign(init, {method:'POST',body:body instanceof FormData ? body : JSON.stringify(body),
      headers:body instanceof FormData ? {} : {'Content-Type':'application/json'}});
    const response = await fetch(url,init);
    const result = await response.json();
    if (!response.ok) throw Error(result.error || 'Could not load the venue board.');
    return result.data;
  };

  let mounted;
  function clear(){if(mounted){mounted.home?.destroy();mounted.api.unmount();mounted.panel.remove();mounted=null;}}
  function mount(){
    const selected=root.querySelector('.fm-field-cards [aria-pressed=true]');
    const home=root.querySelector('[data-venue-home]');
    const workspace=home || selected?.closest('.fm-workspace');
    const slot=workspace?.querySelector('[data-community-feed-slot]');
    if(!slot){clear();return;}
    const fieldId=home?.dataset.venueHome || selected.dataset.fieldId;
    const league=home?.dataset.workspaceType==='LEAGUE';
    const key=home ? 'home:'+home.dataset.homeGeneration+':'+home.dataset.workspaceType+':'+fieldId : 'board:'+fieldId;
    if(mounted?.key!==key)clear();
    if(!mounted){
      mounted=create(fieldId,false,league);
      mounted.key=key;
      if(home)mounted.home=window.createVenueHome(fieldId, home.dataset.venueName, mounted.panel, mounted.pollForm, league);
    }
    if(home)mounted.home.attach(home);
    const {panel,api}=mounted;
    if(panel.parentNode!==slot){slot.append(panel);for(const sheet of panel.querySelectorAll('dialog.gt-new-post, dialog.fm-poll-sheet:has(form)')){if(!sheet.matches(':modal')){if(sheet.open)sheet.close();sheet.showModal();}}}
    mounted.home?.syncFeed();
    const tab=root.querySelector('.app-shell')?.dataset.tourTab?.toLowerCase();
    if(tab!==mounted.tab){mounted.tab=tab;api.render(mounted.revision,tab);}
  }
  function create(fieldId, managementOnly=false, league=false){
    const panel=document.createElement('section');
    panel.className='fm-board fm-shared-feed';panel.dataset.fieldId=fieldId;
    const host=document.createElement('div'),content=document.createElement('dialog'),status=document.createElement('p');
    content.className='fm-poll-sheet';status.setAttribute('role','status');panel.append(host,content,status);
    const say=text=>{const msg=content.open?content.querySelector('[role=alert]'):status;if(msg)msg.textContent=text;};
    const api=managementOnly?null:window.mountManagerCommunity(host,fieldId,league?undefined:()=>pollForm());
    const handle={panel,api,fieldId,revision:0,tab:undefined,pollForm};
    const refresh=()=>{api?.render(++handle.revision,handle.tab);void window.refreshManagerPosts?.();};
    content.addEventListener('close',()=>{if(!content.open)content.replaceChildren();});
    const closePoll=()=>{content.close();content.replaceChildren();};
    function pollForm(post) {
      content.hidden=false;
      const form=document.createElement('form');
      form.className='fm-board-editor';
      const locked=post && post.state!=='DRAFT';
      const stamp=new Date(post?.endsAt || Date.now()+7*86400000);
      const local=new Date(stamp.getTime()-stamp.getTimezoneOffset()*60000).toISOString().slice(0,16);
      form.innerHTML='<h3>'+ (post?'Edit poll':'Create a poll')+'</h3><fieldset><label>Question<input name="question" maxlength="160" required></label><label>Details (optional)<textarea name="description" maxlength="4000"></textarea></label><label>Poll image (optional)<input type="file" name="cover" accept="image/jpeg,image/png,image/webp"></label>'+image(flyer(post?.flyerId))+'<div data-options></div>'+
        (locked?'':btn('add-option','Add option'))+'<label>Voting ends<input type="datetime-local" name="end" required></label><div class="fm-board-actions">'+btn('cancel','Cancel')+(locked?'':'<button value="DRAFT">Save draft</button>')+'<button class="primary" value="PUBLISHED">'+(locked?'Save changes':'Publish poll')+'</button></div></fieldset>';
      const list=form.querySelector('[data-options]');
      function option(o={}) {
        const row=document.createElement('div'); row.className='fm-option-editor';row.dataset.imageId=o.imageId||'';
        row.innerHTML='<label>Option '+(list.children.length+1)+'<input type="text" required maxlength="80"></label>'+
          (locked?'':'<label>Option image (optional)<input type="file" accept="image/png,image/jpeg,image/webp"></label>')+
          (o.imageId?image(flyer(o.imageId),o.label):'');
        const label=row.querySelector('input');label.value=o.label||'';label.readOnly=!!locked;
        list.append(row);
      }
      (post?.pollOptions||[{},{}]).forEach(option);
      form.elements.question.value=post?.title||'';form.elements.description.value=post?.body||'';form.elements.end.value=local;
      const msg=document.createElement('p');msg.setAttribute('role','alert');form.append(msg);
      content.replaceChildren(form);content.showModal();form.elements.question.focus();
      form.onclick=e=>{const action=e.target.closest('[data-board]')?.dataset.board;
        if(action==='cancel')closePoll();
        if(action==='add-option' && list.children.length<6){option();if(list.children.length===6)e.target.disabled=true;}
      };
      form.onsubmit=async e=>{
        e.preventDefault();
        const state=e.submitter.value,endsAt=new Date(form.elements.end.value);
        if(endsAt<=new Date()){say('Choose a future voting deadline.');return;}
        const rows=Array.from(list.children);
        const labels=rows.map(r=>r.querySelector('[type=text]').value.trim());
        if(new Set(labels.map(s=>s.toLowerCase())).size!==rows.length||labels.some(s=>!s)){say('Give every option a distinct label.');return;}
        form.querySelector('fieldset').disabled=true;
        try {
          const options=[];
          const cover=form.elements.cover;
          if(cover.files[0]){cover.dataset.id=await window.uploadVenuePhoto(fieldId,cover.files[0]);cover.value='';}
          for(const [i,row] of rows.entries()){
            const input=row.querySelector('[type=file]'), file=input?.files[0];
            if(file){
              if(file.size>3*1024*1024) throw Error('Each option image must be 3 MB or smaller.');
              const upload=new FormData();upload.set('fieldId',fieldId);upload.set('file',file);
              row.dataset.imageId=(await json('/api/fields/flyer',upload)).id;input.value='';
            }
            options.push({label:labels[i],imageId:row.dataset.imageId||null});
          }
          await json('/api/fields/hub',{action:'SAVE_POST',kind:'UPDATE',state,fieldId,
            title:form.elements.question.value,body:form.elements.description.value,endsAt:endsAt.toISOString(),pollOptions:options,flyerId:cover.dataset.id||post?.flyerId||null,
            ...(post?{id:post.id,version:post.version}:{})});
          closePoll(); refresh();say(state==='DRAFT'?'Poll draft saved.':'Poll published on GameTime.');
        } catch(error){say(error.message);}
        finally{form.querySelector('fieldset').disabled=false;}
      };
    }

    api?.render(0);
    return handle;
  }
  document.addEventListener('venue-brand-updated',e=>{if(mounted?.fieldId===e.detail)mounted.api.render(++mounted.revision,mounted.tab);});
  root.addEventListener('click',e=>{
    const edit=e.target.closest('[data-post-management] [data-fm-action=edit]');
    if(!edit)return;
    // The regular editor handles updates. Polls retain their option editor.
    const post=window.managerBoardPosts?.().find(row=>row.id===edit.dataset.postId);
    if(!post?.pollOptions?.length)return;
    const management=edit.closest('[data-post-management]');
    if(post.fieldId!==management.dataset.postManagement)return;
    e.preventDefault();e.stopImmediatePropagation();
    const editor=create(post.fieldId,true);
    management.append(editor.panel);
    editor.panel.querySelector('dialog').addEventListener('close',()=>editor.panel.remove(),{once:true});
    editor.pollForm(post);
  },true);
  if(root){new MutationObserver(mount).observe(root,{childList:true,subtree:true});mount();}
})();
