import {showAccessLoading} from './access-loading.js';
// Shared, dependency-free signing screen used by web and both applications.
/** @param {HTMLElement} root
 * @param {{request:Function,onAccepted:Function,onDeclined?:Function,onStateChange?:(state:{loading:boolean,error:string})=>void,product?:string,guardianToken?:string,review?:boolean}} options */
export function mountNdaGate(root, {request,onAccepted,onDeclined,onStateChange=undefined,product='game-time',guardianToken='',review=false}) {
 const originalClass=root.className;
 let alive=true,busy=false,status=null,guardianMode=Boolean(guardianToken),message='';
 const el=(tag,text,attrs={})=>{const n=document.createElement(tag);if(text)n.textContent=text;Object.assign(n,attrs);return n;};
 const button=(text,run)=>{const n=el('button',text,{type:'button'});n.addEventListener('click',run);return n;};
 const api=(suffix='',body)=>request('/api/game-time/player/nda'+suffix,body===undefined?{method:'GET'}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 function error(e){if(!alive)return;message=e?.message||'Unable to connect. Please try again.';busy=false;render();}
 function legal(documentText){const article=el('article','',{className:'pbn-nda-document',tabIndex:0});article.setAttribute('aria-label','Complete non-disclosure agreement');for(const line of documentText.split('\n')){if(!line.trim())continue;const heading=/^(#{1,3})\s+/.exec(line);const n=el(heading?'h3':'p',line.replace(/^#{1,3}\s+/,'').replaceAll('**',''));article.append(n);}return article;}
 function render(){
  if(!alive)return;
  if(!status){root.className=originalClass;showAccessLoading(root,{product,message:'Checking your account…',progress:.26,error:busy?'':message,retry:!busy,decline:!busy&&Boolean(onDeclined)},()=>void load(),onDeclined);return;}
  root.replaceChildren();root.className='pbn-nda';
  const style=el('style',`@font-face{font-family:"PBN NDA Display";src:url('/nda-brand/display.ttf') format('truetype');font-style:normal;font-weight:700;font-display:swap}
@font-face{font-family:"PBN NDA Body";src:url('/nda-brand/body.ttf') format('truetype');font-style:normal;font-weight:400 700;font-display:swap}
.pbn-nda{position:relative;min-height:100%;box-sizing:border-box;background:radial-gradient(ellipse at 50% 0,rgba(38,120,255,.12),transparent 50%),#091522;color:#e9f2ff;font-family:var(--font-body,"PBN NDA Body"),system-ui,sans-serif;font-size:16px;line-height:1.5;padding:max(24px,env(safe-area-inset-top)) 20px max(32px,env(safe-area-inset-bottom));overflow:auto;isolation:isolate;color-scheme:dark}
.pbn-nda *{box-sizing:border-box}
.pbn-nda section{max-width:780px;margin:auto}
.pbn-nda .pbn-nda-brand{padding:0 0 20px;margin:0 0 24px;border-bottom:1px solid rgba(119,244,226,.22)}
.pbn-nda .pbn-nda-brand img{display:block;width:240px;height:89px;max-width:100%;object-fit:cover;object-position:center}
.pbn-nda h1,.pbn-nda h2,.pbn-nda article h3{font-family:var(--font-display,"PBN NDA Display"),"Arial Narrow",sans-serif}
.pbn-nda h1{font-size:clamp(44px,10vw,64px);font-weight:900;line-height:1;letter-spacing:.02em;color:#fff;margin:12px 0 20px}
.pbn-nda .legal-warning{font-size:18px;font-weight:700;line-height:1.5;color:#e9f2ff}
.pbn-nda h2{font-size:26px;font-weight:700;letter-spacing:.02em}
.pbn-nda .eyebrow{color:#59d8ff;letter-spacing:.14em;font-size:12px;font-weight:700}
.pbn-nda p{margin:12px 0}
.pbn-nda .muted{color:#a9bfd8}
.pbn-nda article{max-height:44vh;max-height:44dvh;min-height:200px;overflow:auto;background:linear-gradient(160deg,rgba(21,40,60,.96),rgba(13,27,42,.96));border:1px solid rgba(119,244,226,.22);border-radius:16px;padding:20px;margin:22px 0;white-space:normal;overscroll-behavior:contain;scrollbar-color:#476d85 #0c1c2d}
.pbn-nda article h3{font-size:22px;font-weight:700;line-height:1.2;letter-spacing:.02em;margin:20px 0 8px}
.pbn-nda article p{font-size:16px;line-height:1.65}
.pbn-nda label{display:block;margin:15px 0}
.pbn-nda input:not([type=checkbox]){display:block;width:100%;padding:14px;margin-top:7px;color:#e9f2ff;background:#07121c;border:1px solid rgba(255,255,255,.25);border-radius:12px;font:inherit}
.pbn-nda input[type=checkbox]{width:20px;height:20px;vertical-align:middle;margin:0 10px 3px 0;accent-color:#1de2d2}
.pbn-nda button,.pbn-nda a{font:inherit}
.pbn-nda button{cursor:pointer;border:1px solid rgba(89,216,255,.32);border-radius:12px;padding:13px 17px;margin:6px 10px 6px 0;color:#e9f2ff;background:rgba(12,28,45,.62);min-height:46px;font-weight:700;transition:border-color 140ms ease,background-color 140ms ease}
.pbn-nda button:hover{border-color:rgba(89,216,255,.58);background:rgba(16,42,64,.8)}
.pbn-nda button[type=submit]{border-color:transparent;background:linear-gradient(120deg,#2678ff,#1de2d2);color:#001722;font-weight:900}
.pbn-nda button[type=submit]:hover{box-shadow:0 8px 24px rgba(27,174,255,.2)}
.pbn-nda button:disabled{opacity:.5;cursor:wait}
.pbn-nda :focus-visible{outline:3px solid #59d8ff;outline-offset:3px}
.pbn-nda .notice{padding:14px;border-left:3px solid #59d8ff;background:rgba(37,81,130,.22);color:#d8f8ff}
.pbn-nda .error{color:#ffb9c0}
.pbn-nda .receipt{overflow-wrap:anywhere}
.pbn-nda a{color:#59d8ff;text-decoration:underline;text-underline-offset:3px}
@media(max-width:480px){.pbn-nda .pbn-nda-brand img{width:210px;height:78px}.pbn-nda article{padding:16px}}`);
  root.append(style);const section=el('section');root.append(section);
  const brand=el('header',null,{className:'pbn-nda-brand'});
  brand.append(el('img',null,{src:'/nda-brand/game-time-logo.png',alt:'PBN Game Time',width:1080,height:1023,decoding:'async'}));
  section.append(brand);section.append(el('p','IMPORTANT LEGAL DOCUMENT',{className:'eyebrow'}),el('h1',status?.receipt?'YOUR SIGNED NDA':'THIS IS AN NDA'));
  const alert=el('p',message,{className:'error',role:'alert'});section.append(alert);
  if(!status){section.append(el('p',busy?'Loading your agreement…':'We need a connection to verify your agreement.'),button('Try again',load));if(onDeclined)section.append(button('Sign out',onDeclined));return;}
  const receipt=status.receipt;
  if(receipt){
   section.append(el('h2','Your signed agreement'),el('p',`${receipt.signerName} • ${receipt.capacity==='GUARDIAN'?'Parent / legal guardian':'Adult recipient'}`),el('p',`Signed ${new Date(receipt.signedAt).toLocaleString()} • Version ${receipt.version}`),el('p',`Account: ${receipt.accountEmail}`,{className:'receipt'}),legal(receipt.document));
   const copy=JSON.stringify(receipt,null,2);
   section.append(button('Copy signed agreement',async()=>{try{await navigator.clipboard.writeText(copy);message='Signed copy copied.';render();}catch{const area=el('textarea',null,{value:copy,readOnly:true,rows:8});section.append(area);area.focus();area.select();}}));
   if(!guardianToken)section.append(button('Continue to Game Time',()=>onAccepted(receipt)));
   else section.append(el('p','The account can now return to Game Time or Field Manager and select “Check signing status.”'));
   return;
  }
  section.append(el('p','By signing, you are entering a legally binding non-disclosure agreement with GRT Paintball LLC d/b/a Paintball Broadcast Network. Read the full NDA before signing.',{className:'legal-warning'}));
  section.append(el('p','Read and sign this NDA to access PBN Game Time and Game Time Field Manager. One signature covers both apps and the website.',{className:'muted'}));
  section.append(el('p','A breach can result in a permanent ban from PBN subscription services and legal action, as set out in the agreement.',{className:'notice'}));
  if(guardianToken)section.append(el('p',`Signing as parent or legal guardian for ${status.accountEmail}. Email confirmed by this private link: ${status.guardianEmail}.`));
  section.append(legal(status.document));
  const form=el('form');section.append(form);
  if(status.guardianRequired&&!guardianToken)guardianMode=true;
  if(guardianMode&&!guardianToken){
   form.append(el('h2','Parent or legal guardian required'),el('p','Send a private signing link to your parent or legal guardian. They must open the email, read the agreement and sign for this account.'));
   const email=el('input',null,{type:'email',required:true,autoComplete:'email',placeholder:'Parent or guardian email'}),label=el('label','Parent or guardian email');label.append(email);form.append(label);
   form.append(el('button',busy?'Sending…':'Email guardian signing link',{type:'submit',disabled:busy}));
   form.onsubmit=async e=>{e.preventDefault();if(busy)return;busy=true;try{await api('/guardian-invite',{email:email.value});message='Email sent. Ask your guardian to open the private signing link.';busy=false;render();}catch(e){error(e);}};
   section.append(button('Check signing status',load));
   if(!status.guardianRequired)section.append(button('I am signing as an adult',()=>{guardianMode=false;message='';render();}));
  }else{
   const name=el('input',null,{type:'text',required:true,minLength:3,maxLength:160,autoComplete:'name'}),label=el('label','Full legal name');label.append(name);form.append(label);
   const check=(text)=>{const c=el('input',null,{type:'checkbox',required:true});const l=el('label');l.append(c,document.createTextNode(text));form.append(l);return c;};
   const majority=check('I have reached the age of legal majority where I live.');
   const guardian=guardianToken?check('I am the parent or legal guardian of the user named above and have authority to sign in this capacity.'):null;
   const accepted=check(status.acknowledgement);
   form.append(el('button',busy?'Saving signature…':'Sign NDA & Continue',{type:'submit',disabled:busy}));
   form.onsubmit=async e=>{e.preventDefault();if(busy)return;busy=true;form.querySelector('button').disabled=true;try{const data=await api(guardianToken?'/guardian':'',{name:name.value,version:status.version,hash:status.hash,accepted:accepted.checked,majority:majority.checked,guardian:guardian?.checked??false,...(guardianToken?{token:guardianToken}:{})});status={...status,receipt:data.receipt};message='Your signature has been saved.';busy=false;render();}catch(e){if(e.code==='NDA_VERSION_CHANGED'){status=null;message=e.message;await load();}else error(e);}};
   if(!guardianToken)section.append(button('I need a parent or guardian to sign',()=>{guardianMode=true;message='';render();}));
  }
  if(onDeclined)section.append(button('Decline & sign out',onDeclined));
  const help=el('a','Account support',{href:'mailto:team@pbnetwork.tv',target:'_blank',rel:'noopener noreferrer'});section.append(help);
 }
 async function load(){busy=true;status=null;message='';onStateChange?.({loading:true,error:''});render();try{const data=await api(guardianToken?'/guardian':'',guardianToken?{action:'READ',token:guardianToken}:undefined);if(!alive)return;if(!data||!Object.prototype.hasOwnProperty.call(data,'receipt')||!data.receipt&&(!data.version||!data.hash||!data.document||!data.acknowledgement))throw Error('Your account access could not be verified. Please try again.');status=data;busy=false;if(data.receipt&&!review&&!guardianToken){onAccepted(data.receipt);return;}render();onStateChange?.({loading:false,error:''});}catch(e){if(!alive)return;onStateChange?.({loading:false,error:e?.message||'Unable to check your agreement.'});error(e);}}
 void load();return ()=>{alive=false;root.replaceChildren();root.className=originalClass;};
}

