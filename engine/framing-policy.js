/* Reject destination pairs that cannot fit inside prepared coverage on a phone.
   The conservative radius also accommodates rotation and HUD/recap padding. */
(function(root){
 function fits(context,points){if(!context?.radiusMeters||!points?.length)return true;const [lng,lat]=context.center,sx=111320*Math.cos(lat*Math.PI/180),ps=points.map(p=>({x:(p.lng-lng)*sx,y:(p.lat-lat)*111320})),xs=ps.map(p=>p.x),ys=ps.map(p=>p.y),cx=(Math.min(...xs)+Math.max(...xs))/2,cy=(Math.min(...ys)+Math.max(...ys))/2,diameter=Math.hypot(Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys)),center=Math.hypot(cx,cy);return center<context.radiusMeters*.4&&center+diameter*1.62<(context.radiusMeters-600)*.88;}
 if(typeof module!=='undefined'&&module.exports)module.exports={fits};else root.PathfindrFramingPolicy={fits};
})(typeof window!=='undefined'?window:globalThis);
