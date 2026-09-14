(()=>{'use strict';
 const $=id=>document.getElementById(id),params=new URLSearchParams(location.search);
 for(const [id,island]of Object.entries(window.PrintIslands)){const option=document.createElement('option');option.value=id;option.textContent=island.name;$('demo-island').append(option);}
 for(const [field,param]of [['demo-island','island'],['demo-edition','product'],['demo-size','size'],['demo-theme','theme']])if(Array.from($(field).options).some(o=>o.value===params.get(param)))$(field).value=params.get(param);
 function update(){const search=new URLSearchParams({island:$('demo-island').value,product:$('demo-edition').value,size:$('demo-size').value,theme:$('demo-theme').value,format:'canvas',demo:'canvas'});const url='/prints/builder?'+search;$('canvas-builder').src=url;$('open-builder').href=url;history.replaceState(null,'','/prints/canvas-demo?'+search);}
 $('demo-options').onchange=update;$('demo-options').onsubmit=e=>e.preventDefault();update();
})();
