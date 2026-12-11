/* Cooperative CPU preparation. No renderer/animation clock; one bounded browser task per slice. */
(() => {
 const stats={active:0,completed:0,cancelled:0,failed:0,slices:0,maxSliceMs:0};
 function run(iterator,{valid=()=>true,paused=()=>document.hidden,budgetMs=2,minIntervalMs=0,onSlice=()=>{}}={}){
  let resolve,reject,finished=false,pending=null;
  // Message tasks avoid nested timers' 4ms clamp while still returning control to rendering/input.
  const channel=typeof MessageChannel==='function'?new MessageChannel():null;
  if(channel)channel.port1.onmessage=slice;
  const promise=new Promise((a,b)=>{resolve=a;reject=b;});stats.active++;
  function clear(){if(pending!==null&&pending!=='message')clearTimeout(pending);pending=null;}
  function finish(value,cancelled=false,error=null){if(finished)return;finished=true;clear();channel?.port1.close();channel?.port2.close();stats.active--;stats[error?'failed':cancelled?'cancelled':'completed']++;if(cancelled)iterator.return?.();if(error)reject(error);else resolve(value);}
  function schedule(delay){if(finished)return;if(!delay&&channel){pending='message';channel.port2.postMessage(null);}else pending=setTimeout(slice,delay??0);}
  function slice(){pending=null;if(finished)return;try{if(!valid()){finish(undefined,true);return;}if(paused()){schedule(document.hidden?250:32);return;}
   const began=performance.now();let steps=0,state;
   do{state=iterator.next();steps++;if(state.done)break;}while(steps<64&&performance.now()-began<budgetMs);
   const durationMs=performance.now()-began;stats.slices++;stats.maxSliceMs=Math.max(stats.maxSliceMs,durationMs);onSlice({durationMs,steps});
   if(state.done)finish(state.value);else schedule(Math.max(0,minIntervalMs-durationMs));
  }catch(error){finish(undefined,false,error);}}
  promise.cancel=()=>finish(undefined,true);schedule();return promise;
 }
 window.PathfindrWorkQueue={run,stats};
})();
