const fs=require('fs');
const entries={
 oahu:[['Diamond Head','State Monument'],['Pearl Harbor','Sheltered naval harbor'],['Kaʻena Point','Westernmost headland']],
 kauai:[['Waimea Canyon','State Park · canyon lookout',[-159.66181,22.07169]],['Nāwiliwili Bay','Harbor of Līhuʻe'],['Hanalei Bay','North-shore river mouth']],
 hawaii:[['ʻAkaka Falls','State Park · 442-foot falls',[-155.1562333,19.8532496]],['Kīlauea','Hawaiʻi Volcanoes National Park'],['Hilo Bay','East-coast harbor']],
 molokai:[['Kalaupapa','National Historical Park'],['Kaunakakai Harbor','South-coast boat harbor'],['Kamakou','Forested mountain summit']],
 lanai:[['Kaumalapau Harbor','West-coast cargo harbor'],['Hulopoʻe Bay','Marine Life Conservation District'],['Mānele Bay','South-coast boat harbor']],
 niihau:[['Halulu Lake','Spring-supported lake'],['Halaliʻi Lake','Seasonal lake basin']],
 kahoolawe:[['Luamakika','Summit crater · island piko'],['Puʻu ʻO Moaʻula Iki','Traditional navigation lookout'],['Kanapou Bay','Eastern coastal embayment']]
};
for(const[id,list]of Object.entries(entries)){const file=`prints/data/${id}.json`,data=JSON.parse(fs.readFileSync(file));data.cartographicFeatures=list.map(([name,sublabel,pos])=>{const source=data.placeCatalog.find(p=>p.name===name);if(!source&&!pos)throw Error('Missing coordinates '+name);return {name,sublabel,pos:pos||source.pos,type:'district',feature:'text',natural:true,essential:true,priority:-2,cartographic:true};});fs.writeFileSync(file,JSON.stringify(data));}
