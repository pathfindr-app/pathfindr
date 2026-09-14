/* Editorial hierarchy changes presentation, never geographic coordinates. */
const fs=require('fs');const editorial=require('../prints/data/island-editorial.json');
for(const[id,names]of Object.entries(editorial)){
 const file=`prints/data/${id}.json`,data=JSON.parse(fs.readFileSync(file));const chosen=[];
 for(const name of names){const p=data.placeCatalog.find(x=>x.name===name);if(p)chosen.push({...p,priority:chosen.length<10?0:1,essential:true});}
 const rest=data.placeCatalog.filter(p=>!names.includes(p.name)).map(p=>({...p,priority:p.kind==='Populated Place'?2:3,essential:false}));
 const selected=[...chosen];
 // Keep a geographically spread selection rather than an alphabetical cutoff.
 for(const p of rest){if(selected.length>=150)break;if(selected.every(a=>Math.hypot((p.pos[0]-a.pos[0])*Math.cos(p.pos[1]*Math.PI/180),p.pos[1]-a.pos[1])>(id==='hawaii'?.025:.012)))selected.push(p);}
 data.labels=selected;data.editorialNames=chosen.map(p=>p.name);
 fs.writeFileSync(file,JSON.stringify(data));console.log(id,chosen.length,'editorial',selected.length,'total');
}
