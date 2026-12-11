const {chromium}=require('/Users/bradleyarakaki/.codex/skills/develop-web-game/node_modules/playwright');
const fs=require('fs'),assert=require('assert/strict');
(async()=>{
 const out='output/interface-unification/six-palettes';fs.mkdirSync(out,{recursive:true});const qaUrl='http://localhost:5179/?palette=neon';const playful=['daylight','playful'].includes(new URL(qaUrl).searchParams.get('palette'));const browser=await chromium.launch({headless:true,args:['--enable-unsafe-swiftshader']});
 const page=await browser.newPage({viewport:{width:1366,height:900}});page.setDefaultTimeout(90000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&m.text().includes('[Cinema'))errors.push(m.text());});
 for(const url of ['https://js.stripe.com/**','https://unpkg.com/@capacitor/**','https://pagead2.googlesyndication.com/**'])await page.route(url,r=>r.abort());
 const snap=async name=>{await page.screenshot({path:`${out}/${name}.png`,timeout:90000});console.log('SHOT',name);};
 const resize=async(width,height)=>{await page.evaluate(()=>document.fullscreenElement?document.exitFullscreen():null);await page.setViewportSize({width,height});await page.waitForTimeout(200);await page.waitForFunction(()=>!GameState.map.isMoving());};
 const styles=()=>page.evaluate(()=>{
  const css=(selector,property)=>getComputedStyle(document.querySelector(selector))[property];
  const rect=selector=>{const r=document.querySelector(selector).getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,right:r.right,bottom:r.bottom};};
  return {theme:{panel:css('#gameplay-hud','backgroundColor'),border:css('#gameplay-hud','borderColor'),radius:css('#gameplay-hud','borderRadius'),valueFont:css('#drawn-distance','fontFamily'),valueColor:css('#drawn-distance','color'),scoreColor:css('#current-score','color'),locationFont:css('#current-location','fontFamily'),menuColor:css('#mobile-options','backgroundColor')},hud:rect('#gameplay-hud'),menu:rect('#mobile-options'),distance:rect('#drawn-distance'),overflow:document.documentElement.scrollWidth>innerWidth,lcd:document.querySelectorAll('.lcd-numerals').length,frame:css('#map-coordinate-frame','display'),palette:PathfindrPalette.colors};
 });
 const menuStyles=()=>page.evaluate(()=>{const s=getComputedStyle(document.querySelector('#mobile-options-sheet'));const b=getComputedStyle(document.querySelector('#mobile-options-sheet [data-close]'));return {background:s.backgroundColor,font:s.fontFamily,border:s.borderColor,button:b.backgroundColor,buttonFont:b.fontFamily};});
 await page.goto(qaUrl,{waitUntil:'domcontentloaded',timeout:120000});
 await page.waitForFunction(()=>window.PathfindrLobby?.state().edges>0);await page.waitForTimeout(700);await snap('homepage');
 await page.locator('.mode-classic').click({noWaitAfter:true});await page.locator('.location-option[data-mode=miami]').click({noWaitAfter:true});await page.locator('#start-game-btn').click({noWaitAfter:true});
 await page.waitForFunction(()=>GameState.canDraw&&PathfindrCinemaGame.active&&!GameState.map.isMoving(),null,{timeout:120000});

 await page.evaluate(()=>document.fonts.ready);
 await page.locator('#mobile-options').click();await page.locator('#city-depth-btn').click();await page.locator('#mobile-options-sheet [data-close]').click();await page.waitForFunction(()=>!GameState.map.isMoving());
 const choices=await page.evaluate(()=>PathfindrPalette.choices);assert.equal(choices.length,6);assert.equal(new Set(choices.map(c=>c.id)).size,6);
 const invariant=()=>page.evaluate(()=>({round:GameState.currentRound,phase:GameController.phase,start:GameState.startNode,end:GameState.endNode,path:GameState.userPathNodes.join(','),optimal:GameState.optimalPath.join(','),score:GameState.totalScore,graph:GameState.roadGraphVersion,revision:PathfindrCinemaGame.status.worldRevision,camera:[GameState.map.getCenter().lng,GameState.map.getCenter().lat,GameState.map.getZoom(),GameState.map.getPitch(),GameState.map.getBearing()]}));
 const switchUI=async id=>{const before=await invariant();await page.locator('#mobile-options').click();const details=page.locator('.palette-picker');if(!await details.evaluate(e=>e.open))await details.locator('summary').click();await page.locator(`[data-palette-choice="${id}"]`).click();await page.waitForFunction(id=>PathfindrPalette.current===id&&PathfindrCinemaGame.status.palette===id,id);await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));assert.equal(await page.locator('#mobile-options-sheet').evaluate(e=>e.open),false);assert.deepEqual(await invariant(),before);assert.equal(await page.locator(`[data-palette-choice="${id}"]`).getAttribute('aria-pressed'),'true');};
 const waypoints=await page.evaluate(()=>{const path=runAStar(GameState.startNode,GameState.endNode).path,ids=[];let distance=0;for(let i=1;i<path.length;i++){const a=GameState.nodes.get(path[i-1]),b=GameState.nodes.get(path[i]);distance+=haversineDistance(a.lat,a.lng,b.lat,b.lng);if(distance>.075||i===path.length-1){ids.push(path[i]);distance=0;}}return ids;});
 let n=0;for(const id of waypoints){const p=await page.evaluate(id=>{const n=GameState.nodes.get(id),p=GameState.map.project(n);return {x:p.x,y:p.y};},id);await page.mouse.click(p.x,p.y);if(++n===1&&waypoints.length>1){assert(await page.evaluate(()=>GameState.userPathNodes.length>1));for(const c of choices)await switchUI(c.id);await switchUI('neon');}}
 await page.waitForFunction(()=>GameController.phase==='visualizing');
 const during=await page.evaluate(()=>{const take=()=>({phase:GameController.phase,sequence:GameState.vizState.sequenceMs,progress:GameState.vizState.pathProgress,explored:GameState.exploredNodes.length,revision:PathfindrCinemaGame.status.worldRevision});const before=take();for(const c of PathfindrPalette.choices)PathfindrPalette.apply(c.id);return {before,after:take()};});assert.deepEqual(during.after,during.before);
 await page.waitForFunction(()=>GameController.phase==='results',null,{timeout:120000});await page.waitForFunction(()=>{const r=GameState.roundScores.at(-1);return r&&Number(document.getElementById('round-score').textContent)===r.score;});await page.waitForFunction(()=>!GameState.map.isMoving());
 const records=[];
 for(const c of choices){await switchUI(c.id);await snap('desktop-'+c.id);records.push(await page.evaluate(()=>({id:PathfindrPalette.current,colors:{...PathfindrPalette.colors},status:{...PathfindrCinemaGame.status},fonts:document.fonts.check('14px Outfit')})));}
 await page.locator('#mobile-options').click();await snap('palette-picker-desktop');await page.keyboard.press('Escape');
 await resize(390,844);await page.waitForFunction(()=>!GameState.map.isMoving());
 for(const c of choices){await switchUI(c.id);await snap('phone-'+c.id);}
 await page.locator('#mobile-options').click();await snap('palette-picker-phone');const targets=await page.locator('.palette-choice').evaluateAll(es=>es.map(e=>({width:e.getBoundingClientRect().width,height:e.getBoundingClientRect().height})));assert(targets.every(r=>r.width>=44&&r.height>=44));await page.keyboard.press('Escape');
 await page.keyboard.press(']');assert.equal(await page.evaluate(()=>PathfindrPalette.current),'neon');await page.keyboard.press('[');assert.equal(await page.evaluate(()=>PathfindrPalette.current),'arcade');assert.equal(await page.evaluate(()=>PathfindrPalette.apply('invalid')),false);
 await page.goto('http://localhost:5179/',{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>window.PathfindrPalette?.current==='arcade');
 assert.deepEqual(errors,[]);fs.writeFileSync(out+'/switching-results.json',JSON.stringify({errors,during,targets,records,persistence:'arcade restored on fresh root URL'},null,2));console.log('PASS six live palette buttons, drawing/search/result preservation, keyboard, persistence, dark maps');await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
