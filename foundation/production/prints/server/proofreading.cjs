'use strict';
// Restrict automatic corrections to short, local spelling/grammar edits.
function distance(a,b){let row=Array.from({length:b.length+1},(_,i)=>i);for(let i=0;i<a.length;i++){let next=[i+1];for(let j=0;j<b.length;j++)next.push(Math.min(next[j]+1,row[j+1]+1,row[j]+(a[i]===b[j]?0:1)));row=next;}return row[b.length];}
function safeCorrection(original,suggestion){
 if(!suggestion||original.length>120||suggestion.length>140||/[<>]|https?:/.test(suggestion))return false;
 if(JSON.stringify(original.match(/\d+/g))!==JSON.stringify(suggestion.match(/\d+/g)))return false;
 const words=s=>s.toLowerCase().match(/[\p{L}]+(?:[ʻ’'][\p{L}]+)*/gu)||[];
 const critical=s=>words(s).filter(w=>/^(i|we|our|us|you|your|they|their|he|she|his|her|not|never|no)$/.test(w));
 if(JSON.stringify(critical(original))!==JSON.stringify(critical(suggestion)))return false;
 const content=s=>words(s).filter(w=>!['a','an','the','is','are','was','were','be','been','has','have','had','and','or','of','to','in','on','at'].includes(w));
 const a=content(original),b=content(suggestion);
 // Word spacing corrections such as everyday → every day preserve the letters.
 if(a.join('')===b.join(''))return true;
 return a.length===b.length&&a.every((w,i)=>w===b[i]||distance(w,b[i])<=(Math.max(w.length,b[i].length)>5?2:1));
}
function corrections(value,fields){const output=[];for(const issue of value.issues||[]){const f=fields.find(f=>f.id===issue.field);if(!f||typeof issue.original!=='string'||!issue.original||!f.text.includes(issue.original))continue;if(f.text.indexOf(issue.original)!==f.text.lastIndexOf(issue.original))continue;const suggestion=typeof issue.suggestion==='string'?issue.suggestion:'';output.push({field:f.id,original:issue.original,suggestion:f.kind==='name'||!safeCorrection(issue.original,suggestion)?'':suggestion});}return output.slice(0,40);}
module.exports={safeCorrection,corrections};
