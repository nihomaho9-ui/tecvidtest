const fs=require("fs");const C=new Map(JSON.parse(fs.readFileSync("cases.json")).map(c=>[c.id,c]));const n=process.argv[2];
const L=fs.readdirSync("res/"+n).flatMap(f=>fs.readFileSync("res/"+n+"/"+f,"utf8").split("\n").filter(Boolean).map(JSON.parse));
const st={};for(const r of L){const c=C.get(r.id);for(const x of [...(r.cands||[]),...(r.issues||[]).map(i=>({...i,state:"confirmed"}))]){if(!(x.a>c.exp.ayah))continue;const tgt=x.s===c.s&&x.a===c.b&&Math.abs(x.w-(c.tw??-9))<=1;const k=`${x.kind}/${x.state}/${c.kind}/${tgt?"T":"o"}`;(st[k]??=[]).push(x.conf??-1)}}
for(const k of Object.keys(st).sort())console.log(k.padEnd(34),String(st[k].length).padStart(3),st[k].sort((a,b)=>a-b).map(v=>v.toFixed(2)).join(" ").slice(0,160))
