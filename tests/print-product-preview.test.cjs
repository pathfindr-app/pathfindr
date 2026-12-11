const test=require('node:test'),assert=require('node:assert/strict');
const P=require('../prints/product-preview.js');
test('room scale is fixed while selected print dimensions change',()=>{
 const pxPerInch=P.roomScale.sofaWidthPixels/P.roomScale.sofaWidthInches;
 const widths=['8x10','12x16','18x24'].map(size=>P.geometry(size,'framed').width/25.4*pxPerInch);
 assert.ok(Math.abs(widths[2]/widths[0]-18/8)<1e-10);
 assert.ok(Math.abs(widths[1]/widths[0]-12/8)<1e-10);
});
test('all sizes use supplier 20mm frame profile and 38mm canvas depth',()=>{
 for(const size of ['8x10','12x16','18x24']){
  const frame=P.geometry(size,'framed'),canvas=P.geometry(size,'canvas'),paper=P.geometry(size,'print');
  assert.equal(frame.frame,20);assert.equal(frame.depth,22);assert.equal(canvas.depth,38);assert.equal(canvas.frame,0);assert.equal(paper.depth,0);assert.equal(paper.frame,0);
  assert.equal(frame.width,canvas.width);assert.equal(frame.height,canvas.height);
 }
});
