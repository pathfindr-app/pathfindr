const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),R=require('../prints/render');
const context={window:{}};for(const f of ['islands.js','maui-memories.js','maui-highlights.js','editorial-memories.js','island-samples.js'])vm.runInNewContext(fs.readFileSync('prints/'+f,'utf8'),context);
const data=require('../prints/data/maui.json'),design={...R.defaults,city:'maui',title:'MAUI',size:'8x10',roads:'none',townDetail:'essential',labelScale:.8,legend:true,memoryLayout:true,texture:false,markers:context.window.PrintIslandSamples('maui',data,context.window.PrintIslands.maui)};
test('approved Maui atlas edits apply across every palette and preserve the customer text',()=>{
 for(const theme of Object.keys(R.themes)){
  const markers=design.markers.map((m,i)=>({...m,...(i===0?{description:'A Maui place.',note:'Our first snorkel trip together.'}:{note:''})}));
  const svg=R.render(data,{...design,theme,markers});
  assert.ok(svg.includes('data-clean-personal-map="true"'),theme);
  assert.ok(!svg.includes('data-applied-review="icon:Elevation and ocean depth color key:0"'),theme);
  assert.ok(!svg.includes('data-applied-review="text:Lānaʻi:0"'),theme);
  assert.ok(svg.includes('Topography &amp; Bathymetry'),theme);
  assert.ok(svg.includes('data-scale-engraving="true"'),theme);
  assert.doesNotMatch(svg, /data-applied-review="text:Kahoʻolawe:0"/);
  assert.ok(svg.includes('fill="'+R.themes[theme].paper+'"'),theme);
  assert.ok(svg.includes('Our first snorkel trip together.'),theme);
  assert.ok(!/NaN[ ,"]|Infinity[ ,"]/.test(svg),theme);
 }
});
test('approved Maui atlas layout respects product scope and supported sizes',()=>{
 for(const size of Object.keys(R.sizes)){
  const svg=R.render(data,{...design,size});assert.ok(svg.includes('data-applied-review='),size);assert.ok(!/NaN[ ,"]/.test(svg));
  const standalone=R.render(data,{...design,size,legend:false,memoryLayout:false,markers:[]});assert.equal([...standalone.matchAll(/data-applied-review=/g)].length,34);assert.ok(!standalone.includes('data-applied-review="icon:Engraved north compass:0"'));
 }
 const oahu=R.render(require('../prints/data/oahu.json'),{...design,city:'oahu',title:'OʻAHU',markers:[]});assert.ok(oahu.includes('data-applied-review="icon:Engraved north compass:0"'));assert.ok(!oahu.includes('data-applied-review="text:Lānaʻi:0"'));
});

test('all Hawaiʻi personal atlases share the Maui header and middle template',()=>{
 for(const id of Object.keys(context.window.PrintIslands)){
  const map=require('../prints/data/'+id+'.json'),title=context.window.PrintIslands[id].name.toUpperCase();
  const svg=R.render(map,{...design,city:id,title,markers:[]});
  for(const key of ['icon:plumeria:0','icon:plumeria:1','text:Places & recollections:0','text:June 12–21, 2026:0','icon:Engraved north compass:0','icon:Scale of Miles:0','text:PLACES TO REMEMBER:0'])assert.ok(svg.includes('data-applied-review="'+R.escape(key)+'"'),id+' '+key);
  assert.ok(svg.includes('data-scale-engraving="true"'),id);assert.ok(svg.includes('Topography &amp; Bathymetry'),id);
  const standalone=R.render(map,{...design,city:id,title,legend:false,memoryLayout:false,markers:[]});assert.equal([...standalone.matchAll(/data-applied-review=/g)].length,id==='maui'?34:8,id);assert.ok(standalone.includes('Aloha ʻĀina'),id);assert.ok(standalone.includes('Land &amp; Ocean'),id);assert.ok(!standalone.includes('>June 12–21, 2026</text>'),id);
  const header=art=>art.slice(0,art.indexOf('<g clip-path=')).match(/data-applied-review="[^"]+" transform="[^"]+"/g);assert.deepEqual(header(standalone),header(svg),id+' shared header transforms');
 }
});
