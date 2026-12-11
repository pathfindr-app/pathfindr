/* Local design-review handoff. Deliberately not a deployed commerce API. */
'use strict';
const fs=require('node:fs/promises'),path=require('node:path'),crypto=require('node:crypto');
const hawaiiIslands=['maui','oahu','kauai','hawaii','molokai','lanai','niihau','kahoolawe'];
function validateReview(input){
 if(!input||input.schema!=='pathfindr-print-review/v1'||!/^[-a-z0-9]{1,60}$/.test(input.catalogId)||!['atlas','map','curated'].includes(input.edition)||input.edition==='curated'&&input.catalogId!=='maui'||! /^[a-f0-9]{64}$/.test(input.revision))throw Error('Invalid print review.');
 if(!input.design||typeof input.edits!=='object'||!input.edits||Array.isArray(input.edits)||Object.keys(input.edits).length>1500)throw Error('Invalid review changes.');
 for(const [id,e]of Object.entries(input.edits)){
  if(id.length>300||!e||!['design','hawaii-atlas','location','catalog'].includes(e.scope))throw Error('Invalid element scope.');
  if(e.scope==='hawaii-atlas'&&(!hawaiiIslands.includes(input.catalogId)||input.edition!=='atlas'))throw Error('Hawaiʻi personal atlas scope requires a Hawaiʻi personal atlas.');
  for(const k of ['dx','dy','rotation','bend','scale'])if(!Number.isFinite(e[k])||Math.abs(e[k])>3000)throw Error('Invalid element transform.');
  if(e.scale<.2||e.scale>4||typeof e.note!=='string'||e.note.length>10000)throw Error('Invalid element edit.');
 }
 if(!Array.isArray(input.notes)||input.notes.length>100||input.notes.some(n=>!Number.isFinite(n.x)||!Number.isFinite(n.y)||typeof n.text!=='string'||n.text.length>10000))throw Error('Invalid map notes.');
 if(typeof input.general!=='string'||input.general.length>20000)throw Error('Review direction is too long.');
 if(typeof input.previewSvg!=='string'||input.previewSvg.length>22000000||!input.previewSvg.startsWith('<svg')||/<(?:script|foreignObject|iframe|use)\b|\bon[a-z]+\s*=|(?:href|src)\s*=\s*["']\s*(?!data:image\/|#)/i.test(input.previewSvg))throw Error('Invalid SVG preview.');
 return input;
}
async function saveReview(root,input){const review=validateReview(input),id=`${new Date().toISOString().replace(/[:.]/g,'-')}-${review.catalogId}-${review.edition}-${crypto.randomBytes(3).toString('hex')}`,directory=path.join(root,'output','print-reviews',id);await fs.mkdir(directory,{recursive:true});const {previewSvg,...details}=review;
 await fs.writeFile(path.join(directory,'review.json'),JSON.stringify({...details,scopeDefinitions:{design:{catalogIds:[review.catalogId],edition:review.edition,colors:'all'},'hawaii-atlas':{catalogIds:hawaiiIslands,edition:'atlas',colors:'all'}},appliesTo:{catalogId:review.catalogId,edition:review.edition,colors:'all',reviewSize:review.design.size},savedAt:new Date().toISOString()},null,2));await fs.writeFile(path.join(directory,'preview.svg'),previewSvg);
 const lines=['# Print design review',`Catalog: ${review.catalogId} / ${review.edition} / ALL COLORS`,`Source rendering: ${review.revision}`,'',review.general,'','Default scope: this location and edition across ALL COLORS. The chosen palette is a preview, not a restriction on implementation.','', 'Scope hawaii-atlas: all eight Hawaiʻi personal atlases, all colors. Shared template positions, sizes and styling apply throughout this series; preserve each island’s content.', '## Element changes',...Object.entries(review.edits).map(([key,e])=>`- ${e.element?.name||key} [${e.scope}]: move (${e.dx.toFixed(1)}, ${e.dy.toFixed(1)}), scale ${(e.scale*100).toFixed(1)}%, rotate ${e.rotation.toFixed(1)}°, bend ${e.bend.toFixed(1)}. ${e.note}`),'','## Map notes',...review.notes.map((n,i)=>`${i+1}. (${n.x.toFixed(1)}, ${n.y.toFixed(1)}): ${n.text}`),'','Review only: reconcile the source rendering before applying changes. Location/catalog scope expresses editorial intent; it is not permission to move geographic coordinates.'];
 await fs.writeFile(path.join(directory,'README.md'),lines.join('\n'));return{id,directory:path.relative(root,directory)};
}
module.exports={validateReview,saveReview};
