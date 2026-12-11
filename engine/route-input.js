/* Screen-space corridor checks shared by candidate selection and tracing. */
(() => {
    function followsGesture(coords,map,anchor,target,tolerance=22){
        const a=map.project([anchor.lng,anchor.lat]),b=map.project([target.lng,target.lat]);
        const dx=b.x-a.x,dy=b.y-a.y,length=dx*dx+dy*dy;
        return coords.every(p=>{
            const s=map.project([p.lng,p.lat]);
            const t=length?Math.max(0,Math.min(1,((s.x-a.x)*dx+(s.y-a.y)*dy)/length)):0;
            return Math.hypot(s.x-a.x-dx*t,s.y-a.y-dy*t)<=tolerance;
        });
    }
    function targetPixels(zoom, touch=false){
        return Math.min(touch?44:34,(touch?28:20)+Math.max(0,15-zoom)*3);
    }
    // Prefer the obvious through street when a near-junction tap only grazes a side branch.
    // Deep taps into the branch remain deliberate turns; no graph edges are invented.
    function intentPenalty(candidate,map,nodes,anchor,target){
        if(candidate.type!=='edge')return 0;
        const a=nodes.get(candidate.fromNode),b=nodes.get(candidate.toNode);if(!a||!b)return 0;
        const project=p=>map.project([p.lng,p.lat]),origin=project(anchor),click=project(target),p=project(candidate.point),u=project(a),v=project(b);
        if(Math.hypot(click.x-origin.x,click.y-origin.y)<20)return 0;
        const joint=Math.hypot(p.x-u.x,p.y-u.y)<Math.hypot(p.x-v.x,p.y-v.y)?u:v;
        if(Math.hypot(p.x-joint.x,p.y-joint.y)>14)return 0;
        const dx=joint.x-origin.x,dy=joint.y-origin.y,len=Math.hypot(dx,dy),ex=v.x-u.x,ey=v.y-u.y,edgeLen=Math.hypot(ex,ey);
        if(len<16||edgeLen<1)return 0;
        const alignment=Math.abs((dx*ex+dy*ey)/(len*edgeLen));
        const lateral=Math.abs(dx*(click.y-joint.y)-dy*(click.x-joint.x))/len;
        return alignment<.45&&lateral<=10?16:0;
    }
    function pruneShortReturns(path,nodes,project,limit=18){
        const out=[];
        for(const id of path){const at=out.lastIndexOf(id),anchor=nodes.get(id);let remove=at>=Math.max(0,out.length-5)&&at>=0&&anchor;
            if(remove){const p=project(anchor);remove=out.slice(at+1).every(n=>{const q=nodes.get(n);if(!q)return false;const s=project(q);return Math.hypot(s.x-p.x,s.y-p.y)<=limit;});}
            if(remove)out.splice(at+1);else out.push(id);
        }
        return out;
    }
    window.PathfindrRouteInput={followsGesture,targetPixels,intentPenalty,pruneShortReturns};
})();
