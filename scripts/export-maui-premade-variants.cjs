/* Social and clean faces from the same canonical premade design. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),sharp=require('sharp');
const A=require('./lib/print-artwork.cjs'),H=require('../prints/maui-highlights').MauiHighlights;
async function main(){
 A.assertReviewsResolved();
 const dir=path.resolve(__dirname,'../output/maui-premade-social-clean-2026-10-05');fs.mkdirSync(dir,{recursive:true});
 for(const variant of ['social','clean']){
  const art=A.artwork('maui',true,{atlasPreset:H.id,socialFooter:variant==='social',theme:'moss',size:'8x10',markers:H.markers(),familyName:'',tripStart:'',tripEnd:''});
  fs.writeFileSync(path.join(dir,variant+'.svg'),art.svg);
  fs.writeFileSync(path.join(dir,variant+'.design.json'),JSON.stringify(art.design,null,2)+'\n');
  await sharp(Buffer.from(art.svg)).resize(2400,3000).withMetadata({density:300}).png().toFile(path.join(dir,variant+'.png'));
  await sharp(path.join(dir,variant+'.png')).resize(390).png().toFile(path.join(dir,variant+'-phone.png'));
  if(variant==='social')await sharp(path.join(dir,variant+'.png')).resize(1080,1350).jpeg({quality:95,chromaSubsampling:'4:4:4'}).toFile(path.join(dir,'social-1080x1350.jpg'));
 }
 console.log(dir);
}
main().catch(e=>{console.error(e.message);process.exitCode=1});
