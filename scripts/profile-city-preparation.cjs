const fs=require('fs'),{chromium}=require('/Users/bradleyarakaki/.codex/skills/develop-web-game/node_modules/playwright');
(async()=>{
 const variant=process.argv.includes('--flat')?'flat':process.argv.includes('--off')?'off':'3d';const mode=process.argv[2]||'after',out='output/performance-targets-20261031';fs.mkdirSync(out,{recursive:true});
 const browser=await chromium.launch({headless:true,args:['--use-angle=metal']}),page=await browser.newPage({viewport:{width:1920,height:1080}});page.setDefaultTimeout(120000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&m.text().includes('[Cinema'))errors.push(m.text());});
 for(const pattern of ['https://pagead2.googlesyndication.com/**'])await page.route(pattern,r=>r.abort());
 if(mode==='before')await page.route('**/engine/cinema/roads.js',r=>r.fulfill({path:out+'/before/roads.js',contentType:'application/javascript'}));
 await page.route('**/engine/cinema-game.js?*',r=>{
  let s=fs.readFileSync(mode==='before'?out+'/before/cinema-game.js':'engine/cinema-game.js','utf8');
  if(s.includes('function buildWorld(data, g) {'))s=s.replace('function buildWorld(data, g) {',`function buildWorld(data, g) { const began=performance.now();window.__cityStages={};let markAt=began;const mark=n=>{const now=performance.now();__cityStages[n]=now-markAt;markAt=now;};`)
  .replace('  const buildingChunks = new Map();',"  mark('surfaces');\n  const buildingChunks = new Map();")
  .replace('  worldTransform.set(',"  mark('buildings');\n  worldTransform.set(")
  .replace('  history?.invalidate();',"  mark('roads');\n  history?.invalidate();")
  .replace('  buildHeat(g);',"  buildHeat(g);mark('heat');__cityStages.total=performance.now()-began;");
  s=s.replace(/function draw\(now[^)]*\) \{/,'$& if(window.__freezeCity){now=1000;host.state().snapPreview.active=false;}')
  .replace('composer.render();','  composer.render();if(window.__captureCity){const done=window.__captureCity;delete window.__captureCity;done(canvas.toDataURL());}');
  return r.fulfill({body:s,contentType:'application/javascript'});
 });
 await page.goto('http://localhost:5179/?palette=cosmic&buildings='+variant,{waitUntil:'domcontentloaded'});await page.locator('.mode-classic').click();await page.locator('.location-option[data-mode=miami]').click();await page.locator('#start-game-btn').click();await page.waitForFunction(()=>GameState.canDraw&&window.PathfindrCinemaGame?.active&&!GameState.map.isMoving());
 const stages=await page.evaluate(()=>window.__cityStages||{...PathfindrCinemaGame.status.scenePreparation,shaderWarmMs:PathfindrCinemaGame.status.shaderWarmMs,firstFrameMs:PathfindrCinemaGame.status.firstFrameMs,uploadWarmMs:PathfindrCinemaGame.status.uploadWarmMs});const worlds=[];
 for(const viewport of [{name:'desktop',width:1920,height:1080},{name:'phone',width:390,height:844}])for(const pitch of [0,35]){
  await page.evaluate(()=>document.fullscreenElement?document.exitFullscreen():null);await page.setViewportSize(viewport);
  await page.evaluate(pitch=>{cancelEndpointPrecompute();window.__freezeCity=true;GameState.map.jumpTo({center:[-80.195,25.77],zoom:15.5,pitch,bearing:0});GameState.snapPreview.active=false;},pitch);await page.waitForTimeout(250);
  const png=await page.evaluate(()=>new Promise(r=>window.__captureCity=r));const name=`${mode}-${viewport.name}-${pitch}${variant==='3d'?'':'-'+variant}`;fs.writeFileSync(`${out}/${name}.png`,Buffer.from(png.split(',')[1],'base64'));worlds.push({name,status:await page.evaluate(()=>({...PathfindrCinemaGame.status}))});
 }
 const environment=await page.evaluate(()=>{const gl=document.querySelector('#cinema-game-canvas').getContext('webgl2'),ext=gl.getExtension('WEBGL_debug_renderer_info');return{gpu:gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),dpr:devicePixelRatio};});
 fs.writeFileSync(`${out}/city-${mode}${variant==='3d'?'':'-'+variant}.json`,JSON.stringify({mode,stages,worlds,errors,environment},null,2));console.log(JSON.stringify({mode,stages,errors,environment},null,2));await browser.close();if(errors.length)process.exit(1);
})().catch(e=>{console.error(e);process.exit(1)});
