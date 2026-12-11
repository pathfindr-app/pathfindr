/* A cached street scaffold + a bounded animated A* overlay. No WebGL/map instance. */
(() => {
    function init() {
        const root=document.getElementById('splash-screen'),canvas=document.getElementById('lobby-route-motion');
        if(!root||!canvas||!window.PathfindrLobbyNetworks?.length)return;
        document.querySelector('.lobby-wordmark').addEventListener('click',e=>{e.preventDefault();document.querySelector('.mobile-lobby-tab[data-mobile-panel="overview"]').click();});
        const tabs=[...document.querySelectorAll('.mobile-lobby-tab')];
        tabs.forEach((tab,index)=>tab.addEventListener('keydown',e=>{let next;if(e.key==='ArrowRight')next=(index+1)%tabs.length;if(e.key==='ArrowLeft')next=(index+tabs.length-1)%tabs.length;if(e.key==='Home')next=0;if(e.key==='End')next=tabs.length-1;if(next!==undefined){e.preventDefault();tabs[next].focus();tabs[next].click();}}));
        const palette=window.PathfindrPalette.colors;
        const ctx=canvas.getContext('2d'),base=document.createElement('canvas'),baseCtx=base.getContext('2d');
        const reduced=matchMedia('(prefers-reduced-motion: reduce)'),networks=window.PathfindrLobbyNetworks;
        let index=0;
        try{const last=Number(sessionStorage.getItem('pathfindr_home_network'));index=Number.isInteger(last)&&sessionStorage.getItem('pathfindr_home_network')!==null?(last+1)%networks.length:Math.floor(Math.random()*networks.length);}catch{}
        let g,points=[],grid=new Map(),tree,route,routeLength=0,revealed,events=[],cursor=0,start=0,end=0;
        let width=0,height=0,ratio=1,frame=0,previous=0,clock=0,cycleStart=0,onScreen=true,pending=null,lastInput=0,version=0,baseBuilds=0;
        const visible=()=>!document.hidden&&!root.classList.contains('hidden')&&root.dataset.lobbyPanel==='overview'&&onScreen;
        const nearest=(x,y)=>{let best=-1,distance=Infinity;const cx=Math.floor(x/64),cy=Math.floor(y/64);for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)for(const id of grid.get(`${cx+dx}:${cy+dy}`)||[]){const p=points[id],d=(p.x-x)**2+(p.y-y)**2;if(d<distance){distance=d;best=id;}}return distance<100**2?best:-1;};
        function at(fx,fy){let id=g.component[0],best=Infinity;for(const n of g.component){const p=points[n],d=(p.x-width*fx)**2+(p.y-height*fy)**2;if(d<best){best=d;id=n;}}return id;}
        function begin(target=null) {
            start=at(.24,.72);end=target??at(.74,.26);
            if(start===end)end=at(.8,.7);
            tree=PathfindrLobbyGraph.search(g,start,end);events=tree.events;
            route=new Path2D();routeLength=0;tree.path.forEach((id,i)=>{const p=points[id];if(!i)route.moveTo(p.x,p.y);else{const q=points[tree.path[i-1]];routeLength+=Math.hypot(p.x-q.x,p.y-q.y);route.lineTo(p.x,p.y);}});
            revealed=new Path2D();cursor=0;cycleStart=clock;version++;
        }
        function layout() {
            const rect=canvas.getBoundingClientRect();if(!rect.width||!rect.height)return;
            width=rect.width;height=rect.height;ratio=Math.min(devicePixelRatio||1,1.5);
            canvas.width=base.width=Math.floor(width*ratio);canvas.height=base.height=Math.floor(height*ratio);
            baseCtx.setTransform(ratio,0,0,ratio,0,0);baseCtx.clearRect(0,0,width,height);
            const xs=g.points.map(p=>p[0]),ys=g.points.map(p=>p[1]),minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
            const scale=Math.min((width-48)/(maxX-minX),(height-48)/(maxY-minY));
            const ox=(width-(maxX-minX)*scale)/2,oy=(height-(maxY-minY)*scale)/2;
            points=g.points.map(p=>({x:ox+(p[0]-minX)*scale,y:height-oy-(p[1]-minY)*scale}));
            grid=new Map();for(const id of g.component){const p=points[id],k=`${Math.floor(p.x/64)}:${Math.floor(p.y/64)}`;if(!grid.has(k))grid.set(k,[]);grid.get(k).push(id);}
            const roads=new Path2D();g.data.edges.forEach(([a,b])=>{roads.moveTo(points[a].x,points[a].y);roads.lineTo(points[b].x,points[b].y);});
            baseCtx.strokeStyle=palette['map-roads'];baseCtx.lineWidth=1.15;baseCtx.stroke(roads);
            // Fade only the finite excerpt's edges; no invented connecting streets.
            baseCtx.globalCompositeOperation='destination-in';const fade=baseCtx.createRadialGradient(width*.5,height*.5,height*.22,width*.5,height*.5,Math.max(width,height)*.62);fade.addColorStop(0,'#fff');fade.addColorStop(.7,'#ffffffde');fade.addColorStop(1,'#ffffff00');baseCtx.fillStyle=fade;baseCtx.fillRect(0,0,width,height);baseCtx.globalCompositeOperation='source-over';
            baseBuilds++;begin();render();
        }
        function choose(next) {
            index=next%networks.length;g=PathfindrLobbyGraph.graph(networks[index]);
            try{sessionStorage.setItem('pathfindr_home_network',String(index));}catch{}
            document.getElementById('lobby-network-city').textContent=g.data.name;
            canvas.setAttribute('aria-label',`Interactive ${g.data.name} street network. Move the pointer or tap to compare a shortest route. Press Enter for another route.`);
            layout();clock=1800;cycleStart=0;render();
        }
        function render() {
            if(!width)return;ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,width,height);ctx.drawImage(base,0,0,width,height);
            const t=reduced.matches?5000:clock-cycleStart,explore=2400,limit=Math.min(events.length,Math.floor(Math.min(1,t/explore)*events.length));
            for(;cursor<limit;cursor++){const e=events[cursor],a=points[e.a],b=points[e.b];revealed.moveTo(a.x,a.y);revealed.lineTo(b.x,b.y);}
            ctx.strokeStyle=palette['pink'];ctx.lineWidth=1.5;ctx.globalAlpha=.35;ctx.stroke(revealed);ctx.globalAlpha=1;
            if(t<explore+600&&!reduced.matches){
                ctx.lineCap='round';const from=Math.max(0,limit-96);
                for(let i=from;i<limit;i++){const age=t-i/Math.max(1,events.length)*explore;if(age>500)continue;const e=events[i],a=points[e.a],b=points[e.b],p=Math.min(1,age/160),x=a.x+(b.x-a.x)*p,y=a.y+(b.y-a.y)*p;
                    ctx.globalAlpha=Math.max(0,1-age/500);ctx.strokeStyle=palette['pink'];ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(x,y);ctx.stroke();
                    if(i%4===0){ctx.fillStyle=palette['text'];ctx.shadowColor=palette['pink'];ctx.shadowBlur=10;ctx.beginPath();ctx.arc(x,y,1.7,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;}
                }ctx.globalAlpha=1;
            }
            const progress=Math.max(0,Math.min(1,(t-2100)/1050));
            if(progress){ctx.lineCap='round';ctx.lineJoin='round';ctx.setLineDash([Math.max(.01,routeLength*progress),routeLength+1]);ctx.strokeStyle=palette['cyan'];ctx.lineWidth=2.8;ctx.shadowColor=palette['cyan'];ctx.shadowBlur=16;ctx.stroke(route);ctx.shadowBlur=0;ctx.lineWidth=1;ctx.strokeStyle=palette['text'];ctx.stroke(route);ctx.setLineDash([]);}
            for(const [id,color]of [[start,palette['pink']],[end,palette['cyan']]]){const p=points[id];ctx.beginPath();ctx.arc(p.x,p.y,4,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();ctx.beginPath();ctx.arc(p.x,p.y,8,0,Math.PI*2);ctx.strokeStyle=color;ctx.lineWidth=1;ctx.stroke();}
        }
        function tick(now) {
            frame=0;if(!visible()||reduced.matches)return;
            const dt=Math.min(50,Math.max(0,now-previous));previous=now;clock+=dt;
            if(pending&&clock-lastInput>120){const n=nearest(pending.x,pending.y);pending=null;if(n>=0&&n!==end){begin(n);lastInput=clock;}}
            if(clock-cycleStart>7200&&clock-lastInput>2000){const n=g.component[Math.floor(Math.random()*g.component.length)];begin(n);}
            render();frame=requestAnimationFrame(tick);
        }
        const sync=()=>{if(frame)cancelAnimationFrame(frame);frame=0;previous=performance.now();if(visible()){render();if(!reduced.matches)frame=requestAnimationFrame(tick);}};
        const target=e=>{const r=canvas.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top};};
        canvas.addEventListener('pointermove',e=>{if(e.pointerType==='mouse')pending=target(e);});
        canvas.addEventListener('pointerleave',()=>{pending=null;});
        canvas.addEventListener('pointerdown',e=>{const p=target(e),n=nearest(p.x,p.y);if(n>=0){begin(n);lastInput=clock;render();}});
        canvas.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();begin(g.component[Math.floor(Math.random()*g.component.length)]);render();}});
        document.getElementById('lobby-network-next').addEventListener('click',()=>{choose(index+1);sync();});
        new ResizeObserver(()=>{if(g)layout();}).observe(canvas);
        new MutationObserver(sync).observe(root,{attributes:true,attributeFilter:['class','data-lobby-panel']});
        new IntersectionObserver(entries=>{onScreen=entries[0].isIntersecting;sync();}).observe(canvas);
        document.addEventListener('visibilitychange',sync);window.addEventListener('pathfindr:palettechange',()=>{if(g)layout();sync();});reduced.addEventListener('change',sync);
        choose(index);sync();
        window.PathfindrLobby={state:()=>({panel:root.dataset.lobbyPanel,motion:visible()&&!!frame,city:g.data.name,network:g.data.id,nodes:g.points.length,edges:g.data.edges.length,routeNodes:tree.path.length,events:events.length,version,baseBuilds,renderer:'cached Canvas2D',projection:'Web Mercator, north up, uniform scale',reducedMotion:reduced.matches})};
    }
    if(document.getElementById('lobby-route-motion'))init();else document.addEventListener('DOMContentLoaded',init,{once:true});
})();
