/* Serialize city preparation and warming; only the latest valid city may publish. */
(() => {
 function create({run,build,warm,publish,discard,failed}) {
  let wanted=null,active=null,ready=null;
  const stats={stage:'idle',started:0,completed:0,cancelled:0,failed:0};
  const settle=(request,value)=>{for(const resolve of request.waiters.splice(0))resolve(value);};
  const current=request=>wanted===request&&request.valid();
  function start(){
   if(active||!wanted||!wanted.valid())return;
   const request=wanted,record={request,job:null,payload:null};active=record;stats.started++;stats.stage='geometry';
   record.job=run(build(request.target),()=>current(request));
   Promise.resolve(record.job).then(async payload=>{
    record.payload=payload;if(!payload||!current(request))return;
    stats.stage='shaders';await warm(payload,request.target);
    if(!current(request))return;
    publish(payload,request.target);record.payload=null;ready=request.target;stats.completed++;stats.stage='ready';settle(request,true);
   }).catch(error=>{if(current(request)){stats.failed++;stats.stage='failed';failed(error);}}).finally(()=>{
    settle(request,false);
    if(record.payload)discard(record.payload);
    if(active===record)active=null;
    if(!current(request)){stats.cancelled++;stats.stage='idle';}
    if(wanted&&wanted!==request&&wanted.valid())start();
   });
  }
  return {
   stats,
   request(target,valid){
    if(ready===target&&valid())return true;
    if(wanted?.target===target&&wanted.valid())return false;
    if(wanted)settle(wanted,false);wanted={target,valid,waiters:[]};ready=null;active?.job?.cancel();start();return false;
   },
   whenReady(target,valid){if(!valid())return Promise.resolve(false);if(this.request(target,valid))return Promise.resolve(true);const request=wanted;return new Promise(resolve=>request.waiters.push(resolve));},
   cancel(){if(wanted)settle(wanted,false);wanted=null;ready=null;active?.job?.cancel();},
  };
 }
 window.PathfindrScenePreparation={create};
})();
