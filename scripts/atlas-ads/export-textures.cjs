// Export the complete island/colorway matrix as clean, opaque Blender color textures.
const fs=require('fs'),path=require('path'),vm=require('vm'),crypto=require('crypto'),sharp=require('sharp');
const ROOT=path.resolve(__dirname,'../..');
const OUT=path.join(ROOT,'output/atlas-texture-library-2026-09-06');
const A=require('../lib/print-artwork.cjs');
const R=A.R;
const context={window:{PrintEditionCatalog:require(path.join(ROOT,'prints/edition-catalog'))}};
for(const name of ['islands.js','maui-memories.js','maui-highlights.js','editorial-memories.js','island-samples.js'])vm.runInNewContext(fs.readFileSync(path.join(ROOT,'prints',name),'utf8'),context);
const colors=['linen','survey','moss','coastal','pacific','clay','rosewood','lilac','ink','night','blueprint','arcade','orange-sunshine'];
const slug={clay:'terracotta',lilac:'dusk',ink:'india-ink',night:'after-hours',arcade:'street-level'};
const datasets=Object.fromEntries(Object.keys(context.window.PrintIslands).map(id=>[id,JSON.parse(fs.readFileSync(path.join(ROOT,A.dataPath(id)),'utf8'))]));
const sha=x=>crypto.createHash('sha256').update(x).digest('hex');
const manifest={created:new Date().toISOString(),width:4800,height:6000,aspect_ratio:'4:5',color_space:'sRGB',opaque:true,paper_grain:false,renderer_sha256:sha(fs.readFileSync(path.join(ROOT,'prints/render.js'))),source_fingerprints:A.sources(),colors:colors.map((id,i)=>({id,name:R.themes[id].name,folder:`${String(i+1).padStart(2,'0')}-${slug[id]||id}`,palette:R.themes[id]})),maps:[],files:[]};
fs.mkdirSync(path.join(OUT,'00-contact-sheets'),{recursive:true});
sharp.cache({memory:96,files:0,items:30});sharp.concurrency(2);
const jobs=[];
for(const [i,[id,meta]] of Object.entries(context.window.PrintIslands).entries()){
 const islandFolder=`${String(i+1).padStart(2,'0')}-${id}`;
 manifest.maps.push({id,name:meta.name,folder:islandFolder,data_sha256:sha(JSON.stringify(datasets[id]))});
 for(const personal of [true,false]){
  const type=personal?'personal-atlas':'map-edition',typeFolder=personal?'01-personal-atlas':'02-map-edition';
  const folder=path.join(OUT,islandFolder,typeFolder);fs.mkdirSync(folder,{recursive:true});
  for(const [j,theme] of colors.entries()){
   const file=`${id}__${type}__${String(j+1).padStart(2,'0')}-${slug[theme]||theme}.png`;
   const design=R.productDesign(id,meta,personal,{theme,size:'8x10',markers:personal?(datasets[id].edition?.samples||context.window.PrintIslandSamples(id,datasets[id],meta)):[],visitDates:personal?'A sample collection':'',dedication:meta.locale==='es'?'Familia García':'Smith Ohana'});
   jobs.push({id,personal,type,theme,design,file,path:path.join(folder,file),relative:path.posix.join(islandFolder,typeFolder,file)});
  }
 }
}
let cursor=0,done=0;
async function worker(){
 while(cursor<jobs.length){
  const job=jobs[cursor++],svg=R.render(datasets[job.id],job.design);
  if(svg.includes('filter="url(#paper-grain)"'))throw Error('Unexpected synthetic grain');
  await sharp(Buffer.from(svg),{density:144}).resize(4800,6000).flatten({background:R.themes[job.theme].paper}).withMetadata({density:600}).png({compressionLevel:6}).toFile(job.path);
  const meta=await sharp(job.path).metadata();
  if(meta.width!==4800||meta.height!==6000||meta.hasAlpha)throw Error('Invalid texture export '+job.relative);
  const bytes=fs.readFileSync(job.path);
  manifest.files.push({map:job.id,layout:job.type,colorway:job.theme,name:R.themes[job.theme].name,path:job.relative,bytes:bytes.length,sha256:sha(bytes)});
  console.log(`${++done}/${jobs.length} ${job.relative} ${(bytes.length/1048576).toFixed(1)} MB`);
 }
}
(async()=>{
 await Promise.all([worker(),worker()]);
 manifest.files.sort((a,b)=>a.path.localeCompare(b.path));
 fs.writeFileSync(path.join(OUT,'manifest.json'),JSON.stringify(manifest,null,2));
 for(const map of manifest.maps){
  for(const type of ['personal-atlas','map-edition']){
   const entries=manifest.files.filter(f=>f.map===map.id&&f.layout===type);
   const inputs=[];let labels='';
   for(let i=0;i<entries.length;i++){
    const left=32+(i%4)*328,top=100+Math.floor(i/4)*444;
    inputs.push({input:await sharp(path.join(OUT,entries[i].path)).resize(304,380).jpeg({quality:88}).toBuffer(),left,top});
    labels+=`<text x="${left}" y="${top+410}" font-size="19">${R.escape(entries[i].name)}</text>`;
   }
   const sheetHeight=132+Math.ceil(entries.length/4)*444;
   const title=`${map.name} · ${type==='personal-atlas'?'Personal Atlas':'Map Edition'}`;
   const svg=Buffer.from(`<svg width="1344" height="${sheetHeight}" xmlns="http://www.w3.org/2000/svg"><g font-family="Arial" fill="#342f28"><text x="32" y="58" font-size="30">${R.escape(title)}</text>${labels}<text x="32" y="${sheetHeight-19}" font-size="14">PATHFINDR · 4800 × 6000 PNG · sRGB · clean artwork for Blender</text></g></svg>`);
   await sharp({create:{width:1344,height:sheetHeight,channels:3,background:'#eee9df'}}).composite([...inputs,{input:svg}]).jpeg({quality:93}).toFile(path.join(OUT,'00-contact-sheets',`${map.folder}__${type}.jpg`));
  }
 }
 fs.writeFileSync(path.join(OUT,'README.txt'),`PATHFINDR · ISLAND TEXTURE LIBRARY\n\n${manifest.maps.length} islands × 2 layouts × ${colors.length} colorways = ${manifest.files.length} PNG textures.\n4800 × 6000 pixels, 4:5 aspect ratio, opaque RGB, sRGB.\n600 ppi metadata corresponds to 8 × 10 inches.\n\nHIERARCHY\n01-maui/\n  01-personal-atlas/maui__personal-atlas__01-linen.png\n  02-map-edition/maui__map-edition__01-linen.png\n... through 08-kahoolawe. Each layout contains all ${colors.length} colorways.\n\nBLENDER\nSelect the atlas sheet and open Shading. Replace the image in the Artwork image texture node with any PNG from this library. Keep Color Space set to sRGB. All maps share the existing sheet's 4:5 aspect ratio and full-page UV orientation. Paper background colors are included; these are not transparent ink separations. The physical cotton grain stays in the paper material, not these images. Do not use the artwork PNG as a normal or roughness map.\n\nPERSONAL ATLAS uses the collection's illustrative sample memories; MAP EDITION omits the personal-memory panel and fills more of the page with the map.\n\nCOLORWAYS\n${manifest.colors.map(c=>c.folder+' · '+c.name).join('\n')}\n\nBrowse 00-contact-sheets before choosing. manifest.json records every file, its exact theme key, palette, byte count and SHA-256 hash.\n\nThe exports retain the artwork's map credits. Geographical data acknowledgments are in MAP-SOURCES.md. No synthetic paper-grain overlay or preview watermark is baked in.\n`);
 fs.copyFileSync(path.join(ROOT,'prints/data/README.md'),path.join(OUT,'MAP-SOURCES.md'));
 console.log('COMPLETE: '+manifest.files.length+' textures and 16 contact sheets.');
})().catch(e=>{console.error(e);process.exitCode=1;});
