'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),sharp=require('sharp');
const A=require('../scripts/lib/print-artwork.cjs');
test('Both Maui channels remain in every Personal Atlas palette and size',()=>{
 const data=require('../prints/data/maui.json');
 for(const theme of Object.keys(A.R.themes))for(const size of Object.keys(A.R.sizes)){
  const design=A.R.productDesign('maui',A.catalog.maui,true,{theme,size,markers:[]});
  const svg=A.R.render(data,design);
  for(const channel of ['Kealaikahiki Channel','ʻAlalākeiki Channel'])assert.ok(svg.includes('data-marine-label="'+channel+'"'),theme+' '+size+' '+channel);
 }
});
test('all catalog editions use the product defaults and registered source, including Ibiza',()=>{
 for(const [id,meta]of Object.entries(A.catalog))for(const personal of [true,false]){
  const d=A.R.productDesign(id,meta,personal);
  assert.equal(d.city,id);assert.equal(d.memoryLayout,personal);assert.equal(d.legend,personal);assert.equal(d.labelScale,meta.defaults?.[personal?'atlas':'map']?.labelScale??.75);
  assert.ok(fs.existsSync(path.join(A.root,A.dataPath(id))));
 }
 assert.equal(A.dataPath('ibiza'),'prints/data/editions/ibiza.json');
});
test('publication check rejects changed sources and altered output files',()=>{
 const m=JSON.parse(fs.readFileSync(path.join(A.root,'prints/launch/artwork-manifest.json')));
 assert.doesNotThrow(()=>A.check(m));
 const stale=structuredClone(m);stale.sources['prints/render.js']='outdated';assert.throws(()=>A.check(stale),/Artwork source changed/);
 const changed=structuredClone(m);changed.files[0].sha256='retouched';assert.throws(()=>A.check(changed),/modified artwork/);
});
test('all four campaign faces exactly match native product pixels and preserve Smith Ohana',async()=>{
 const m=JSON.parse(fs.readFileSync(path.join(A.root,'prints/launch/artwork-manifest.json')));
 const cards=m.files.filter(f=>f.path.endsWith('-product.png'));
 assert.equal(cards.length,4);
 for(const c of cards){
  const {svg}=A.artwork('maui',c.design.memoryLayout,c.design);
  assert.equal(A.sha(svg),c.artworkSha256);assert.match(svg,/Smith Ohana/);assert.equal(c.design.frameColor,'natural');
  const expected=await sharp(Buffer.from(svg)).resize(1050,1400).removeAlpha().raw().toBuffer();
  const actual=await sharp(path.join(A.root,c.path)).extract({left:275,top:100,width:1050,height:1400}).removeAlpha().raw().toBuffer();
  assert.ok(actual.equals(expected),c.path+' must preserve every artwork pixel');
 }
});
