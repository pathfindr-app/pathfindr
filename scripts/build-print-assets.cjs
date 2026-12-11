/* Regenerate current product previews and campaign artwork from the fulfillment renderer. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),sharp=require('sharp');
const A=require('./lib/print-artwork.cjs'),{root,R}=A;
const campaign='output/maui-memories-carousel-v1';
const cards=[['01-moss-personal-atlas','moss',true],['02-rosewood-island-map','rosewood',false],['03-linen-personal-atlas','linen',true],['04-terracotta-island-map','clay',false]];
async function build(){
 await require('./sync-print-editor.cjs').sync();
 A.assertReviewsResolved();
 const manifest={schema:'pathfindr-artwork/v1',created:new Date().toISOString(),sources:A.sources(),files:[]},urls={};
 const record=(p,design,svg)=>{const sha256=A.sha(fs.readFileSync(path.join(root,p)));manifest.files.push({path:p,sha256,...(design?{design,artworkSha256:A.sha(svg)}:{})});return sha256;};
 const write=(p,content)=>{fs.mkdirSync(path.dirname(path.join(root,p)),{recursive:true});fs.writeFileSync(path.join(root,p),content);};
 sharp.concurrency(2);sharp.cache({memory:64,files:0,items:20});
 for(const id of Object.keys(A.catalog))for(const personal of [true,false]){
  const {design,svg}=A.artwork(id,personal),stem=`prints/assets/editions/${id}${personal?'-memories':''}`,proof=`output/print-studio/${id}-${personal?'memories':'edition'}.svg`;
  write(proof,svg);record(proof,design,svg);
  await sharp(Buffer.from(R.watermark(svg))).resize(1200,1500).jpeg({quality:94}).toFile(path.join(root,stem+'.jpg'));
  urls[id+(personal?':atlas':':map')]=`/${stem}.jpg?v=${record(stem+'.jpg',design,svg).slice(0,16)}`;
  console.log('Catalog '+id+' '+(personal?'atlas':'map'));
 }
 // The share card places the complete canonical atlas face in a native composition.
 const highlights=require('../prints/maui-highlights.js').MauiHighlights;
 const featured=A.artwork('maui',true,{atlasPreset:highlights.id,theme:'moss',markers:highlights.markers(),familyName:'',tripStart:'',tripEnd:''});
 const starter='prints/assets/maui-highlights-map.jpg';
 await sharp(Buffer.from(R.watermark(featured.svg))).resize(1200,1500).jpeg({quality:94}).toFile(path.join(root,starter));
 const starterHash=record(starter,featured.design,featured.svg);
 const guide='prints/maui-guide.html',guideHtml=fs.readFileSync(path.join(root,guide),'utf8');
 if(!/\/prints\/assets\/maui-highlights-map\.jpg(?:\?v=[a-f0-9]+)?/.test(guideHtml))throw Error('Maui map starter image is missing from the guide.');
 write(guide,guideHtml.replace(/\/prints\/assets\/maui-highlights-map\.jpg(?:\?v=[a-f0-9]+)?/,`/prints/assets/maui-highlights-map.jpg?v=${starterHash.slice(0,16)}`));
 const face=await sharp(Buffer.from(R.watermark(featured.svg))).resize({height:564}).png().toBuffer();
 const faceMeta=await sharp(face).metadata();
 const titleSvg=Buffer.from(`<svg width="1200" height="630" xmlns="http://www.w3.org/2000/svg"><rect width="1200" height="630" fill="#e8ede2"/><text x="76" y="94" font-family="Arial,sans-serif" font-size="22" letter-spacing="5" fill="#376256">MAUKA TO MAKAI</text><text x="72" y="227" font-family="Georgia,serif" font-size="77" fill="#243d38">Maui, already</text><text x="72" y="317" font-family="Georgia,serif" font-size="77" font-style="italic" fill="#376256">mapped.</text><text x="76" y="405" font-family="Georgia,serif" font-size="34" fill="#376256">Ten places. Ready as shown.</text><text x="76" y="575" font-family="Georgia,serif" font-size="28" fill="#243d38">pathfindr prints</text></svg>`);
 const share='prints/assets/maui-highlights-share.jpg';await sharp(titleSvg).composite([{input:face,left:1200-faceMeta.width-42,top:33}]).jpeg({quality:92}).toFile(path.join(root,share));record(share,featured.design,featured.svg);
 // One-color, 100 × 48 mm back stamp. The supplier's current SKU only accepts
 // front artwork, so this is a production handoff asset, not a supplier upload.
 const stamp='prints/assets/maui-highlights-back-stamp.svg';
 write(stamp,`<svg xmlns="http://www.w3.org/2000/svg" width="100mm" height="48mm" viewBox="0 0 100 48" role="img" aria-label="Maui atlas map source back stamp"><rect x="1" y="1" width="98" height="46" rx="2" fill="none" stroke="#263b30" stroke-width=".5"/><text x="50" y="10" text-anchor="middle" font-family="Georgia,serif" font-size="5" letter-spacing=".6" fill="#263b30">PATHFINDR · MAUI</text><path d="M8 14H92" stroke="#263b30" stroke-width=".3"/><text x="8" y="21" font-family="Arial,sans-serif" font-size="3.15" fill="#263b30">Map data © OpenStreetMap contributors</text><text x="8" y="26.2" font-family="Arial,sans-serif" font-size="3.15" fill="#263b30">openstreetmap.org/copyright</text><text x="8" y="33.5" font-family="Arial,sans-serif" font-size="2.65" fill="#263b30">Shoreline: Hawaiʻi Statewide GIS · Terrain: USGS</text><text x="8" y="38.2" font-family="Arial,sans-serif" font-size="2.65" fill="#263b30">Relief: UH HMRG / PacIOOS · For decorative use only</text></svg>`);
 record(stamp);
 // Homepage variants preserve the palette named on each card, using the same renderer.
 for(const entry of require('../prints/home-gallery.json')){
  const {island,product,theme}=entry,{design,svg}=A.artwork(island,product==='atlas',{theme});
  const stem=`prints/assets/home/${island}-${product}-${theme}`;
  const proof=`output/home-gallery/${island}-${product}-${theme}.svg`;write(proof,svg);record(proof,design,svg);
  await sharp(Buffer.from(R.watermark(svg))).resize(1200,1500).jpeg({quality:94}).toFile(path.join(root,stem+'.jpg'));
  record(stem+'.jpg',design,svg);console.log('Homepage '+island+' '+product+' '+theme);
 }
 const supplier=require('./lib/supplier-media.cjs').check();
 for(const item of supplier.media){const hash=record(item.path);urls['supplier:'+path.basename(item.path)]='/'+item.path+'?v='+hash.slice(0,16);}
 record('prints/supplier-media.json');
 const supplierCards=['maui-moss-atlas-frame-angled.jpg','maui-rosewood-map-paper.jpg','maui-linen-atlas-frame.jpg','maui-terracotta-map-paper.jpg'];
 for(const [id,theme,personal]of cards){
  const {design,svg}=A.artwork('maui',personal,{theme,size:'18x24',deliveryFormat:'framed',frameColor:'natural',dedication:'Smith Ohana',visitDates:personal?'Our Maui memories':''});
  const stem=`${campaign}/artwork/${id}`;write(stem+'.svg',svg);write(stem+'.design.json',JSON.stringify(design,null,2)+'\n');record(stem+'.svg',design,svg);record(stem+'.design.json');
  await sharp(Buffer.from(svg)).resize(2400,3200).png().toFile(path.join(root,stem+'.png'));record(stem+'.png',design,svg);
  const source=path.join(root,'prints/assets/supplier',supplierCards[cards.findIndex(c=>c[0]===id)]);
  for(const name of [id+'-product.png',id+'.png',id+'-smith-ohana.png']){const file=`${campaign}/photos/${name}`;await sharp(source).png().toFile(path.join(root,file));record(file,design,svg);}
  console.log('Campaign '+id);
 }
 const hero='prints/assets/shop-maui.jpg',maui=A.artwork('maui',true);
 await sharp(Buffer.from(R.watermark(maui.svg))).resize(1200,1500).jpeg({quality:94}).toFile(path.join(root,hero));record(hero,maui.design,maui.svg);
 const legacy='prints/campaigns/mahalo20-launch/assets/maui-map-preview.jpg',standalone=A.artwork('maui',false);
 if(fs.existsSync(path.join(root,legacy))){await sharp(Buffer.from(R.watermark(standalone.svg))).resize(1200,1500).jpeg({quality:94}).toFile(path.join(root,legacy));record(legacy,standalone.design,standalone.svg);}
 write('prints/asset-catalog.js','/* Generated by scripts/build-print-assets.cjs. */\nwindow.PrintAssetCatalog='+JSON.stringify(urls,null,2)+';\n');record('prints/asset-catalog.js');
 require('../'+campaign+'/package.cjs');
 for(const name of ['index.html','cards.json','card-copy.csv','copy.txt'])record(`${campaign}/${name}`);
 write('prints/launch/artwork-manifest.json',JSON.stringify(manifest,null,2)+'\n');
 console.log('Verified '+JSON.stringify(A.check(manifest)));
}
module.exports={build};if(require.main===module)build().catch(e=>{console.error(e);process.exitCode=1;});
