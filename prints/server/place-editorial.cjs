'use strict';
// Reviewed sources override stale geocoder prose. Conflicting coordinates require placement.
const entries=[
 {island:'maui',name:'Andaz Maui at Wailea Resort',aliases:['Andaz Maui','Andaz Wailea','Andaz Maui at Wailea Resort, by Hyatt'],lat:20.6927452,lon:-156.4424695,
 description:'Andaz Maui is a beachfront resort beside Mōkapu Beach in Wailea. Its grounds span 15 acres on Maui’s southwestern coast.',
 facts:['Andaz Maui is a beachfront resort beside Mōkapu Beach in Wailea. Its grounds span 15 acres on Maui’s southwestern coast.',
 'Andaz Maui opens directly onto Mōkapu Beach. The oceanfront resort sits in Wailea, on the southwestern coast of Maui.',
 'Spread across 15 beachfront acres, Andaz Maui connects its Wailea resort grounds directly with the sands of Mōkapu Beach.'],
 address:'3550 Wailea Alanui Drive, Wailea, Maui',sourceUrl:'https://www.hyatt.com/andaz/en-US/oggaw-andaz-maui-at-wailea-resort',kind:'Hotel'},
 {island:'maui',name:'Haleakalā Summit',aliases:['Haleakala Summit','Puʻuʻulaʻula','Puu Ulaula'],lat:20.708055,lon:-156.25,
 description:'Haleakalā rises 10,023 feet above sea level. Its summit valley is a landscape of cinder cones and lava flows shaped by erosion and later eruptions.',
 facts:['Haleakalā rises 10,023 feet above sea level. Its summit valley is a landscape of cinder cones and lava flows shaped by erosion and later eruptions.',
 'Fourteen multicolored cinder cones dot Haleakalā’s summit valley. These volcanic hills formed as fountains of lava dropped cinders around their vents.',
 'Often called a crater, Haleakalā’s vast summit basin is an eroded valley. Later eruptions partly filled it with lava flows and cinder cones.'],
 sourceUrl:'https://www.nps.gov/hale/learn/nature/geology-guide.htm',kind:'Summit'},
 {island:'maui',name:'Hoʻokipa Beach',aliases:['Hookipa','Ho’okipa Beach Park','Hookipa Beach Park'],lat:20.9338898,lon:-156.3563891,
 description:'On Maui’s North Shore, Hoʻokipa is known for surfing and windsurfing. A protected area of the beach provides a resting place for honu, Hawaiian green sea turtles.',
 facts:['On Maui’s North Shore, Hoʻokipa is known for surfing and windsurfing. A protected area of the beach provides a resting place for honu, Hawaiian green sea turtles.',
 'Hoʻokipa’s powerful waves draw experienced surfers and windsurfers to Maui’s North Shore. The beach is also a stop along the route toward Hāna.',
 'Honu come ashore to rest in a protected area at Hoʻokipa Beach. This North Shore park is also known for its surf and windsurfing conditions.'],
 sourceUrl:'https://www.gohawaii.com/islands/maui/things-to-do/beaches/hookipa-beach-park-maui',kind:'Beach'},

 {island:'maui',name:'Road to Hāna',aliases:['Road to Hana','Hana Highway','Hāna Highway'],lat:20.917,lon:-156.3795,
 description:'The Road to Hāna winds through East Maui’s rainforest and along sea cliffs, crossing narrow bridges on its way toward Hāna.',
 facts:['The Road to Hāna traces East Maui’s sea cliffs through rainforest and waterfall country, linking narrow bridges and hairpin bends on the way to Hāna.',
 'Hairpin bends and narrow, one-lane bridges shape the drive from Kahului to Hāna, where the highway follows East Maui’s cliffs through lush rainforest.',
 'Hāna lies beyond East Maui’s cliff-lined coast. The winding highway passes rainforest, waterfalls and valleys before reaching this small coastal town.'],
 address:'Road route; marker at Pāʻia.',sourceUrl:'https://www.gohawaii.com/islands/maui/regions/east-maui',kind:'Scenic route'},

 {island:'maui',name:'Hyatt Vacation Club at Kāʻanapali Beach',aliases:['Hyatt Residence Club Maui, Kāʻanapali Beach','Hyatt Residence Club','Hyatt Residency Club','Hyatt Vacation Club'],lat:20.9141673,lon:-156.6935773,description:'A beachfront villa resort on Kāʻanapali Beach in West Maui. One-, two-, and three-bedroom villas have private lanais and kitchens. The grounds include a lagoon pool and an infinity-edge pool.',address:'180 Nohea Kai Drive, Lāhainā, Maui',sourceUrl:'https://www.hyatt.com/hyatt-vacation-club/en-US/oggsk-hyatt-vacation-club-at-kaanapali-beach',kind:'Hotel'},
 {island:'maui',name:'Tin Roof',aliases:['tinroof','ten roof','tin roof maui'],lat:20.8850304,lon:-156.4537164,description:'Sheldon and Janice Simeon’s takeout kitchen in Kahului. Its name recalls the sound of rain on the family’s tin roof in Hilo.',address:'360 Papa Place, Suite 116, Kahului',sourceUrl:'https://www.tinroofmaui.com/',kind:'Restaurant'},
 {island:'maui',name:'Outrigger Pizza',aliases:['outrigger pizza company','outrigger pizza co'],lat:20.7317249,lon:-156.4498983,description:'A mobile wood-fired pizza kitchen in Kīhei, known for its thin crust and island-inspired toppings.',address:'20 Alahele Place, Kīhei. Confirm the exact truck position.',sourceUrl:'https://www.outriggerpizzaco.com/',kind:'Restaurant',needsPlacement:true}
];
const key=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
function distance(a,b){let row=Array.from({length:b.length+1},(_,i)=>i);for(let i=0;i<a.length;i++){const next=[i+1];for(let j=0;j<b.length;j++)next.push(Math.min(next[j]+1,row[j+1]+1,row[j]+(a[i]===b[j]?0:1)));row=next;}return row[b.length];}
function find(query,island){const q=key(query);return entries.filter(e=>e.island===island&&[e.name,...e.aliases].some(n=>{const k=key(n);return k.includes(q)||(q.length>=5&&distance(q,k)<=1);})).map(e=>({...e,source:'Reviewed business sources',sourceId:'editorial:'+key(e.name)}));}
module.exports={find,key};
