/* Public ordering availability; never changes payment settings. */
(function(root){
 let pending;
 async function load(force=false){
  if(force)pending=null;
  if(!pending)pending=fetch('/api/prints?action=availability',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('Availability unavailable');return r.json();}).catch(()=>({available:false,cities:[],digital:false,physical:false,unknown:true}));
  return pending;
 }
 function holidayNote(state,city){
  if(!state?.available||!state.physical)return '';
  if(city&&!state.cities.includes(city))return '';
  if(Date.now()>=Date.parse('2026-12-19T00:00:00Z'))return '';
  return ' US Christmas delivery: order framed prints by Dec 10 or unframed prints by Dec 14.';
 }
 function message(state,city,format){
  if(state.unknown)return 'Ordering availability could not be checked. You can design and save now; retry before ordering.';
  if(!state.available)return 'Preview and save your map today. Ordering opens after final print checks.';
  const names=state.cities.map(id=>root.PrintIslands?.[id]?.name||id).join(', ');
  if(city&&!state.cities.includes(city))return 'Preview and save this island. Ordering is currently open for '+names+' only.';
  if(format==='canvas'&&!state.canvas)return 'Wrapped canvas is available to preview and save. Ordering opens after canvas sample checks.';
  if(format&&!(format==='digital'?state.digital:state.physical))return 'This format is available to preview and save. Ordering is not open yet.';
  return 'Ordering open'+(city?'':' for '+names)+'. '+(state.physical?'Physical prints are checked before production.':'Digital artwork is available.')+holidayNote(state,city);
 }
 root.PrintAvailability={load,message};
 if(typeof document!=='undefined')load().then(state=>{
  document.querySelectorAll('[data-ordering-availability]').forEach(el=>el.textContent=message(state,el.dataset.orderingCity||''));
  if(state.available&&!state.digital)document.querySelectorAll('[data-digital-only]').forEach(el=>el.hidden=true);
 });
})(typeof window==='undefined'?this:window);
