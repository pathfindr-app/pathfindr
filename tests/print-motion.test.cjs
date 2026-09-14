const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
function harness(reduce=false){
 const animations=[],media={matches:reduce,addEventListener(_,fn){this.change=fn;}};
 class Element{
  constructor(){this.children=[];this.style={};this.attrs={};this.classes=new Set();this.classList={add:v=>this.classes.add(v)};}
  getClientRects(){return [{}]} getBoundingClientRect(){return {left:0,top:0,width:100,height:120}}
  querySelector(){return this.children.find(c=>!c.classes.has('artwork-outgoing'))}
  querySelectorAll(){return this.children.filter(c=>c.classes.has('artwork-outgoing'))}
  append(el){el.parent=this;this.children.push(el)} replaceChildren(el){this.children=[];this.append(el)}
  remove(){if(this.parent)this.parent.children=this.parent.children.filter(c=>c!==this)}
  setAttribute(k,v){this.attrs[k]=v}
  animate(frames,options){let resolve,reject;const finished=new Promise((yes,no)=>{resolve=yes;reject=no});const a={frames,options,finished,cancel(){reject(new Error('cancelled'))},finish:resolve};animations.push(a);return a;}
 }
 const ctx={window:{},matchMedia:()=>media,document:{querySelectorAll:()=>[]}};
 vm.runInNewContext(fs.readFileSync(require.resolve('../prints/shop-motion.js'),'utf8'),ctx);
 return {motion:ctx.window.PrintMotion,Element,animations,media};
}
test('rapid palette replacement keeps latest artwork and removes outgoing bitmaps',async()=>{
 const {motion,Element,animations}=harness(),container=new Element(),first=new Element(),second=new Element(),latest=new Element();container.append(first);
 motion.replaceArtwork(container,second,true);assert.equal(container.children.length,2);assert.equal(first.attrs['aria-hidden'],'true');
 motion.replaceArtwork(container,latest,true);assert.equal(container.children.length,2);assert.equal(container.children.includes(first),false);
 for(const a of animations)a.finish();await Promise.resolve();await Promise.resolve();assert.deepEqual(container.children,[latest]);
});
test('reduced motion replaces artwork immediately and skips panel movement',()=>{
 const {motion,Element,animations}=harness(true),container=new Element(),next=new Element();container.append(new Element());motion.replaceArtwork(container,next,true);motion.reveal(container,-1);assert.deepEqual(container.children,[next]);assert.equal(animations.length,0);
});
test('enabling reduced motion settles an in-flight palette change',async()=>{
 const {motion,Element,animations,media}=harness(),container=new Element(),next=new Element();container.append(new Element());motion.replaceArtwork(container,next,true);assert.equal(animations.length,1);media.matches=true;media.change();await Promise.resolve();await Promise.resolve();assert.deepEqual(container.children,[next]);
});
