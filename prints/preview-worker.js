/* Preview computation stays off the input/scroll thread. Paid exports use the same compositor. */
importScripts('edition-catalog.js','assets/fonts/lettering.js','assets/ornaments/plumeria.js','render.js');
let map;
onmessage=({data})=>{
 if(data.map){map=data.map;return;}
 try{postMessage({id:data.id,signature:data.signature,svg:PrintRenderer.watermark(PrintRenderer.render(map,data.design))});}
 catch(error){postMessage({id:data.id,error:error.message});}
};
