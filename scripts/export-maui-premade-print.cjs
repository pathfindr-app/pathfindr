/* Canonical owner print revision; PDF wrapping is separate and never edits the face. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),sharp=require('sharp');
const A=require('./lib/print-artwork.cjs'),H=require('../prints/maui-highlights').MauiHighlights;
async function main(){
 A.assertReviewsResolved();
 const dir=path.resolve(__dirname,'../output/maui-premade-2026-10-05');fs.mkdirSync(dir,{recursive:true});
 const art=A.artwork('maui',true,{atlasPreset:H.id,theme:'moss',size:'8x10',markers:H.markers(),familyName:'',tripStart:'',tripEnd:''});
 fs.writeFileSync(path.join(dir,'maui-premade.svg'),art.svg);fs.writeFileSync(path.join(dir,'design.json'),JSON.stringify(art.design,null,2)+'\n');
 await sharp(Buffer.from(art.svg)).resize(2400,3000).withMetadata({density:300}).png().toFile(path.join(dir,'maui-premade.png'));
 await sharp(path.join(dir,'maui-premade.png')).resize(390).png().toFile(path.join(dir,'phone.png'));
 console.log(dir);
}
main().catch(e=>{console.error(e.message);process.exitCode=1});
