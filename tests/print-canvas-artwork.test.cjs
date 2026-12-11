const {test}=require('node:test'),assert=require('node:assert/strict'),sharp=require('sharp'),R=require('../prints/render'),Canvas=require('../prints/canvas-finish'),{rasterize}=require('../prints/server/artwork.cjs');
test('canvas wraps add solid palette margins without cropping or stretching the front',async()=>{
 for(const size of Object.keys(R.sizes)){
  const design={size,theme:'moss',deliveryFormat:'canvas'},s=Canvas.specification(design);
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+s.frontWidth+'" height="'+s.frontHeight+'"><rect width="100%" height="100%" fill="#fff"/><rect x="0" y="0" width="60" height="60" fill="#f00"/><rect x="'+(s.frontWidth-60)+'" y="'+(s.frontHeight-60)+'" width="60" height="60" fill="#00f"/></svg>';
  const product={width:s.frontWidth,height:s.frontHeight},front=await rasterize(svg,product,{...design,deliveryFormat:'print'}),wrapped=await rasterize(svg,product,design);
  const info=await sharp(wrapped).metadata();assert.equal(info.width,s.width);assert.equal(info.height,s.height);
  const center=await sharp(wrapped).extract({left:s.bleed,top:s.bleed,width:s.frontWidth,height:s.frontHeight}).raw().toBuffer();assert.deepEqual(center,await sharp(front).raw().toBuffer(),size+' complete front pixels');
  const {data,info:raw}=await sharp(wrapped).raw().toBuffer({resolveWithObject:true}),rgb=s.color.match(/\w\w/g).map(x=>parseInt(x,16));
  for(const [x,y] of [[0,0],[s.width-1,s.height-1],[s.bleed-1,s.height/2],[s.width-s.bleed,s.height/2],[s.width/2,s.bleed-1],[s.width/2,s.height-s.bleed]])assert.deepEqual([...data.slice((y*s.width+x)*raw.channels,(y*s.width+x)*raw.channels+3)],rgb,size+' solid edge');
 }
});
test('all palettes use their paper tone, independent of island, edition and frame',()=>{
 for(const [theme,colors] of Object.entries(R.themes))for(const city of ['maui','oahu','kauai','hawaii','molokai','lanai','niihau','kahoolawe','ibiza'])for(const legend of [true,false])assert.equal(Canvas.specification({theme,city,legend,size:'8x10',frameColor:'black'}).color,colors.paper);
});
