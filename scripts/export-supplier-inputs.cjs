'use strict';
// Draft supplier inputs; only downloaded, visually verified supplier photos may
// update supplier-media.json. This never acknowledges an existing photograph.
const fs=require('node:fs'),path=require('node:path'),sharp=require('sharp'),A=require('./lib/print-artwork.cjs');
async function run(out=process.argv[2]){
 if(!out)throw Error('Supply an output directory.');
 A.assertReviewsResolved();fs.mkdirSync(out,{recursive:true});
 const records={};
 for(const [id,item] of Object.entries(require('../prints/supplier-media.json').artwork)){
  const a=A.artwork(item.island,item.personal,item.overrides),stem=path.join(out,id),hash=A.sha(a.svg);
  const previous=fs.existsSync(stem+'.svg')?A.sha(fs.readFileSync(stem+'.svg')):null;
  if(hash!==previous||!fs.existsSync(stem+'-front.jpg')){
   await sharp(Buffer.from(a.svg)).resize(5400,7200).jpeg({quality:98,chromaSubsampling:'4:4:4'}).toFile(stem+'-front.jpg');
   fs.writeFileSync(stem+'.svg',a.svg);
  }
  await sharp(stem+'-front.jpg').resize(390,520).png().toFile(stem+'-phone.png');
  records[id]={design:a.design,artworkSha256:hash,inputSha256:A.sha(fs.readFileSync(stem+'-front.jpg')),input:path.resolve(stem+'-front.jpg'),dimensions:[5400,7200],status:'input only; supplier photograph and owner label review pending'};
  console.log('Prepared '+id);
 }
 fs.writeFileSync(path.join(out,'supplier-inputs.json'),JSON.stringify(records,null,2));
}
if(require.main===module)run().catch(e=>{console.error(e.message);process.exitCode=1;});
module.exports={run};
