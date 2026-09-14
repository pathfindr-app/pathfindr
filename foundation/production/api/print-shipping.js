'use strict';
const {runtime}=require('../prints/server/runtime.cjs');
module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST'){res.statusCode=405;return res.end();}
 try{const {settings,service}=runtime(),url=new URL(req.url,settings.origin);await service.shipment({id:url.searchParams.get('id'),key:url.searchParams.get('key')});res.statusCode=200;res.end('ok');}
 catch(e){res.statusCode=e.status||503;res.end(e.status?'Invalid callback':'Retry shipment update');}
};
