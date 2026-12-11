'use strict';
const fs=require('fs'),path=require('path'),crypto=require('crypto'),root=path.resolve(__dirname,'..'),m=JSON.parse(fs.readFileSync(path.join(root,'vendor/client-manifest.json')));
for(const [f,v]of Object.entries(m.files))if(crypto.createHash('sha256').update(fs.readFileSync(path.join(root,'vendor',f))).digest('hex')!==v.sha256)throw Error('Client vendor mismatch '+f);
console.log('PASS pinned browser dependencies and licenses');
