/* Shared, cancellable route framing. */
(()=>{const ease=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};window.PathfindrRevealCamera={ease,create({map,points,padding,valid}){let live=true;return {begin:()=>PathfindrRouteCamera.frame({map,points,padding,valid:()=>live&&valid()}),update(){},dispose(){live=false;}};}};})();
