'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {chromium}=require('/Users/bradleyarakaki/.codex/skills/develop-web-game/node_modules/playwright');
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--use-angle=metal']});
 const results=[];
 try{for(const viewport of [{width:1280,height:800},{width:390,height:844}]){
  const context=await browser.newContext({viewport,isMobile:viewport.width===390,hasTouch:viewport.width===390});
  const page=await context.newPage(),requests=[],errors=[];page.on('request',r=>requests.push(r.url()));page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(90000);
  // A failure if a cold packaged visitor even attempts an Overpass request.
  await page.route(/overpass|maps\.mail\.ru\/osm/,r=>r.abort());
  await page.goto('http://127.0.0.1:5187/?palette=cosmic',{waitUntil:'domcontentloaded'});
  await page.locator('.mode-classic').click();await page.locator('.location-option[data-mode=miami]').click();
  await page.locator('#start-game-btn').click();await page.waitForFunction(()=>GameState.canDraw&&GameController.phase==='playing'&&!GameState.map.isMoving());
  const state=await page.evaluate(async()=>({phase:GameController.phase,city:GameState.currentCity.name,packId:GameState.currentCity.packId,facts:await CityFacts.fetchFacts(GameState.currentCity),sceneryError:PathfindrCity.state.error}));
  const overpass=requests.filter(u=>/overpass|maps\.mail\.ru\/osm/.test(u));assert.deepEqual(overpass,[]);assert.equal(state.packId,'miami');assert.equal(state.phase,'playing');assert.equal(state.sceneryError,null);assert.deepEqual(errors,[]);
  await page.screenshot({path:`output/city-catalog-20261102/existing-miami-${viewport.width}.png`});
  results.push({viewport,state,overpassRequests:overpass.length,pageErrors:errors,scope:'Fresh browser existing Miami entry; not general random-city modes or draft artwork approval'});await context.close();
 }
 fs.writeFileSync('output/city-catalog-20261102/browser-verification.json',JSON.stringify(results,null,2)+'\n');console.log(JSON.stringify(results,null,2));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
