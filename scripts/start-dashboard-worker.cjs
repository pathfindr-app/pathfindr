'use strict';
// Start from the authorized Codex/terminal session. No privileged login daemon.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{spawn,execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..'),dir=path.join(os.homedir(),'Library/Application Support/Pathfindr/remote-worker'),lock=path.join(dir,'worker.lock');
fs.mkdirSync(dir,{recursive:true,mode:0o700});
let existing;try{existing=Number(fs.readFileSync(lock,'utf8'));const command=execFileSync('/bin/ps',['-p',String(existing),'-o','command='],{encoding:'utf8'});if(command.includes(path.join(root,'scripts/dashboard-worker.cjs'))){console.log('Pathfindr dashboard worker is already running.');process.exit(0)}fs.unlinkSync(lock)}catch{}
const out=fs.openSync(path.join(dir,'worker.log'),'a',0o600),err=fs.openSync(path.join(dir,'worker-error.log'),'a',0o600);
const child=spawn(process.execPath,[path.join(root,'scripts/dashboard-worker.cjs'),'--root',root],{cwd:root,detached:true,stdio:['ignore',out,err]});child.unref();fs.closeSync(out);fs.closeSync(err);console.log('Pathfindr dashboard worker started. Keep this Mac awake and online.');
