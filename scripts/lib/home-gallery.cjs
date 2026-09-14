'use strict';
const fs=require('node:fs'),path=require('node:path');
const A=require('./print-artwork.cjs');
function rewrite(html){
 let count=0;
 const result=html.replace(/(<a href="([^"]+)"><div class="gallery-image gallery-map"><img src=")[^"]+("[^>]*>)/g,(all,before,href,after)=>{
  const url=new URL(href.replace(/&amp;/g,'&'),'https://www.pathfindr.world'),island=url.searchParams.get('island'),product=url.searchParams.get('product'),theme=url.searchParams.get('theme');
  const entry=require('../../prints/home-gallery.json').find(e=>e.island===island&&e.product===product&&e.theme===theme);
  if(!entry)throw Error('Homepage product is missing from canonical artwork: '+href);
  const file=`prints/assets/home/${island}-${product}-${theme}.jpg`,hash=A.sha(fs.readFileSync(path.join(A.root,file)));
  count++;return before+'/'+file+'?v='+hash.slice(0,16)+after;
 });
 if(!count||count!==(html.match(/class="gallery-image gallery-map"/g)||[]).length)throw Error('Homepage map cards were not all matched.');
 return result;
}
module.exports={rewrite};
