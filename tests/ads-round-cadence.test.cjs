const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');

function ads({adFree=false,initial={}}={}){
 const store=new Map(Object.entries(initial));
 const env={console,localStorage:{getItem:key=>store.get(key)||null,setItem:(key,value)=>store.set(key,String(value))},PathfindrConfig:{platform:'web',ads:{interstitialEveryRounds:10},isAdFree:()=>adFree}};
 vm.runInNewContext(`${fs.readFileSync('ads.js','utf8')}\nthis.ads=PathfindrAds;`,env);
 return {ads:env.ads,store};
}

test('free solo pacing claims one interstitial exactly every ten completed rounds across sessions',()=>{
 const first=ads();
 for(let i=0;i<9;i++){assert.equal(first.ads.recordCompletedRound(),i+1);assert.equal(first.ads.takeInterstitialDue(),false);}
 assert.equal(first.ads.recordCompletedRound(),10);assert.equal(first.ads.takeInterstitialDue(),true);assert.equal(first.ads.takeInterstitialDue(),false);
 const resumed=ads({initial:Object.fromEntries(first.store)});
 for(let i=0;i<9;i++){resumed.ads.recordCompletedRound();assert.equal(resumed.ads.takeInterstitialDue(),false);}
 resumed.ads.recordCompletedRound();assert.equal(resumed.ads.takeInterstitialDue(),true);
});

test('ad-free users never advance or claim an ad cadence',()=>{
 const x=ads({adFree:true});assert.equal(x.ads.recordCompletedRound(),0);assert.equal(x.ads.takeInterstitialDue(),false);assert.equal(x.store.size,0);
});

test('visualizer has entitlement checks at selector and central entry point',()=>{
 const source=fs.readFileSync('game.js','utf8');
 const start=source.slice(source.indexOf('function startVisualizerMode()'),source.indexOf('function updateVisualizerUI('));
 let prompt='';const env={checkPremiumAccess:()=>false,showPremiumRequired:name=>{prompt=name;},window:{}};
 vm.runInNewContext(start,env);assert.equal(env.startVisualizerMode(),false);assert.equal(prompt,'Visualizer');
 const selector=source.slice(source.indexOf('function selectGameMode(mode)'),source.indexOf('// =============================================================================\n// VISUALIZER MODE'));
 prompt='';const selectEnv={StreamConfig:{enabled:true},checkPremiumAccess:()=>false,showPremiumRequired:name=>{prompt=name;},PathfindrAuth:{isLoggedIn:()=>true}};
 vm.runInNewContext(selector,selectEnv);selectEnv.selectGameMode('visualizer');assert.equal(prompt,'Visualizer');
});
