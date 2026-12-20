const test=require('node:test'),assert=require('node:assert/strict');
const P=require('../prints/product-preview.js');
test('room scale is fixed while selected print dimensions change',()=>{
 const pxPerInch=P.roomScale.sofaWidthPixels/P.roomScale.sofaWidthInches;
 const widths=['8x10','12x16','18x24'].map(size=>P.geometry(size,'framed').width/25.4*pxPerInch);
 assert.ok(Math.abs(widths[2]/widths[0]-18/8)<1e-10);
 assert.ok(Math.abs(widths[1]/widths[0]-12/8)<1e-10);
});
test('all sizes use supplier 20mm frame profile and 38mm canvas depth',()=>{
 for(const size of ['8x10','12x16','18x24','18x12','36x24','45x30','12x18','24x36','30x45','a3','20x28','28x40','16x20','24x28','36x42']){
  const frame=P.geometry(size,'framed'),canvas=P.geometry(size,'canvas'),paper=P.geometry(size,'print');
  assert.equal(frame.frame,20);assert.equal(frame.depth,22);assert.equal(canvas.depth,38);assert.equal(canvas.frame,0);assert.equal(paper.depth,0);assert.equal(paper.frame,0);
  assert.equal(frame.width,canvas.width);assert.equal(frame.height,canvas.height);
 }
});
test('all studio sizes keep exact physical ratios and clear sofa and top edge in studio room',()=>{
 const pxPerIn=P.studioRoomScale.sofaWidthPixels/P.studioRoomScale.sofaWidthInches;
 const studioCases=[
  ['18x12','framed',18,12],['36x24','framed',36,24],['45x30','print',45,30],
  ['12x18','framed',12,18],['24x36','framed',24,36],['30x45','print',30,45],
  ['a3','framed',297/25.4,420/25.4],['20x28','framed',20,28],['28x40','framed',28,40],
  ['16x20','print',16,20],['24x28','print',24,28],['36x42','print',36,42]
 ];
 for(const [size,format,wIn,hIn] of studioCases){
  const p=P.roomPlacement(size,format,'studio');
  assert.ok(Math.abs(p.artworkWidthPx-wIn*pxPerIn)<1e-6,`${size} width px mismatch`);
  assert.ok(Math.abs(p.artworkHeightPx-hIn*pxPerIn)<1e-6,`${size} height px mismatch`);
  assert.ok(p.topClearancePx>=65,`${size} top clearance too small: ${p.topClearancePx}`);
  assert.ok(p.sofaClearancePx>=65,`${size} sofa clearance too small: ${p.sofaClearancePx}`);
  assert.ok(p.leftPx>120&&p.rightPx<P.studioRoomScale.width-120,`${size} horizontal wall clearance`);
 }
 const s18=P.roomPlacement('18x12','print','studio');
 const s36=P.roomPlacement('36x24','print','studio');
 const s45=P.roomPlacement('45x30','print','studio');
 assert.ok(Math.abs(s36.artworkWidthPx/s18.artworkWidthPx-2.0)<1e-10);
 assert.ok(Math.abs(s45.artworkWidthPx/s18.artworkWidthPx-2.5)<1e-10);
});
test('default room scene routing preserves classic builder room and auto-routes tall prints to studio room',()=>{
 for(const size of ['8x10','12x16','18x24']){
  assert.equal(P.resolveRoomScene({size,deliveryFormat:'framed'},P.geometry(size,'framed')).src,'/prints/assets/mockups/living-room-wall-v2.png');
  assert.equal(P.roomPlacement(size,'framed').scene.src,'/prints/assets/mockups/living-room-wall-v2.png');
 }
 for(const size of ['24x36','28x40','30x45','36x42']){
  assert.equal(P.resolveRoomScene({size,deliveryFormat:'print'},P.geometry(size,'print')).src,'/prints/assets/mockups/studio-room-tall-v1.jpg');
  assert.equal(P.roomPlacement(size,'print').scene.src,'/prints/assets/mockups/studio-room-tall-v1.jpg');
 }
 assert.equal(P.resolveRoomScene({size:'18x12',deliveryFormat:'framed',roomScene:'studio'},P.geometry('18x12','framed')).src,'/prints/assets/mockups/studio-room-tall-v1.jpg');
});
