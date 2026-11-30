// A release, canceled gesture, backgrounding, or disconnect always starts a new hold.
export function createTowelHold({begin,commit,cancel,onChange=()=>{},onError=()=>{},now=()=>performance.now(),setTimer=setTimeout,clearTimer=clearTimeout}) {
  let generation=0,timer=null,holdId=null,pressed=false,startedAt=0,sending=false;
  function release(){
    if(sending)return;
    generation++;pressed=false;clearTimer(timer);
    if(holdId){void Promise.resolve(cancel(holdId)).catch(()=>{});holdId=null;}
    onChange({holding:false,remaining:4});
  }
  async function start(){
    if(pressed||sending)return;
    pressed=true;const attempt=++generation;onChange({holding:true,connecting:true,remaining:4});
    try{
      const result=await begin();
      if(attempt!==generation||!pressed){void Promise.resolve(cancel(result.holdId)).catch(()=>{});return;}
      holdId=result.holdId;startedAt=now();
      const tick=()=>{
        if(attempt!==generation||!pressed)return;
        const elapsed=now()-startedAt;
        onChange({holding:true,remaining:Math.max(1,Math.ceil((4000-elapsed)/1000))});
        if(elapsed<4000){timer=setTimer(tick,40);return;}
        sending=true;pressed=false;onChange({holding:false,sending:true,remaining:0});
        Promise.resolve(commit(holdId)).then(result=>{
          sending=false;holdId=null;onChange({holding:false,sent:true,requestId:result.requestId});
        },error=>{sending=false;release();onError(error);});
      };
      tick();
    }catch(error){if(attempt===generation){release();onError(error);}}
  }
  return {start,release,get active(){return pressed||sending;}};
}
