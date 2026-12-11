/* Active play time: planning counts; playback, menus and hidden tabs do not. */
(() => {
 let key='',elapsed=0,started=0,running=false,hud,recap,interval;
 const format=ms=>{const s=Math.floor(ms/1000);return `${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`;};
 function pause(){if(started)elapsed+=performance.now()-started;started=0;}
 function value(){return Math.round(elapsed+(started?performance.now()-started:0));}
 function render(){if(!hud){const parent=document.getElementById('hud-unified-stats');if(!parent)return;const box=document.createElement('div');box.className='hud-stat';box.id='stat-time';box.innerHTML='<span class="hud-label">Time</span><span class="hud-value">0:00</span>';parent.append(box);hud=box.lastElementChild;const panel=document.getElementById('results-panel');recap=document.createElement('div');recap.className='round-time-recap';panel.prepend(recap);}hud.textContent=format(value());document.getElementById('stat-time').hidden=typeof GameState!=='undefined'&&GameState.gameMode==='visualizer';}
 function phase(next){pause();running=next==='playing'&&GameState.gameMode!=='visualizer';if(running){const nextKey=[GameState.currentCity?.packId,GameState.currentRound,GameState.startNode,GameState.endNode].join('|');if(nextKey!==key){key=nextKey;elapsed=0;}if(!document.hidden)started=performance.now();}if(next==='menu'){key='';elapsed=0;}if(next!=='playing')window.PathfindrPlayFeedback?.reset();clearInterval(interval);if(running)interval=setInterval(render,250);render();if(next==='results'&&recap){const rows=GameState.roundScores||[];const total=rows.reduce((sum,r)=>sum+(r.elapsedMs||0),0)+(rows.at(-1)?.round===GameState.currentRound?0:value());recap.textContent=`Round ${format(value())} · Map total ${format(total)}`;}}
 document.addEventListener('visibilitychange',()=>{pause();if(running&&!document.hidden)started=performance.now();render();});
 window.PathfindrRoundTimer={phase,elapsed:value,format,state:()=>({elapsedMs:value(),running:running&&!document.hidden,key})};
})();
