const test=require('node:test'),assert=require('node:assert/strict'),R=require('../prints/render');
test('public proof has one discreet edge mark while purchased artwork stays clean',()=>{
 const clean=R.render(require('../prints/data/maui.json'),{...R.defaults,city:'maui',title:'MAUI'});
 const proof=R.watermark(clean);
 assert.equal((proof.match(/>Pathfindr · Preview<\/text>/g)||[]).length,1);
 assert.ok(!proof.includes('>SAMPLE</text>'));
 assert.ok(!clean.includes('data-preview-watermark'));
 assert.equal(R.watermark(proof),proof);
 assert.equal(proof.replace(/<g data-preview-watermark="true"[\s\S]*?<\/g><\/svg>$/,'</svg>'),clean);
});
test('personal atlas places fill stable slots down the left column then the right',()=>{
 const data=require('../prints/data/maui.json');
 for(const count of [2,5,6,10]){
  const markers=Array.from({length:count},(_,i)=>({label:'Stop '+(i+1),pos:[-156.4,20.8],description:'A place.',note:''}));
  const svg=R.render(data,{...R.defaults,city:'maui',title:'MAUI',memoryLayout:true,legend:true,climate:false,gazetteer:false,markers});
  const headings=[...svg.matchAll(/data-memory-heading="true" data-memory-column="(\d)" data-memory-row="(\d)" aria-label="Stop (\d+)"/g)];
  assert.equal(headings.length,count);for(const [,col,row,n]of headings){assert.equal(+col,Math.floor((+n-1)/5));assert.equal(+row,(+n-1)%5);}
 }
});
