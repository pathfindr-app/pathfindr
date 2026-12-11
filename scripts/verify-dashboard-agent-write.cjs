'use strict';
// A real Codex write, isolated from the game and all production services.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto'),{execFileSync}=require('node:child_process');
const {createDashboard}=require('./dashboard-server.cjs');
async function main(){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'pf-agent-write-')),root=path.join(dir,'repo');fs.mkdirSync(root);execFileSync('git',['init','-q',root]);
 fs.writeFileSync(path.join(root,'AGENTS.md'),'Isolated integration test. Modify only this test repository. Do not deploy or contact external services.\n');
 const app=createDashboard({root,dataDir:path.join(dir,'private'),port:0});await app.start();
 try{
  await app.agent.connect();const task=app.store.add({title:'Dashboard bridge write check',area:'game',summary:'Isolated test repository. No application or production changes.'});
  await app.agent.send(task.id,{text:'Create one file named dashboard-bridge-proof.txt containing exactly DASHBOARD_WRITE_VERIFIED followed by a newline. Modify no other file. Do not run tests or contact external services. Then report the filename.',attachments:[],requestId:crypto.randomUUID(),mode:'work'});
  const began=Date.now();while(app.agent.active&&Date.now()-began<120000){if(app.agent.status.pendingApproval)throw Error('Write test needs approval: '+app.agent.status.pendingApproval.method);await new Promise(r=>setTimeout(r,400));}
  const target=path.join(root,'dashboard-bridge-proof.txt'),exists=fs.existsSync(target),record=app.store.get(task.id);
  const result={isolatedWorkspace:true,lastRunStatus:record.lastRunStatus,status:record.status,fileCreated:exists,exactContent:exists&&fs.readFileSync(target,'utf8')==='DASHBOARD_WRITE_VERIFIED\n',fileLinked:record.refs.some(id=>app.store.data.refs[id]?.path==='dashboard-bridge-proof.txt'),error:record.runError||null};
  fs.writeFileSync(path.resolve(__dirname,'../output/dashboard-20261031/write-agent.json'),JSON.stringify(result,null,2)+'\n');console.log(result);
  if(!result.exactContent||!result.fileLinked||result.lastRunStatus!=='completed')process.exitCode=1;
 }finally{app.agent.close();await new Promise(r=>app.server.close(r));fs.rmSync(dir,{recursive:true,force:true});}
}
main().catch(error=>{console.error(error);process.exitCode=1});
