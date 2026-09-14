// Compose restrained typography over the true Blender camera animation.
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const { spawnSync } = require('child_process');
const root = path.resolve(__dirname, '../..');
const out = path.join(root, 'output/personal-atlas-ads');
const font = fs.readFileSync(path.join(root, 'prints/assets/fonts/EBGaramond.ttf')).toString('base64');
const copy = [
  ['Your places.', 'Beautifully kept.'],
  ['A place. A memory.', 'A story only you can tell.'],
  ['An island of details.', 'Made personal.'],
  ['Your personal atlas.', 'Make a map worth keeping.']
];
function overlay(k) {
  const [title, sub] = copy[k];
  return `<svg width="1080" height="1920" xmlns="http://www.w3.org/2000/svg"><defs>
  <style>@font-face{font-family:Atlas;src:url(data:font/ttf;base64,${font})}</style>
  <linearGradient id="top" x2="0" y2="1"><stop stop-color="#eee5d7" stop-opacity=".95"/><stop offset="1" stop-color="#eee5d7" stop-opacity="0"/></linearGradient>
  <linearGradient id="bottom" x2="0" y2="1"><stop stop-color="#eee5d7" stop-opacity="0"/><stop offset=".55" stop-color="#eee5d7" stop-opacity=".97"/></linearGradient></defs>
  <rect width="1080" height="310" fill="url(#top)"/>
  <rect y="1430" width="1080" height="490" fill="url(#bottom)"/>
  <g fill="#49392f" text-anchor="middle">
  <text x="540" y="175" font-family="Arial" font-size="24" letter-spacing="8">PATHFINDR</text>
  <text x="540" y="220" font-family="Atlas,serif" font-size="24" letter-spacing="3">PERSONAL ATLASES</text>
  <text x="540" y="1570" font-family="Atlas,serif" font-size="76">${title}</text>
  <text x="540" y="1635" font-family="Atlas,serif" font-size="38">${sub}</text>
  ${k===3?'<path d="M430 1680h220" stroke="#897865"/><text x="540" y="1733" font-family="Arial" font-size="24" letter-spacing="2">CREATE YOUR ATLAS</text><text x="540" y="1780" font-family="Arial" font-size="23">pathfindr.world/prints</text>':''}
  <text x="540" y="1855" font-family="Arial" font-size="18" letter-spacing="1">PRODUCT VISUALIZATION · ILLUSTRATIVE MEMORIES</text>
  </g></svg>`;
}
function run(args) {
  const p=spawnSync('ffmpeg',['-hide_banner','-loglevel','error','-y',...args],{stdio:'inherit'});
  if(p.status!==0)throw Error('ffmpeg failed');
}
(async()=>{
  for(let i=0;i<4;i++)await sharp(Buffer.from(overlay(i))).png().toFile(path.join(out,`overlay-${i}.png`));
  const stillNames=['01-lettering','02-recollections','03-cartography','04-full-atlas'];
  const thumbs=await Promise.all(stillNames.map(async(name,i)=>({input:await sharp(path.join(out,'stills',`${name}.png`)).resize(480,600).toBuffer(),left:24+i*504,top:96})));
  const label=Buffer.from('<svg width="2040" height="744" xmlns="http://www.w3.org/2000/svg"><text x="24" y="52" font-family="Arial" font-size="22" letter-spacing="4" fill="#514234">PATHFINDR / PERSONAL ATLAS — MAUI</text><text x="24" y="728" font-family="Arial" font-size="15" fill="#726357">BLENDER PRODUCT VISUALIZATIONS · LETTERING / RECOLLECTIONS / CARTOGRAPHY / FULL ATLAS</text></svg>');
  await sharp({create:{width:2040,height:744,channels:3,background:'#eee8dd'}}).composite([...thumbs,{input:label,left:0,top:0}]).jpeg({quality:94}).toFile(path.join(out,'contact-sheet.jpg'));
  const feedOverlay=Buffer.from(`<svg width="1080" height="1350" xmlns="http://www.w3.org/2000/svg"><defs><style>@font-face{font-family:Atlas;src:url(data:font/ttf;base64,${font})}</style></defs><g text-anchor="middle" fill="#49392f"><text x="540" y="84" font-family="Arial" font-size="21" letter-spacing="7">PATHFINDR</text><text x="540" y="160" font-family="Atlas,serif" font-size="61">Your personal atlas.</text><text x="540" y="1190" font-family="Atlas,serif" font-size="36">Your places. Your stories.</text><text x="540" y="1242" font-family="Arial" font-size="20" letter-spacing="2">CREATE YOURS · PATHFINDR.WORLD/PRINTS</text><text x="540" y="1315" font-family="Arial" font-size="14">PRODUCT VISUALIZATION · ILLUSTRATIVE MEMORIES</text></g></svg>`);
  await sharp(path.join(out,'stills/04-full-atlas.png')).resize(1080,1350).composite([{input:feedOverlay}]).jpeg({quality:96}).toFile(path.join(out,'personal-atlas-feed-ad-1080x1350.jpg'));
  if(process.argv.includes('--stills-only'))return;
  if(!process.argv.includes('--assemble-only'))for(let k=0;k<4;k++){
    const source=path.join(out,'sources',`shot-${k}`);fs.mkdirSync(source,{recursive:true});
    const frames=Array.from({length:18},(_,i)=>k*72+1+i*4).concat(k*72+72);
    console.log(`Waiting for source frames for shot ${k+1}…`);
    const deadline=Date.now()+7200000;
    while(!frames.every(frame=>{
      try { const stat=fs.statSync(path.join(out,'frames',`${String(frame).padStart(4,'0')}.png`));return stat.size>10000&&Date.now()-stat.mtimeMs>1500; }
      catch { return false; }
    })){
      if(Date.now()>deadline)throw Error(`Timed out waiting for shot ${k+1}`);
      await new Promise(resolve=>setTimeout(resolve,3000));
    }
    console.log(`Encoding shot ${k+1}…`);
    frames.forEach((frame,i)=>fs.copyFileSync(path.join(out,'frames',`${String(frame).padStart(4,'0')}.png`),path.join(source,`${String(i).padStart(4,'0')}.png`)));
    run(['-filter_threads','2','-framerate','6','-i',path.join(source,'%04d.png'),'-vf','tpad=stop_mode=clone:stop_duration=1,minterpolate=fps=24:mi_mode=mci:mc_mode=obmc:me_mode=bidir:mb_size=16:search_param=16:vsbmc=0,trim=duration=3,setpts=PTS-STARTPTS','-an','-c:v','libx264','-preset','fast','-threads','2','-tune','zerolatency','-crf','17','-pix_fmt','yuv420p',path.join(out,`shot-${k}.mp4`)]);
  }
  fs.writeFileSync(path.join(out,'clips.txt'),Array.from({length:4},(_,i)=>`file 'shot-${i}.mp4'`).join('\n'));
  // Trim the small newly revealed edge regions where optical flow has no source pixels.
  run(['-f','concat','-safe','0','-i',path.join(out,'clips.txt'),'-vf','crop=1008:1792:36:64,scale=1080:1920:flags=lanczos','-c:v','libx264','-preset','fast','-threads','2','-tune','zerolatency','-crf','17','-pix_fmt','yuv420p','-movflags','+faststart',path.join(out,'personal-atlas-clean-1080x1920.mp4')]);
  const inputs=['-i',path.join(out,'personal-atlas-clean-1080x1920.mp4')];
  for(let i=0;i<4;i++)inputs.push('-i',path.join(out,`overlay-${i}.png`));
  const filters=Array.from({length:4},(_,i)=>`${i===0?'[0:v]':`[v${i}]`}[${i+1}:v]overlay=0:0:enable='gte(t,${i*3})*lt(t,${i*3+3})'[v${i+1}]`).join(';');
  run([...inputs,'-filter_complex',filters,'-map','[v4]','-an','-c:v','libx264','-preset','fast','-threads','2','-tune','zerolatency','-crf','18','-pix_fmt','yuv420p','-movflags','+faststart',path.join(out,'personal-atlas-ad-1080x1920.mp4')]);
})();
