'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'../..'),sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const names=['render.js','edition-catalog.js','product-catalog.js','islands.js','maui-memories.js','maui-highlights.js','editorial-memories.js','island-samples.js','assets/fonts/lettering.js','assets/ornaments/plumeria.js'];
function build(out){
 const A=require('./print-artwork.cjs'),files={};
 for(const name of new Set([...names,...Object.keys(A.catalog).map(id=>A.dataPath(id).replace(/^prints\//,'')),...JSON.parse(fs.readFileSync(path.join(root,'prints/editor-catalog.json'))).map(item=>item.dataUrl.replace(/^\/prints\//,''))])){const bytes=fs.readFileSync(path.join(root,'prints',name));files[name]=sha(bytes);for(const prefix of ['public/prints/editor-artwork','prints/editor-artwork']){const target=path.join(out,prefix,name);fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,bytes);}}
 const manifest={builtAt:new Date().toISOString(),id:sha(JSON.stringify(files)).slice(0,16),root:'/prints/editor-artwork/',files};
 for(const prefix of ['public/prints','prints']){
  fs.writeFileSync(path.join(out,prefix,'editor-snapshot.js'),'window.PrintEditorSnapshot='+JSON.stringify(manifest)+';');
  let html=fs.readFileSync(path.join(root,'prints/review.html'),'utf8').replace('<script src="/prints/asset-catalog.js">','<script src="/prints/editor-snapshot.js"></script><script src="/prints/asset-catalog.js">');
  for(const name of names)html=html.replace('src="/prints/'+name+'"','src="/prints/editor-artwork/'+name+'?v='+files[name].slice(0,16)+'"');
  fs.writeFileSync(path.join(out,prefix,'review.html'),html);
 }
 return manifest;
}
module.exports={build,names};
