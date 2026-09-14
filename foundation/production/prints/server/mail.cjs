'use strict';
const crypto=require('node:crypto');
async function request(path,body,key=process.env.PRINTS_RESEND_KEY,idempotency){
 if(!key)throw Error('Email service is not configured.');
 const response=await fetch('https://api.resend.com/'+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json',...(idempotency?{'Idempotency-Key':idempotency}:{})},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(15000)});
 if(!response.ok)throw Error('Email service request failed ('+response.status+').');return response.json();
}
async function sendReceipt({to,id,url,title,sandbox,physical=false,waiting=false,summary}){
 if(!to)throw Error('The paid order has no receipt email.');
 const text=physical?`Your ${title} print order has been received. ${waiting?"We’re checking your artwork before printing. We’ll email you when it ships.":"It has been sent to our production partner."}

Your print includes the high-resolution digital artwork. Download it and follow your order here:
${url}

Keep this link private. It gives access to your purchased artwork.
Order: ${id}${summary?"\n"+summary:""}

For help, reply to this email. For a damaged or incorrect print, include photos of the print and packaging.
Pathfindr Print Shop`:`Your digital map is ready.

Download your high-resolution artwork here:
${url}

Keep this link private. It gives access to your purchased artwork.
Order: ${id}${summary?"\n"+summary:""}

For help, reply to this email. For a damaged or incorrect print, include photos of the print and packaging.
Pathfindr Print Shop`;
 return request('emails',{from:'Pathfindr Print Shop <printshop@pathfindr.world>',to:[to],reply_to:'help@pathfindr.world',headers:{'Auto-Submitted':'auto-generated'},subject:(sandbox?'Test order: ':'')+'Your '+title+(physical?' print order':' map is ready'),text},undefined,(physical?'physical':'digital')+'-receipt/'+id);
}
function verify(raw,headers,secret=process.env.PRINTS_RESEND_WEBHOOK_SECRET){
 if(!secret)throw Error('Missing webhook secret');const id=headers['svix-id'],stamp=headers['svix-timestamp'];
 if(!id||!/^\d+$/.test(stamp||'')||Math.abs(Date.now()/1000-Number(stamp))>300)throw Error('Invalid webhook timestamp');
 const expected=crypto.createHmac('sha256',Buffer.from(secret.replace(/^whsec_/,''),'base64')).update(id+'.'+stamp+'.'+raw).digest();
 const good=String(headers['svix-signature']||'').split(' ').some(s=>{const[v,b]=s.split(',');const got=Buffer.from(b||'','base64');return v==='v1'&&got.length===expected.length&&crypto.timingSafeEqual(got,expected);});if(!good)throw Error('Invalid webhook signature');return JSON.parse(raw);
}
async function forward(event){
 if(event.type!=='email.received')return{ignored:true};
 const id=event.data?.email_id;if(!/^[a-f\d-]{36}$/i.test(id||''))throw Error('Invalid received email id');
 const email=await request('emails/receiving/'+id,undefined,process.env.PRINTS_RESEND_RECEIVING_KEY);
 const aliases=['help@pathfindr.world','printshop@pathfindr.world'];
 if(![...(email.to||[]),...(email.received_for||[])].some(a=>aliases.includes((String(a).match(/<([^>]+)>/)?.[1]||String(a)).trim().toLowerCase())))return{ignored:true};
 const source=String(email.from||'').replace(/[\r\n]/g,'');
 return request('emails',{from:'Pathfindr Support <help@pathfindr.world>',headers:{'Auto-Submitted':'auto-generated'},to:['pathfindr.game@gmail.com'],reply_to:source,subject:'[Printshop] '+String(email.subject||'Customer message').slice(0,180),text:`Received for ${email.to.join(', ')}\nFrom: ${source}\n\n${email.text||String(email.html||'').replace(/<[^>]+>/g,' ')}\n\nOriginal message and attachments: https://resend.com/emails/receiving/${id}\nUse your configured domain sender when replying to customers.`,...(email.raw?.download_url?{attachments:[{filename:'original-message.eml',path:email.raw.download_url}]}:{})},undefined,'support-forward/'+id);
}
async function sendReview({id,title,size,url,sandbox}) {
 return request('emails',{from:'Pathfindr Print Shop <printshop@pathfindr.world>',to:[process.env.PRINTS_REVIEW_EMAIL||'pathfindr.game@gmail.com'],reply_to:'help@pathfindr.world',subject:(sandbox?'TEST — ':'')+'Review paid print: '+title+' · '+size,text:`Payment received for ${title} (${size}). The order is being held for your review.

Review the exact saved artwork and approve printing here:
${url}

Order: ${id}
Keep this private link to yourself. Opening it does not approve printing.`},undefined,'review/'+id);
}
async function sendShipping({id,shipmentId,to,title,tracking,number,sandbox}) {
 if(!to)throw Error('Order has no customer email.');
 return request('emails',{from:'Pathfindr Print Shop <printshop@pathfindr.world>',to:[to],reply_to:'help@pathfindr.world',subject:(sandbox?'Test order: ':'')+'Your '+title+' print has shipped',text:`Your ${title} print is on its way.

${tracking?'Track your delivery: '+tracking: 'Tracking is not available for this shipment.'}${number?'\nTracking number: '+number:''}

Order: ${id}
Questions? Reply to this email.
Pathfindr Print Shop`},undefined,'shipped/'+id+'/'+shipmentId);
}
module.exports={request,sendReceipt,sendReview,sendShipping,verify,forward};
