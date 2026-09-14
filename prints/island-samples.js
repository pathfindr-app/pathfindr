/* Fictional display copy. Coordinates and place classes come from the island dataset. */
(function(root){
const memories=['The light here is the detail I want to keep.','A little pause in the middle of a full day.','The kind of place that stays in the conversation.','One more look before turning for home.','A name that brings the whole island back.','A quiet moment worth making room for.','The landscape I kept trying to describe.','A favorite detail on a map full of them.','This is the part I would come back to.','A small reminder of a much bigger story.'];
root.PrintIslandSamples=function(id,data,meta){
 if(id==='maui')return root.MauiMemories.map(p=>({...p}));
 const samples=(root.PrintEditorialMemories?.[id]||[]).map(p=>({...p}));
 const names=new Set(samples.flatMap(p=>[p.label,...(p.aliases||[])]));
 const candidates=[...(data.labels||[])].sort((a,b)=>(a.priority??9)-(b.priority??9));
 for(const p of candidates){
  if(samples.length>=10)break;
  if(names.has(p.name)||samples.some(s=>Math.abs(s.pos[0]-p.pos[0])<.0001&&Math.abs(s.pos[1]-p.pos[1])<.0001))continue;
  const description=`${p.name}, a mapped ${p.kind==='Populated Place'?'settlement':(p.kind||'landmark').toLowerCase()} on ${meta.name}.`;
  // Display examples only. Never use these fictional notes to expand customer input.
  const note=id==='kahoolawe'?'Part of an island reserve devoted to cultural practice and restoration.':id==='niihau'?'A place in the geography of a privately owned Hawaiian island.':memories[samples.length]+ ' We kept a photograph in our travel notebook, with a few words about the day. Looking back at it brings our conversations and all those little details back to us.';
  samples.push({label:p.name,pos:p.pos,description,note,icon:'favorite'});names.add(p.name);
 }
 return samples.slice(0,10);
};
})(typeof window==='undefined'?globalThis:window);
