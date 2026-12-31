import {createTowelHold} from './towel-hold.js';
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const clock=ms=>{const seconds=Math.max(0,Math.ceil((Number(ms)||0)/1000));return Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');};
export function mountFieldScreen({root=document.getElementById('fieldScreen'),fetcher=fetch,win=window}={}){
  const params=new URLSearchParams(win.location.hash.slice(1)),eventId=params.get('event'),token=params.get('key');
  let board=null,receivedAt=0,serverOffset=0,closed=false,pollTimer=null,refreshTimer=null,pending=null,pendingSince=0,holding=false,control='TOWEL';
  if(!eventId||!token){root.innerHTML='<h1>Open your field connection link</h1><p>Ask the game operator for a pit display or team towel link.</p>';return ()=>{};}
  root.innerHTML='<header><div class="brand"><span>PBN</span> GAMETIME</div><span id="connection" role="status">Connecting…</span><button id="fullscreen" type="button">Full screen</button></header><h1 id="eventName"></h1><div id="phase"></div><strong id="gameClock">—</strong><div id="breakClock"></div><div id="scoreboard"></div><div id="next"></div><p id="notice" role="status"></p><section id="towelArea" hidden><div id="countdown" aria-live="polite"></div><button id="towel" type="button" disabled>HOLD TO TOWEL</button><button id="timeout" type="button" disabled>HOLD FOR TEAM TIMEOUT</button><p id="timeoutAllowance"></p><p>Hold for 4 seconds. Releasing resets the countdown. Your team only. Timeouts are available between points.</p></section>';
  const $=id=>root.querySelector('#'+id),button=$('towel'),timeoutButton=$('timeout');
  const notice=text=>{$('notice').textContent=text;};
  async function request(body){
    const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),2500);
    try{
      const response=await fetcher('/api/game-time/field-device/'+encodeURIComponent(eventId),{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,...body?{'Content-Type':'application/json'}:{}},body:body?JSON.stringify(body):undefined,cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:abort.signal});
      const result=await response.json();if(!response.ok)throw Object.assign(new Error(result.error||'Field connection unavailable.'),{status:response.status});return result.data;
    }finally{clearTimeout(timer);}
  }
  const hold=createTowelHold({
    begin:()=>{if(!(control==='TIMEOUT'?board?.canTimeout:board?.canTowel)||Date.now()-receivedAt>2500||pending)throw Error('Wait for a live connection.');return request({action:'BEGIN',control,pointKey:board.pointKey});},
    commit:holdId=>request({action:'COMMIT',holdId}),cancel:holdId=>request({action:'CANCEL',holdId}),
    onChange:value=>{
      holding=value.holding;win.document.body.classList.toggle('holding',holding);win.document.body.classList.toggle('timeout-hold',holding&&control==='TIMEOUT');
      $('countdown').textContent=holding?(value.connecting?'CONNECTING…':(control==='TIMEOUT'?'TIMEOUT IN ':'TOWELING IN ')+value.remaining+'…'):'';
      if(value.sending){button.disabled=true;timeoutButton.disabled=true;notice(control==='TIMEOUT'?'Sending timeout…':'Sending towel…');}
      else if(value.sent){pending=value.requestId;pendingSince=Date.now();notice(control==='TIMEOUT'?'Timeout sent. Waiting for the operator.':'Towel sent. Waiting for the operator to stop play.');}
      else if(holding)notice('Release to cancel.');
      else if(!pending){notice('Hold the desired control for four full seconds.');button.disabled=!board?.canTowel;timeoutButton.disabled=!board?.canTimeout;}
    },onError:error=>{notice(error.message+' Call the referee if needed.');button.disabled=true;timeoutButton.disabled=true;}
  });
  const release=()=>hold.release();
  for(const [target,type] of [[button,'TOWEL'],[timeoutButton,'TIMEOUT']]){
    target.addEventListener('pointerdown',event=>{
      if((event.button!==undefined&&event.button!==0)||target.disabled||hold.active||pending)return;
      event.preventDefault();control=type;target.setPointerCapture?.(event.pointerId);void hold.start();
    });
    for(const name of ['pointerup','pointercancel','lostpointercapture','pointerleave'])target.addEventListener(name,release);
    target.addEventListener('pointermove',event=>{if(type!==control)return;const r=target.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)release();});
    target.addEventListener('contextmenu',event=>event.preventDefault());
    target.addEventListener('keydown',event=>{if([' ','Enter'].includes(event.key)){event.preventDefault();if(!event.repeat&&!target.disabled&&!hold.active&&!pending){control=type;void hold.start();}}});
    target.addEventListener('keyup',event=>{if([' ','Enter'].includes(event.key))release();});
    target.addEventListener('blur',release);
  }
  win.addEventListener('blur',release);win.addEventListener('offline',release);
  const visibility=()=>{if(win.document.hidden)release();};win.document.addEventListener('visibilitychange',visibility);
  let wakeLock;
  $('fullscreen').onclick=async()=>{try{await root.requestFullscreen?.();wakeLock=await win.navigator.wakeLock?.request('screen');}catch{} };
  function refresh(){
    if(!board)return;
    const stale=Date.now()-receivedAt>2500,connected=board.online&&!stale;
    $('connection').textContent=connected?'Connected to operator':'Operator disconnected — call the referee';
    if(!connected&&holding)release();
    if(!holding){button.disabled=!connected||!board.canTowel||!!pending||hold.active;timeoutButton.disabled=!connected||!board.canTimeout||!!pending||hold.active;}
    let game=board.gameMs,brk=board.breakMs;
    if(board.anchor){const asOf=connected?Date.now()+serverOffset:Math.min(Date.now()+serverOffset,board.operatorAt||board.serverNow);const ms=Math.max(0,board.anchor.startingMs-Math.max(0,asOf-board.anchor.startedAt));if(board.anchor.kind==='game')game=ms;else brk=ms;}
    $('gameClock').textContent=board.raceTo?'RACE TO '+board.raceTo:clock(game);
    $('breakClock').textContent='BREAK '+clock(brk);
    if(pending&&(board.lastTowel?.id===pending||board.lastTimeout?.id===pending)){notice(control==='TIMEOUT'?'TIMEOUT CONFIRMED — break extended.':'TOWEL CONFIRMED — referee decides the point.');pending=null;}
    else if(pending&&Date.now()-pendingSince>5500){pending=null;notice('Request not confirmed. Call the referee.');}
  }
  // Estimate the server clock at the midpoint of the fastest recent poll.
  // Never let a slow reply move a running clock backward by the full latency.
  const samples = [];
  function clockOffset(sent, received, server) {
    if (!Number.isFinite(server)) return 0;
    const delay = Math.max(0, received - sent);
    const offset = server - received + Math.min(delay / 2, 250);
    if (samples.length && (received - samples.at(-1).at > 5000 ||
        Math.abs(samples.at(-1).offset - offset) > 3000)) samples.length = 0;
    samples.push({at:received, delay, offset});
    if (samples.length > 5) samples.shift();
    return samples.reduce((a,b) => a.delay < b.delay ? a : b).offset;
  }
  async function poll(){
    const sentAt = Date.now();
    try{
      const next=await request();if(closed)return;
      if(board&&(next.pointKey!==board.pointKey||!(control==='TIMEOUT'?next.canTimeout:next.canTowel))&&holding)release();
      board=next;receivedAt=Date.now();serverOffset=clockOffset(sentAt,receivedAt,next.serverNow);
      win.document.body.classList.toggle('phone',board.role==='TOWEL');$('towelArea').hidden=board.role!=='TOWEL';
      $('eventName').textContent=board.eventName;$('phase').textContent=board.phase.replaceAll('_',' ');
      $('scoreboard').innerHTML=board.active?[board.active.left,board.active.right].map(team=>'<section class="team"><h2>'+escape(team.name)+'</h2><strong class="score">'+escape(team.score)+'</strong></section>').join(''):'<p>No match loaded</p>';
      if(board.role==='TOWEL')button.textContent='HOLD TO TOWEL — '+(board.active?.left.id===board.teamId?board.active.left.name:board.active?.right.id===board.teamId?board.active.right.name:'TEAM NOT IN THIS MATCH');
      $('timeoutAllowance').textContent=board.timeoutsRemaining+' timeout(s) remaining · '+board.timeoutSeconds+' seconds each';
      $('next').innerHTML=(board.inactive?'<strong>OTHER DECK</strong><br>'+escape(board.inactive.left)+' '+escape(board.inactive.leftScore)+' – '+escape(board.inactive.rightScore)+' '+escape(board.inactive.right)+' · '+clock(board.inactive.gameMs)+'<br>':'')+(board.next.length?'<strong>NEXT UP</strong><br>'+board.next.map(m=>escape(m.left)+' vs '+escape(m.right)+' · '+escape(m.time)+' · '+escape(m.field)).join('<br>'):'');
      refresh();
    }catch(error){if(closed)return;release();button.disabled=true;timeoutButton.disabled=true;$('connection').textContent=error.message;if([403,404,410].includes(error.status)){closed=true;notice('Ask the operator for a new connection link.');}}
    if(!closed)pollTimer=setTimeout(poll,700);
  }
  refreshTimer=setInterval(refresh,100);void poll();
  const close=()=>{closed=true;release();clearTimeout(pollTimer);clearInterval(refreshTimer);void wakeLock?.release();win.removeEventListener('blur',release);win.removeEventListener('offline',release);win.document.removeEventListener('visibilitychange',visibility);};
  win.addEventListener('pagehide',close,{once:true});return close;
}
if(typeof document!=='undefined'&&document.getElementById('fieldScreen'))mountFieldScreen();
