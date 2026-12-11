const fs=require('fs'),assert=require('assert/strict'),{chromium}=require('/Users/bradleyarakaki/.codex/skills/develop-web-game/node_modules/playwright');
(async()=>{
 const out='output/performance-targets-20261031',browser=await chromium.launch({headless:true,args:['--use-angle=metal']}),results=[];
 for(const mode of ['geometry','shaders','unsupported-hdr']){
  const page=await browser.newPage({viewport:{width:960,height:720}});page.setDefaultTimeout(120000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
  if(mode==='shaders')await page.route('**/engine/cinema-game.js?*',r=>r.fulfill({body:fs.readFileSync('engine/cinema-game.js','utf8').replace('    async warm() {','    async warm() { await new Promise(resolve=>setTimeout(resolve,250));'),contentType:'application/javascript'}));
  if(mode==='unsupported-hdr')await page.addInitScript(()=>{for(const klass of [WebGLRenderingContext,WebGL2RenderingContext]){const original=klass.prototype.getExtension;klass.prototype.getExtension=function(name){if(this.canvas.id==='cinema-game-canvas'&&name==='EXT_color_buffer_float')return null;return original.call(this,name);};}});
  await page.goto('http://localhost:5179/?palette=cosmic',{waitUntil:'domcontentloaded'});
  const select=async()=>{await page.locator('.mode-classic').click();await page.locator('.location-option[data-mode=miami]').click();};await select();
  if(mode!=='unsupported-hdr'){
   await page.waitForFunction(mode=>window.PathfindrCinemaGame?.preparation?.stage===mode,mode);
   await page.evaluate(()=>exitToMenu());await page.waitForFunction(()=>GameController.phase==='menu'&&PathfindrCinemaGame.preparation.stage==='idle');
   assert.equal(await page.evaluate(()=>PathfindrCinemaGame.status.worldRevision),0,'canceled scene was never published');await select();
  }
  await page.locator('#start-game-btn').click();await page.waitForFunction(()=>GameState.canDraw&&GameController.phase==='playing'&&!GameState.map.isMoving());
  if(mode==='unsupported-hdr')assert.equal(await page.evaluate(()=>PathfindrRendererPolicy.mode),'legacy');else{assert.equal(await page.evaluate(()=>PathfindrCinemaGame.active),true);assert.equal(await page.evaluate(()=>PathfindrCinemaGame.status.worldRevision),1);}
  assert.deepEqual(errors,[]);results.push({mode,errors,state:await page.evaluate(()=>({phase:GameController.phase,renderer:PathfindrRendererPolicy.mode,preparation:PathfindrCinemaGame.preparation,worldRevision:PathfindrCinemaGame.status.worldRevision}))});await page.close();
 }
 fs.writeFileSync(out+'/scene-readiness.json',JSON.stringify(results,null,2));console.log('PASS scene cancellation during geometry/warm, clean restart, unsupported-HDR fallback');await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
