/* Bounded, cached DOM label layout: no remote fonts/glyph service. */
(() => {
    let map,layer,labels=[],dirty=true,lastPhase='';
    function draw(){const phase=document.body.dataset.gamePhase;if(phase!==lastPhase){dirty=true;lastPhase=phase;}if(!dirty||!map||!layer)return;dirty=false;
        const zoom=map.getZoom(),w=map.getContainer().clientWidth,h=map.getContainer().clientHeight,placed=[];const mapRect=map.getContainer().getBoundingClientRect(),hud=document.getElementById('gameplay-hud'),top=Math.max(110,(hud?.getBoundingClientRect().bottom||0)-mapRect.top+8),obstacles=[...document.querySelectorAll('#marker-container .custom-marker,#collectibles-layer .map-pickup')].flatMap(e=>{const r=e.getBoundingClientRect();return r.width&&r.height?[{x:r.left-mapRect.left-8,y:r.top-mapRect.top-8,w:r.width+16,h:r.height+16}]:[];});const panel=document.getElementById('results-panel'),bottom=panel?.classList.contains('visible')?Math.min(h-180,panel.getBoundingClientRect().top-map.getContainer().getBoundingClientRect().top-12):h-180;
        for(const label of labels){const e=label.element,p=map.project(label.pos),min=label.type==='street'?16:label.type==='park'?14.5:13;
            const cinema=!!window.PathfindrCinemaGame?.active;e.hidden=false;const width=Math.ceil(e.offsetWidth),height=Math.ceil(e.offsetHeight)||22,point=cinema&&label.type==='park',box={x:point?p.x+12:p.x-width/2,y:p.y-height/2,w:width,h:height};
            const threshold=cinema?(label.type==='street'?14.8:label.type==='park'?13.8:12):min;const shown=(!cinema||label.type!=='water')&&zoom>=threshold&&box.x>10&&box.x+box.w<w-10&&box.y>top&&box.y+box.h<bottom&&!obstacles.some(b=>box.x<b.x+b.w&&box.x+box.w>b.x&&box.y<b.y+b.h&&box.y+box.h>b.y)&&placed.length<22&&!placed.some(b=>box.x<b.x+b.w+12&&box.x+box.w+12>b.x&&box.y<b.y+b.h+8&&box.y+box.h+8>b.y);
            e.hidden=!shown;if(shown){placed.push(box);e.style.transform=point?`translate3d(${p.x+12}px,${p.y}px,0) translate(0,-50%)`:`translate3d(${p.x}px,${p.y}px,0) translate(-50%,-50%)`;}
        }
    }
    function schedule(){dirty=true;}
    window.PathfindrMapLabels={set(instance,data=[]){
        if(!layer){map=instance;layer=document.createElement('div');layer.className='map-place-labels';layer.setAttribute('aria-label','Map place names');map.getContainer().append(layer);map.on('move',schedule);map.on('resize',schedule);map.on('render',draw);}
        layer.replaceChildren();const order={district:0,water:1,park:2,street:3};
        labels=data.slice().sort((a,b)=>order[a.type]-order[b.type]).slice(0,220).map(item=>{
            const element=document.createElement('span');element.className=`map-place-label label-${item.type}`;
            const text=document.createElement('span');text.className='map-label-text';text.textContent=item.name;text.tabIndex=0;text.title=`${item.name} · ${item.type}`;
            text.addEventListener('pointerdown',e=>e.stopPropagation());text.addEventListener('click',e=>e.stopPropagation());
            element.append(text);layer.append(element);return {...item,element};
        });schedule();map.triggerRepaint();
    }};
})();
