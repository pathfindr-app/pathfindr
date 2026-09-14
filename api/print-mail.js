'use strict';
const mail=require('../prints/server/mail.cjs');
module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','no-store');if(req.method!=='POST'){res.statusCode=405;return res.end();}
 const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>1000000){res.statusCode=413;return res.end();}chunks.push(Buffer.from(chunk));}
 let event;try{event=mail.verify(Buffer.concat(chunks).toString('utf8'),req.headers);}catch{res.statusCode=400;return res.end('Invalid signature');}
 try{await mail.forward(event);res.statusCode=200;res.end('ok');}catch(e){console.error('Support mail retry:',e.message);res.statusCode=500;res.end('Retry');}
};
module.exports.config={api:{bodyParser:false}};
