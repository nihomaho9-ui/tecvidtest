// node veto.cjs BASE V2 OUT [WIN]  -- drop BASE hard flags that sit inside a restart the v2 trace saw: a locked jump back
// by >= 2 words in the same ayah within WIN s of the flag, the flag's word inside the jumped-over span
const fs=require("fs");const [base,v2,out,win]=process.argv.slice(2);const W=+win||4;
const load=n=>new Map(fs.readdirSync("res/"+n).flatMap(f=>fs.readFileSync("res/"+n+"/"+f,"utf8").split("\n").filter(Boolean).map(JSON.parse)).map(r=>[r.id,r]));
const R=load(base),B=load(v2);fs.mkdirSync("res/"+out,{recursive:true});const o=[];let dropped=0;
for(const [id,r] of R){const b=B.get(id);const J=[];let p=null;for(const [t,st,a,w] of b?.trace||[]){if(st!=="l")continue;if(p&&a===p[0]&&p[1]-w>=2)J.push({a,lo:w-1,hi:p[1]-1,t});p=[a,w,t];}
 const iss=(r.issues||[]).filter(i=>{if(i.note||i.src==="tilawa-v2"||i.t==null)return true;const v=J.some(j=>j.a===i.a&&i.w>=j.lo&&i.w<=j.hi&&Math.abs(i.t-j.t)<=W);if(v)dropped++;return !v;});
 o.push(JSON.stringify({...r,issues:iss}));}
fs.writeFileSync("res/"+out+"/w0.jsonl",o.join("\n")+"\n");console.error(out,"vetoed",dropped);
