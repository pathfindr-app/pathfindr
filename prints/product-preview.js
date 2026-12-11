/* Canonical artwork, supplier frame photography and physical product dimensions. */
(function(root){
 'use strict';
 const sizes={'8x10':[203.2,254],'12x16':[304.8,406.4],'18x24':[457.2,609.6],'20x28':[508,711.2],'24x28':[609.6,711.2],'36x42':[914.4,1066.8]};
 // Pixel boundaries measured on Prodigi's published Classic frame blanks, at 1250px.
 const frames={black:{outer:[238,95,1014,1155],inner:[282,140,969,1110]},white:{outer:[238,95,1014,1155],inner:[282,140,969,1110]},natural:{outer:[238,95,1014,1155],inner:[282,140,969,1110]},brown:{outer:[257,136,993,1091],inner:[305,184,946,1044]}};
 function geometry(size,format){const [width,height]=sizes[size]||sizes['12x16'];return {width,height,frame:format==='framed'?20:0,depth:format==='canvas'?38:format==='framed'?22:0};}
 const images=new Map();
 function load(src){if(src.startsWith('blob:')||src.startsWith('data:'))return new Promise((resolve,reject)=>{const i=new Image();i.onload=()=>resolve(i);i.onerror=reject;i.src=src;});if(!images.has(src))images.set(src,new Promise((resolve,reject)=>{const i=new Image();i.onload=()=>resolve(i);i.onerror=()=>{images.delete(src);reject(Error('Product preview image unavailable'));};i.src=src;}));return images.get(src);}
 function patch(ctx,img,sx,sy,sw,sh,dx,dy,dw,dh){ctx.drawImage(img,sx,sy,sw,sh,dx,dy,dw,dh);}
 function frame(ctx,img,color,x,y,w,h,b){const f=frames[color]||frames.natural,o=f.outer,i=f.inner,sx=[o[0],i[0],i[2],o[2]],sy=[o[1],i[1],i[3],o[3]],dx=[x-b,x,x+w,x+w+b],dy=[y-b,y,y+h,y+h+b];for(let r=0;r<3;r++)for(let c=0;c<3;c++){if(r===1&&c===1)continue;patch(ctx,img,sx[c],sy[r],sx[c+1]-sx[c],sy[r+1]-sy[r],dx[c],dy[r],dx[c+1]-dx[c],dy[r+1]-dy[r]);}}
 function polygon(ctx,points,color){ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fillStyle=color;ctx.fill();}
 async function render(artSrc,design,paper,view="room"){
  const g=geometry(design.size,design.deliveryFormat),isFrame=design.deliveryFormat==='framed',isCanvas=design.deliveryFormat==='canvas';
  const [art,material]=await Promise.all([load(artSrc),isFrame?load('/prints/assets/product-templates/frame-'+design.frameColor+'.png'):isCanvas?load('/prints/assets/supplier/canvas-texture.jpg'):Promise.resolve(null)]);
  const room=view==='room',scene=room?await load('/prints/assets/mockups/living-room-wall-v2.png'):null;
  const scale=room?(1587*.7046)/(84*25.4):900/(g.height+g.frame*2),w=g.width*scale,h=g.height*scale,b=g.frame*scale,d=g.depth*scale;
  const c=document.createElement('canvas');c.width=room?1587:1100;c.height=room?991:1100;const ctx=c.getContext('2d');ctx.imageSmoothingQuality='high';
  ctx.fillStyle='#eeeae2';ctx.fillRect(0,0,c.width,c.height);if(room)ctx.drawImage(scene,0,0,c.width,c.height);
  const centerX=room?761:550,centerY=room?325:550;
  if(isCanvas&&!room){
   // Orthographic product view: dimensions stay in millimetres before projection.
   const angle=25*Math.PI/180,co=Math.cos(angle),si=Math.sin(angle),tilt=.075;
   const fw=w*co,side=d*si,x=centerX-(fw+side)/2+side,y=centerY-(h+fw*tilt)/2;
   const front=[[x,y],[x+fw,y+fw*tilt],[x+fw,y+h+fw*tilt],[x,y+h]],back=[[x-side,y+side*.22],[x,y],[x,y+h],[x-side,y+h+side*.22]];
   ctx.save();ctx.shadowColor='#26302555';ctx.shadowBlur=28;ctx.shadowOffsetX=10;ctx.shadowOffsetY=17;polygon(ctx,[back[0],front[1],front[2],back[3]],paper);ctx.restore();
   polygon(ctx,back,paper);
   ctx.save();ctx.beginPath();back.forEach(([a,b],i)=>i?ctx.lineTo(a,b):ctx.moveTo(a,b));ctx.closePath();ctx.clip();ctx.globalAlpha=.13;ctx.globalCompositeOperation='multiply';ctx.drawImage(material,x-side,y,side,h+side*.22);ctx.globalAlpha=.16;ctx.fillStyle='#20271e';ctx.fillRect(x-side,y,side,h+side*.22);ctx.restore();
   ctx.save();ctx.transform(co,co*tilt,0,1,x,y);ctx.drawImage(art,0,0,w,h);ctx.restore();
   c.dataset.front=JSON.stringify(front);c.dataset.sideWidthMm='38';
  }else{
   const x=centerX-w/2,y=centerY-h/2;
   ctx.save();ctx.shadowColor='#28342b44';ctx.shadowBlur=isFrame?18:9;ctx.shadowOffsetX=5;ctx.shadowOffsetY=isFrame?12:6;ctx.fillStyle=paper;ctx.fillRect(x-b,y-b,w+2*b,h+2*b);ctx.restore();
   if(isCanvas){ctx.fillStyle=paper;ctx.fillRect(x-2,y,w+2,h);}
   ctx.fillStyle=paper;ctx.fillRect(x,y,w,h);
   const artRatio=(art.naturalWidth||art.width)/(art.naturalHeight||art.height),boxRatio=w/h;
   if(Math.abs(artRatio-boxRatio)>0.015){const dw=artRatio>boxRatio?w:h*artRatio,dh=artRatio>boxRatio?w/artRatio:h;ctx.drawImage(art,x+(w-dw)/2,y+(h-dh)/2,dw,dh);}else{ctx.drawImage(art,x,y,w,h);}
   if(isFrame)frame(ctx,material,design.frameColor,x,y,w,h,b);
  }
  const image=new Image();image.alt=(isFrame?design.frameColor+' framed print':isCanvas?'Wrapped canvas':'Unframed print')+' product preview';image.src=c.toDataURL('image/jpeg',.92);await image.decode();image.dataset.view=view;image.dataset.artworkWidthPx=String(w);image.dataset.sofaWidthPx=room?String(1587*.7046):'';image.dataset.format=design.deliveryFormat;image.dataset.theme=design.theme;image.dataset.size=design.size;image.dataset.frameColor=design.frameColor;image.dataset.depthMm=String(g.depth);image.dataset.frameWidthMm=String(g.frame);return image;
 }
 function preload(design){if(typeof Image==='undefined')return;load('/prints/assets/mockups/living-room-wall-v2.png').catch(()=>{});if(design?.deliveryFormat==='framed'&&design.frameColor)load('/prints/assets/product-templates/frame-'+design.frameColor+'.png').catch(()=>{});else if(design?.deliveryFormat==='canvas')load('/prints/assets/supplier/canvas-texture.jpg').catch(()=>{});}
 const api={geometry,render,preload,roomScale:{sofaWidthInches:84,sofaWidthPixels:1587*.7046}};if(typeof module!=='undefined')module.exports=api;else root.PrintProductPreview=api;
})(typeof window!=='undefined'?window:this);
