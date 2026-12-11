'use strict';
const fs=require('fs'),assert=require('assert/strict'),path=require('path'),{chromium}=require('/Users/bradleyarakaki/.codex/skills/develop-web-game/node_modules/playwright');
const run=path.resolve('output/prepared-demo-20261105'),release=JSON.parse(fs.readFileSync(path.join(run,'release-descriptor.json'))),origin=process.argv[2]||'http://127.0.0.1:5191';
async function authorize(page){if(process.env.PATHFINDR_RELEASE_BYPASS_FILE&&new URL(origin).hostname.endsWith('.vercel.app'))await page.route(origin+'/**',r=>r.continue({headers:{...r.request().headers(),'x-vercel-protection-bypass':fs.readFileSync(process.env.PATHFINDR_RELEASE_BYPASS_FILE,'utf8').trim()}}));}
const evidence=process.env.PREPARED_EVIDENCE_DIR?path.resolve(process.env.PREPARED_EVIDENCE_DIR):run;fs.mkdirSync(evidence,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true,args:['--use-angle=metal']}),results=[];try{
 for(const width of [1280,390])for(const entry of release.entries){
  const context=await browser.newContext({viewport:{width,height:width===390?844:800},isMobile:width===390,hasTouch:width===390}),page=await context.newPage();page.setDefaultTimeout(90000);
  const errors=[],requests=[],failed=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>requests.push(r.url()));page.on('response',r=>{if(r.status()>=400)failed.push({url:r.url(),status:r.status()});});
  await page.route(/overpass|maps\.mail\.ru\/osm|tile\.openstreetmap/,r=>r.abort());
  await authorize(page);await page.goto(origin+'/game/',{waitUntil:'domcontentloaded'});await page.locator('.mode-classic').click();
  if(entry.slug==='miami')await page.screenshot({path:path.join(evidence,`picker-${width}.png`)});
  const started=Date.now();await page.locator(`.location-option[data-mode="${entry.slug}"]`).click();
  await page.locator('#start-game-btn').waitFor({state:'visible'});const mapReadyMs=Date.now()-started;await page.locator('#start-game-btn').click();
  await page.waitForFunction(()=>GameState.canDraw&&GameController.phase==='playing'&&!GameState.map.isMoving());
  await page.waitForFunction(()=>!PathfindrCity.state.loading);
  const state=await page.evaluate(async()=>({phase:GameController.phase,packId:GameState.currentCity.packId,city:GameState.currentCity.name,canDraw:GameState.canDraw,nodes:GameState.nodes.size,edgeCount:GameState.edgeList.length,facts:(await CityFacts.fetchFacts(GameState.currentCity)).length,scene:PathfindrCity.state,render:JSON.parse(render_game_to_text()),font:getComputedStyle(document.getElementById('current-location')).fontFamily}));
  const live=requests.filter(u=>/overpass|maps\.mail\.ru\/osm|tile\.openstreetmap/.test(u));assert.deepEqual(live,[]);assert.deepEqual(errors,[]);assert.equal(state.facts,10);assert.ok(state.nodes>100);assert.ok(state.packId.endsWith(entry.version));assert.equal(state.scene.error,null);
  await page.screenshot({path:path.join(evidence,`${entry.slug}-${width}.png`)});
  // Verify the actual endpoints lie in this packaged connected road graph.
  const endpoints=await page.evaluate(()=>({start:GameState.nodes.has(GameState.startNode),end:GameState.nodes.has(GameState.endNode),different:GameState.startNode!==GameState.endNode}));assert.deepEqual(endpoints,{start:true,end:true,different:true});
  await page.evaluate(bounds=>{GameController.enterPhase(GamePhase.IDLE);GameState.map.fitBounds([[bounds[0],bounds[1]],[bounds[2],bounds[3]]],{padding:{top:110,bottom:90,left:20,right:20},duration:0});},entry.bounds);
  await page.waitForTimeout(250);
  const labels=await page.evaluate(()=>[...document.querySelectorAll('.map-place-label:not([hidden])')].filter(e=>getComputedStyle(e).visibility!=='hidden').map(e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return {text:e.textContent,x:r.x,y:r.y,width:r.width,height:r.height,font:s.fontFamily,size:s.fontSize};}));
  await page.screenshot({path:path.join(evidence,`${entry.slug}-overview-${width}.png`)});
  results.push({slug:entry.slug,width,mapReadyMs,readyToDrawMs:Date.now()-started,liveMapRequests:live.length,errors,failed,state,overviewLabels:labels});
  fs.writeFileSync(path.join(evidence,'browser-results.json'),JSON.stringify(results,null,2));console.log(entry.slug,width,mapReadyMs+'ms map ready',state.nodes+' nodes');await context.close();
 }
 }finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
