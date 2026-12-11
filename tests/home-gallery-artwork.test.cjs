'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const A=require('../scripts/lib/print-artwork.cjs'),{rewrite}=require('../scripts/lib/home-gallery.cjs');
test('homepage cards use their exact product and palette with current image hashes',()=>{
 const cards=require('../prints/home-gallery.json');
 for(const {island,product,theme} of cards){
  const before=`<a href="/prints/builder?island=${island}&amp;product=${product}&amp;theme=${theme}"><div class="gallery-image gallery-map"><img src="/old.jpg?v=old" alt="Sample"></div></a>`;
  const after=rewrite(before),file=`prints/assets/home/${island}-${product}-${theme}.jpg`;
  assert.ok(after.includes('/'+file+'?v='+A.sha(fs.readFileSync(path.join(A.root,file))).slice(0,16)));
  assert.equal(rewrite(after),after);
  assert.equal(after.replace(/src="[^"]+"/,'src="old"'),before.replace(/src="[^"]+"/,'src="old"'));
 }
 assert.throws(()=>rewrite('<a href="/prints/builder?island=unknown&product=atlas&theme=moss"><div class="gallery-image gallery-map"><img src="/old.jpg">'),/missing from canonical/);
});
test('both Maui homepage proofs include both channels and atlas uses the saved placement',()=>{
 for(const file of ['maui-atlas-rosewood','maui-map-moss']){
  const svg=fs.readFileSync(path.join(A.root,'output/home-gallery',file+'.svg'),'utf8');
  for(const name of ['Kealaikahiki Channel','ʻAlalākeiki Channel'])assert.ok(svg.includes('data-marine-label="'+name+'"'),file+' '+name);
  if(file.includes('atlas'))assert.ok(svg.includes('data-applied-review="text:ʻAlalākeiki Channel:0"'));
 }
 assert.equal(A.R.implementedReview.revision,'9a25cbdfbef1f969b3e1f9d9dd0ee1b3360c9eef6ea7b47215009c610e89b64e');
});
