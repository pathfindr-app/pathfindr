'use strict';
module.exports=function(source){
 if(source.includes('function mobilePixelRatio('))return source;
 source=source.replace('function resize() {',`function mobilePixelRatio(quality) {
  const phone = matchMedia('(pointer: coarse)').matches || innerWidth <= 700;
  return quality === 'balanced' ? 1 : Math.min(devicePixelRatio, phone ? 1.25 : 1.5);
}
function resize() {`);
 source=source.replace('const ratio = quality === "balanced" ? 1 : Math.min(devicePixelRatio, 1.5),','const ratio = mobilePixelRatio(quality),');
 source=source.replace('    composer.setSize(w, h);',`    composer.setSize(w, h);
    // Retain the same bloom pass; smaller mobile targets reduce fill/bandwidth cost.
    const bloomScale = (matchMedia('(pointer: coarse)').matches || innerWidth <= 700) ? 0.5 : 1;
    composer.passes[1].setSize(w * ratio * bloomScale, h * ratio * bloomScale);
    status.pixelRatio = ratio; status.bloomScale = bloomScale;`);
 source=source.replace('renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));','renderer.setPixelRatio(mobilePixelRatio(window.PathfindrWorldRenderer.state.quality));');
 if(!source.includes('target.depthBuffer = false;'))source=source.replace('  composer.addPass(new OutputPass());',`  const bloom = composer.passes[1];
  for (const target of [bloom.renderTargetBright, ...bloom.renderTargetsHorizontal, ...bloom.renderTargetsVertical]) target.depthBuffer = false;
  composer.addPass(new OutputPass());`);
 return source;
};
