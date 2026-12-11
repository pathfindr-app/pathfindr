const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync('game.js','utf8');
function setup(reduced=false){
 const ring={value:0,style:{setProperty(k,v){ring.value=v;}}},elements={'round-score':{textContent:0},'current-score':{textContent:0},efficiency:{textContent:'0%',closest:()=>ring}};
 let resume,ticks=0;const env={document:{getElementById:id=>elements[id]},GameState:{currentRound:1,totalScore:1000},GameController:{phase:'results'},GamePhase:{RESULTS:'results'},matchMedia:()=>({matches:reduced}),SoundEngine:{tick(){ticks++;}},sleep:()=>new Promise(r=>resume=r)};
 vm.runInNewContext(source.slice(source.indexOf('async function animateScoreCountUp('),source.indexOf('// snapPathToRoads() removed')),env);
 return {env,elements,ring,ticks:()=>ticks,resume:()=>resume()};
}
test('leaving results cancels the count-up before it can overwrite the next round HUD',async()=>{
 const x=setup(),pending=x.env.animateScoreCountUp(1000,100);assert.equal(x.ticks(),1);
 x.env.GameController.phase='playing';x.env.GameState.currentRound=2;x.elements['current-score'].textContent=1000;x.resume();await pending;
 assert.equal(x.elements['current-score'].textContent,1000);assert.equal(x.ticks(),1);
});
test('reduced motion sets the exact final score, percentage and dial without a timer loop',async()=>{
 const x=setup(true);await x.env.animateScoreCountUp(1000,97.6);assert.equal(x.ticks(),0);assert.equal(x.elements['round-score'].textContent,1000);assert.equal(x.elements.efficiency.textContent,'98%');assert.equal(x.ring.value,97.6);
});
