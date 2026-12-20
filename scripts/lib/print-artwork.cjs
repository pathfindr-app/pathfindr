'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'../..'),R=require('../../prints/render');
const context={window:{PrintEditionCatalog:require('../../prints/edition-catalog')}};
for(const name of ['islands.js','maui-memories.js','maui-highlights.js','editorial-memories.js','island-samples.js'])vm.runInNewContext(fs.readFileSync(path.join(root,'prints',name),'utf8'),context);
const catalog=context.window.PrintIslands,sha=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const dataPath=id=>catalog[id]?.dataUrl?.replace(/^\//,'')||`prints/data/${id}.json`;
function artwork(id,personal,overrides={}){
 if(!catalog[id])throw Error('Unknown catalog product: '+id);
 const data=JSON.parse(fs.readFileSync(path.join(root,dataPath(id))));
 const design=R.productDesign(id,catalog[id],personal,{markers:personal?R.samplePlaces(data.edition?.samples||context.window.PrintIslandSamples(id,data,catalog[id])):[],visitDates:'',dedication:personal?'':catalog[id].locale==='es'?'Familia García':'Smith Ohana',...overrides});
 return {data,design,svg:R.render(data,design)};
}
function sourceFiles(){return ['prints/assets/mockups/living-room-wall-v2.png','prints/assets/mockups/studio-room-tall-v1.jpg','prints/product-preview.js','prints/product-catalog.js','scripts/lib/supplier-media.cjs','prints/supplier-media.json','prints/canvas-finish.js','prints/launch/review-decisions.json','prints/home-gallery.json','scripts/lib/home-gallery.cjs','prints/render.js','prints/assets/fonts/lettering.js','prints/assets/ornaments/plumeria.js','prints/edition-catalog.js','prints/islands.js','prints/maui-memories.js','prints/maui-highlights.js','prints/editorial-memories.js','prints/island-samples.js','scripts/lib/print-artwork.cjs','scripts/build-print-assets.cjs','output/maui-memories-carousel-v1/package.cjs',...Object.keys(catalog).map(dataPath)].sort();}
function assertReviewsResolved(){
 const decisions=JSON.parse(fs.readFileSync(path.join(root,'prints/launch/review-decisions.json')));
 const dir=path.join(root,'output/print-reviews');
 for(const name of fs.readdirSync(dir)){
  const file='output/print-reviews/'+name+'/review.json';
  if(fs.existsSync(path.join(root,file))&&decisions[file]?.sha256!==sha(fs.readFileSync(path.join(root,file))))throw Error('Saved editor review needs reconciliation before artwork build or release: '+file);
 }
}
function sources(){return Object.fromEntries(sourceFiles().map(p=>[p,sha(fs.readFileSync(path.join(root,p)))]));}
function check(manifest=JSON.parse(fs.readFileSync(path.join(root,'prints/launch/artwork-manifest.json')))){
 assertReviewsResolved();
 const current=sources();if(JSON.stringify(current)!==JSON.stringify(manifest.sources))throw Error('Artwork source changed. Run node scripts/build-print-assets.cjs before release or campaign export.');
 for(const item of manifest.files)if(!fs.existsSync(path.join(root,item.path))||sha(fs.readFileSync(path.join(root,item.path)))!==item.sha256)throw Error('Missing or modified artwork: '+item.path+'. Rebuild print assets.');
 for(const id of Object.keys(catalog))for(const personal of [true,false])if(!manifest.files.some(f=>f.path===`prints/assets/editions/${id}${personal?'-memories':''}.jpg`))throw Error('Missing catalog preview: '+id);
 require('./supplier-media.cjs').check();
 for(const card of ['01-moss-personal-atlas','02-rosewood-island-map','03-linen-personal-atlas','04-terracotta-island-map'])if(!manifest.files.some(f=>f.path===`output/maui-memories-carousel-v1/photos/${card}-product.png`))throw Error('Missing campaign photograph: '+card);
 return {products:Object.keys(catalog).length*2,files:manifest.files.length};
}
module.exports={root,R,catalog,artwork,dataPath,sha,sources,check,assertReviewsResolved};
