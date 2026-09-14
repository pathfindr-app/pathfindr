/* Check the cartographic treatment across all twelve existing palettes. */
const fs=require('fs'),path=require('path'),sharp=require('sharp'),assert=require('assert/strict');
const R=require('../prints/render'),{edition}=require('./render-ibiza-editions.cjs');
const out=path.resolve(__dirname,'../output/ibiza/palette-proofs');fs.mkdirSync(out,{recursive:true});
(async()=>{
 const thumbs=[],manifest=[];let i=0;
 for(const theme of Object.keys(R.themes)){
  const {data,design}=edition(true,theme),svg=R.render(data,design);
  assert(!/NaN|Infinity/.test(svg.replace(/data:image\/png;base64,[A-Za-z0-9+/=]+/g,'')));
  assert.equal([...svg.matchAll(/data-pen-leader="true"/g)].length,data.sideTownNames.length+2);
  const p=R.projection(data,design);
  for(const match of svg.matchAll(/data-town-callout="([^"]+)"><path[^>]*data-leader-end="([^"]+)"/g)){
   const name=match[1].replace(/&apos;/g,"'").replace(/&amp;/g,'&'),town=data.labels.find(l=>l.name===name);assert(town,name);
   const endpoint=match[2].split(',').map(Number),actual=p.project(town.pos);assert(Math.hypot(endpoint[0]-actual[0],endpoint[1]-actual[1])<1e-8);
  }
  const ocean=svg.match(/data-depth="[^"]+"[^>]*stroke="([^"]+)"/)[1],land=svg.match(/data-elevation="[^"]+"[^>]*stroke="([^"]+)"/)[1];
  const dest=path.join(out,theme+'.png');await sharp(Buffer.from(svg)).resize(960,1200).png().toFile(dest);
  const thumb=await sharp(dest).resize(360,450).toBuffer(),left=24+(i%4)*390,top=70+Math.floor(i/4)*500;
  thumbs.push({input:thumb,left,top});manifest.push({theme,name:R.themes[theme].name,ocean,terrain:land});
  console.log(theme,ocean,land);i++;
 }
 let text='<svg xmlns="http://www.w3.org/2000/svg" width="1584" height="1580"><g fill="#423a2e" font-family="Georgia"><text x="24" y="38" font-size="24">IBIZA · TINTAS CARTOGRÁFICAS</text>';
 manifest.forEach((m,i)=>{const x=24+(i%4)*390,y=70+Math.floor(i/4)*500+476;text+=`<text x="${x}" y="${y}" font-size="17">${R.escape(m.name)}</text><path d="M${x+150} ${y-5}h70" stroke="${m.ocean}" stroke-width="3"/><path d="M${x+240} ${y-5}h70" stroke="${m.terrain}" stroke-width="3"/>`;});
 text+='</g></svg>';
 await sharp({create:{width:1584,height:1580,channels:3,background:'#eee8db'}}).composite([...thumbs,{input:Buffer.from(text)}]).png().toFile(path.join(out,'all-palettes.png'));
 fs.writeFileSync(path.join(out,'manifest.json'),JSON.stringify(manifest,null,2));
 // Magnified print detail, not an added illustration: show the generated vector nib.
 const {data,design}=edition(true),svg=R.render(data,design);
 await sharp(Buffer.from(svg)).resize(4800,6000).extract({left:950,top:1900,width:1600,height:650}).png().toFile(path.join(out,'pen-detail.png'));
})().catch(e=>{console.error(e);process.exitCode=1;});
