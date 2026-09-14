/* Spanish companion editions using the shared, approved Hawaii compositor. */
const fs=require('fs'),path=require('path'),sharp=require('sharp');
const R=require('../prints/render');
const root=path.resolve(__dirname,'..'),out=path.join(root,'output/ibiza');
fs.mkdirSync(out,{recursive:true});
const packageEdition=require('./print-edition.cjs').load('ibiza');
function edition(personal,theme='linen'){const design=packageEdition.design(personal,theme);return {data:R.editionData(packageEdition.data,design),design};}
module.exports={edition};
if(require.main===module)(async()=>{
 for(const personal of [true,false]){
  const name=personal?'ibiza-atlas-personal-es':'ibiza-mapa-es';
  const {data:editionData,design}=edition(personal);
  const svg=R.render(editionData,design);
  fs.writeFileSync(path.join(out,name+'.svg'),svg);
  fs.writeFileSync(path.join(out,name+'.design.json'),JSON.stringify(design,null,2));
  await sharp(Buffer.from(svg)).resize(4800,6000).flatten({background:R.themes.linen.paper}).withMetadata({density:600}).png().toFile(path.join(out,name+'.png'));
  await sharp(Buffer.from(svg)).resize(1200,1500).png().toFile(path.join(out,name+'-preview.png'));
  console.log(name);
 }
 await sharp({create:{width:2448,height:1550,channels:3,background:'#e5decd'}}).composite(await Promise.all(['ibiza-atlas-personal-es','ibiza-mapa-es'].map(async(name,i)=>({input:await sharp(path.join(out,name+'-preview.png')).toBuffer(),left:16+i*1216,top:25})))).png().toFile(path.join(out,'ibiza-pair-preview.png'));
 const revision=new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d+Z$/,'Z');
 const revisionDir=path.join(out,'revisions',revision);fs.mkdirSync(revisionDir,{recursive:true});
 const files=['ibiza-pair-preview.png',...['ibiza-atlas-personal-es','ibiza-mapa-es'].flatMap(n=>[n+'.png',n+'.svg',n+'.design.json',n+'-preview.png'])];
 for(const file of files)fs.copyFileSync(path.join(out,file),path.join(revisionDir,file));
 fs.writeFileSync(path.join(out,'latest-revision.json'),JSON.stringify({revision,directory:revisionDir,files},null,2));
 console.log('FRESH PREVIEW: '+path.join(revisionDir,'ibiza-pair-preview.png'));
})().catch(e=>{console.error(e);process.exitCode=1});
