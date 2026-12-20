/* Canonical artwork, supplier frame photography and physical product dimensions. */
(function(root){
 'use strict';
 const sizes={'8x10':[203.2,254],'12x16':[304.8,406.4],'12x18':[304.8,457.2],'18x12':[457.2,304.8],'16x20':[406.4,508],'a3':[297,420],'18x24':[457.2,609.6],'20x24':[508,609.6],'20x28':[508,711.2],'24x28':[609.6,711.2],'24x36':[609.6,914.4],'36x24':[914.4,609.6],'28x40':[711.2,1016],'30x45':[762,1143],'45x30':[1143,762],'36x42':[914.4,1066.8]};
 // Pixel boundaries measured on Prodigi's published Classic frame blanks, at 1250px.
 const frames={black:{outer:[238,95,1014,1155],inner:[282,140,969,1110]},white:{outer:[238,95,1014,1155],inner:[282,140,969,1110]},natural:{outer:[238,95,1014,1155],inner:[282,140,969,1110]},brown:{outer:[257,136,993,1091],inner:[305,184,946,1044]}};
 const scenes={
  classic:{src:'/prints/assets/mockups/living-room-wall-v2.png',width:1587,height:991,sofaWidthInches:84,sofaWidthPixels:1587*.7046,centerX:761,centerY:337,sofaTopPx:595,topClearPx:80},
  studio:{src:'/prints/assets/mockups/studio-room-tall-v1.jpg',width:1280,height:960,sofaWidthInches:84,sofaWidthPixels:784*(1280/1152),centerX:575*(1280/1152),centerY:278*(1280/1152),sofaTopPx:553*(1280/1152),topClearPx:0}
 };
 function geometry(size,format){const [width,height]=sizes[size]||sizes['12x16'];return {width,height,frame:format==='framed'?20:0,depth:format==='canvas'?38:format==='framed'?22:0};}
 function resolveRoomScene(design,g){if(design?.roomScene==='studio'||design?.roomScene==='classic')return scenes[design.roomScene];return (g.height+g.frame*2)>660?scenes.studio:scenes.classic;}
 function roomPlacement(size,format,roomScene){const g=geometry(size,format),sc=resolveRoomScene({roomScene},g),scale=sc.sofaWidthPixels/(sc.sofaWidthInches*25.4),w=g.width*scale,h=g.height*scale,b=g.frame*scale,outerW=w+2*b,outerH=h+2*b,left=sc.centerX-outerW/2,top=sc.centerY-outerH/2;return {scene:sc,scale,artworkWidthPx:w,artworkHeightPx:h,framePx:b,outerWidthPx:outerW,outerHeightPx:outerH,leftPx:left,topPx:top,rightPx:left+outerW,bottomPx:top+outerH,topClearancePx:top-sc.topClearPx,sofaClearancePx:sc.sofaTopPx-(top+outerH)};}
 const images=new Map();
 function load(src){if(src.startsWith('blob:')||src.startsWith('data:'))return new Promise((resolve,reject)=>{const i=new Image();i.onload=()=>resolve(i);i.onerror=reject;i.src=src;});if(!images.has(src))images.set(src,new Promise((resolve,reject)=>{const i=new Image();i.onload=()=>resolve(i);i.onerror=()=>{images.delete(src);reject(Error('Product preview image unavailable'));};i.src=src;}));return images.get(src);}
 function patch(ctx,img,sx,sy,sw,sh,dx,dy,dw,dh){ctx.drawImage(img,sx,sy,sw,sh,dx,dy,dw,dh);}
 function frame(ctx,img,color,x,y,w,h,b){const f=frames[color]||frames.natural,o=f.outer,i=f.inner,sx=[o[0],i[0],i[2],o[2]],sy=[o[1],i[1],i[3],o[3]],dx=[x-b,x,x+w,x+w+b],dy=[y-b,y,y+h,y+h+b];for(let r=0;r<3;r++)for(let c=0;c<3;c++){if(r===1&&c===1)continue;patch(ctx,img,sx[c],sy[r],sx[c+1]-sx[c],sy[r+1]-sy[r],dx[c],dy[r],dx[c+1]-dx[c],dy[r+1]-dy[r]);}}
 function polygon(ctx,points,color){ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fillStyle=color;ctx.fill();}
 async function render(artSrc,design,paper,view="room"){
  const g=geometry(design.size,design.deliveryFormat),isFrame=design.deliveryFormat==='framed',isCanvas=design.deliveryFormat==='canvas';
  const room=view==='room',roomCfg=room?resolveRoomScene(design,g):null;
  const [art,material,scene]=await Promise.all([load(artSrc),isFrame?load('/prints/assets/product-templates/frame-'+design.frameColor+'.png'):isCanvas?load('/prints/assets/supplier/canvas-texture.jpg'):Promise.resolve(null),room?load(roomCfg.src):Promise.resolve(null)]);
  const isStudioRoom=room&&roomCfg===scenes.studio;
  const scale=room?roomCfg.sofaWidthPixels/(roomCfg.sofaWidthInches*25.4):Math.min(900/(g.height+g.frame*2),920/(g.width+g.frame*2)),rawW=g.width*scale,rawH=g.height*scale,w=isStudioRoom?Math.round(rawW):rawW,h=isStudioRoom?Math.round(rawH):rawH,b=g.frame*scale,d=g.depth*scale;
  const c=document.createElement('canvas');c.width=room?roomCfg.width:1100;c.height=room?roomCfg.height:1100;const ctx=c.getContext('2d');ctx.imageSmoothingQuality='high';
  ctx.fillStyle='#eeeae2';ctx.fillRect(0,0,c.width,c.height);if(room)ctx.drawImage(scene,0,0,c.width,c.height);
  const centerX=room?roomCfg.centerX:550,centerY=room?roomCfg.centerY:550;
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
   const fx=isStudioRoom?Math.round(centerX-(w+2*b)/2):centerX-(w+2*b)/2,fy=isStudioRoom?Math.round(centerY-(h+2*b)/2):centerY-(h+2*b)/2,x=fx+b,y=fy+b;
   ctx.save();ctx.shadowColor=isFrame?'rgba(26,34,28,0.27)':'rgba(34,32,26,0.20)';ctx.shadowBlur=isFrame?24:14;ctx.shadowOffsetX=isFrame?6:3.6;ctx.shadowOffsetY=isFrame?14:7.2;ctx.fillStyle=paper;ctx.fillRect(fx+(isFrame?1:0),fy+(isFrame?1:0),w+2*b-(isFrame?2:0),h+2*b-(isFrame?2:0));ctx.restore();
   ctx.save();ctx.shadowColor=isFrame?'rgba(18,24,20,0.18)':'rgba(24,24,20,0.16)';ctx.shadowBlur=isFrame?6:3.5;ctx.shadowOffsetX=isFrame?2:1.1;ctx.shadowOffsetY=isFrame?4:2;ctx.fillStyle=paper;ctx.fillRect(fx+(isFrame?1:0),fy+(isFrame?1:0),w+2*b-(isFrame?2:0),h+2*b-(isFrame?2:0));ctx.restore();
   if(isCanvas){ctx.fillStyle=paper;ctx.fillRect(x-2,y,w+2,h);}
   ctx.fillStyle=paper;ctx.fillRect(x,y,w,h);
   const artRatio=(art.naturalWidth||art.width)/(art.naturalHeight||art.height),boxRatio=w/h;
   if(Math.abs(artRatio-boxRatio)>0.004){const dw=artRatio>boxRatio?w:h*artRatio,dh=artRatio>boxRatio?w/artRatio:h;ctx.drawImage(art,x+(w-dw)/2,y+(h-dh)/2,dw,dh);}else{ctx.drawImage(art,x,y,w,h);}
   if(isFrame){
    if(isStudioRoom){
     ctx.save();const gSheen=ctx.createLinearGradient(x,y,x+w,y+h);gSheen.addColorStop(0,'rgba(255,252,245,0)');gSheen.addColorStop(.24,'rgba(255,253,248,0.09)');gSheen.addColorStop(.42,'rgba(255,253,248,0.03)');gSheen.addColorStop(.65,'rgba(255,252,245,0)');gSheen.addColorStop(1,'rgba(30,26,20,0.05)');ctx.fillStyle=gSheen;ctx.fillRect(x,y,w,h);ctx.restore();
     ctx.strokeStyle='rgba(20,24,20,0.14)';ctx.lineWidth=1;ctx.strokeRect(x+.5,y+.5,w-1,h-1);
    }
    frame(ctx,material,design.frameColor,x,y,w,h,b);
   }else if(!isCanvas){
    if(isStudioRoom){
     ctx.save();const pSheen=ctx.createLinearGradient(x,y,x+w,y+h);pSheen.addColorStop(0,'rgba(255,252,245,0.06)');pSheen.addColorStop(.48,'rgba(255,252,245,0)');pSheen.addColorStop(1,'rgba(32,28,22,0.05)');ctx.fillStyle=pSheen;ctx.fillRect(x,y,w,h);ctx.restore();
    }
    ctx.strokeStyle='rgba(255,253,248,0.72)';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x+.5,y+h-.5);ctx.lineTo(x+.5,y+.5);ctx.lineTo(x+w-.5,y+.5);ctx.stroke();
    ctx.strokeStyle='rgba(115,108,94,0.24)';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x+w-.5,y+1);ctx.lineTo(x+w-.5,y+h-.5);ctx.lineTo(x+1,y+h-.5);ctx.stroke();
   }
  }
  const image=new Image();image.alt=(isFrame?design.frameColor+' framed print':isCanvas?'Wrapped canvas':'Unframed print')+' product preview';image.src=c.toDataURL('image/jpeg',.92);await image.decode();image.dataset.view=view;image.dataset.artworkWidthPx=String(rawW);image.dataset.artworkHeightPx=String(rawH);image.dataset.sofaWidthPx=room?String(roomCfg.sofaWidthPixels):'';image.dataset.roomScene=room?(roomCfg===scenes.studio?'studio':'classic'):'';image.dataset.format=design.deliveryFormat;image.dataset.theme=design.theme;image.dataset.size=design.size;image.dataset.frameColor=design.frameColor;image.dataset.depthMm=String(g.depth);image.dataset.frameWidthMm=String(g.frame);return image;
 }
 function preload(design){if(typeof Image==='undefined')return;const g=geometry(design?.size,design?.deliveryFormat),sceneSrc=resolveRoomScene(design,g).src;load(sceneSrc).catch(()=>{});if(design?.deliveryFormat==='framed'&&design.frameColor)load('/prints/assets/product-templates/frame-'+design.frameColor+'.png').catch(()=>{});else if(design?.deliveryFormat==='canvas')load('/prints/assets/supplier/canvas-texture.jpg').catch(()=>{});}
 const api={geometry,resolveRoomScene,roomPlacement,render,preload,roomScale:{sofaWidthInches:scenes.classic.sofaWidthInches,sofaWidthPixels:scenes.classic.sofaWidthPixels},studioRoomScale:{sofaWidthInches:scenes.studio.sofaWidthInches,sofaWidthPixels:scenes.studio.sofaWidthPixels,width:scenes.studio.width,height:scenes.studio.height,centerX:scenes.studio.centerX,centerY:scenes.studio.centerY,sofaTopPx:scenes.studio.sofaTopPx,topClearPx:scenes.studio.topClearPx}};if(typeof module!=='undefined')module.exports=api;else root.PrintProductPreview=api;
})(typeof window!=='undefined'?window:this);
