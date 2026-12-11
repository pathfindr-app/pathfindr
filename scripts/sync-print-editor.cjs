/* Pull immutable cloud submissions before any product-artwork release. */
'use strict';
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
async function sync(){
 const keyFile=path.join(root,'prints/launch/.editor-sync-key');if(!fs.existsSync(keyFile))throw Error('Editor sync credential is missing; cannot check remote saved reviews.');
 const response=await fetch('https://www.pathfindr.world/api/print-editor',{method:'POST',headers:{Origin:'https://www.pathfindr.world','x-editor-sync-key':fs.readFileSync(keyFile,'utf8').trim(),'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(60000)});
 if(!response.ok)throw Error('Remote editor review sync failed ('+response.status+'). Do not release artwork until it is checked.');
 const {reviews}=await response.json();if(!Array.isArray(reviews))throw Error('Invalid remote review response.');
 let added=0;
 for(const {id,review}of reviews){if(!/^[a-zA-Z0-9-]{10,160}$/.test(id)||review.schema!=='pathfindr-print-review/v1')throw Error('Invalid cloud review identifier.');
  const dir=path.join(root,'output/print-reviews',id),file=path.join(dir,'review.json');
  if(fs.existsSync(file)){const existing=JSON.parse(fs.readFileSync(file));for(const k of ['revision','edits','notes','general','design'])if(JSON.stringify(existing[k])!==JSON.stringify(review[k]))throw Error('Cloud/local review differs: '+id);continue;}
  fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(file,JSON.stringify(review,null,2)+'\n');added++;
 }
 console.log('Synced '+reviews.length+' cloud reviews; '+added+' new handoffs.');return reviews;
}
module.exports={sync};if(require.main===module)sync().catch(e=>{console.error(e.message);process.exitCode=1;});
