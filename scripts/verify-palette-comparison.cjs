const {chromium}=require('/Users/bradleyarakaki/.codex/skills/develop-web-game/node_modules/playwright');
const fs=require('fs'),assert=require('assert/strict');
(async()=>{
 const out='output/interface-unification';const browser=await chromium.launch({headless:true,args:['--enable-unsafe-swiftshader']});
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

 const summaries=[];
 for(const palette of ['current','daylight']){
 await page.goto(`http://localhost:5179/${palette==='daylight'?'?palette=daylight':''}`,{waitUntil:'domcontentloaded',timeout:120000});
 await page.waitForFunction(()=>window.PathfindrLobby?.state().edges>0);await page.waitForTimeout(700);await snap('homepage');
 await page.locator('.mode-classic').click({noWaitAfter:true});await page.locator('.location-option[data-mode=miami]').click({noWaitAfter:true});await page.locator('#start-game-btn').click({noWaitAfter:true});
 await page.waitForFunction(()=>GameState.canDraw&&PathfindrCinemaGame.active&&!GameState.map.isMoving(),null,{timeout:120000});

 await page.evaluate(()=>document.fonts.ready);
 await page.evaluate(()=>GameState.map.jumpTo({center:[-80.192,25.768],zoom:15.4,bearing:0,pitch:35}));await page.waitForTimeout(500);
 await snap('palette-'+palette+'-desktop');await resize(390,844);await snap('palette-'+palette+'-phone');
 summaries.push(await page.evaluate(()=>({palette:document.documentElement.dataset.palette||'current',colors:PathfindrPalette.colors,coordinates:PathfindrMapFrame.state(),font:document.fonts.check('14px Outfit')})));
 await resize(1366,900);
 }
 assert.deepEqual(errors,[]);fs.writeFileSync(out+'/palette-comparison.json',JSON.stringify(summaries,null,2));await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
