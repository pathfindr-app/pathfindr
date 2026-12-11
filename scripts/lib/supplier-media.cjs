'use strict';
const fs=require('node:fs'),path=require('node:path');
function check(){
 const A=require('./print-artwork.cjs'),registry=JSON.parse(fs.readFileSync(path.join(A.root,'prints/supplier-media.json')));
 for(const [file,hash]of Object.entries(registry.contractSources)){if(A.sha(fs.readFileSync(path.join(A.root,file)))!==hash)throw Error('Supplier product specification changed; verify and regenerate affected previews: '+file);}
 for(const [id,item]of Object.entries(registry.artwork)){
  if(A.sha(A.artwork(item.island,item.personal,item.overrides).svg)!==item.artworkSha256)throw Error('Supplier preview needs regeneration for changed artwork: '+id);
  if(A.sha(fs.readFileSync(path.join(A.root,item.input)))!==item.inputSha256)throw Error('Supplier input changed: '+id);
 }
 for(const item of registry.media){if(item.input&&A.sha(fs.readFileSync(path.join(A.root,item.input)))!==item.inputSha256)throw Error('Supplier upload changed: '+item.input);if(A.sha(fs.readFileSync(path.join(A.root,item.path)))!==item.sha256)throw Error('Supplier photograph missing or changed: '+item.path);if(item.artwork&&!registry.artwork[item.artwork])throw Error('Supplier photograph has no canonical artwork: '+item.path);}
 return registry;
}
module.exports={check};
