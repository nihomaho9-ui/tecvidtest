// node union3.cjs BASE ADD OUT FILTER  -- BASE issues + ADD issues passing FILTER (js expr on i), deduped near BASE flags
const fs=require("fs");const [base,addn,out,flt]=process.argv.slice(2);const F=new Function("i","c","return "+flt);const cases=new Map(JSON.parse(fs.readFileSync("cases.json")).map(c=>[c.id,c]));
const load=n=>{const m=new Map();for(const f of fs.readdirSync("res/"+n))for(const l of fs.readFileSync("res/"+n+"/"+f,"utf8").split("\n"))if(l){const r=JSON.parse(l);m.set(r.id,r);}return m;};
const A=load(base),B=load(addn);fs.mkdirSync("res/"+out,{recursive:true});const o=[];
for(const [id,r] of A){const b=B.get(id);if(!b||r.err)continue;const c=cases.get(id);const add=(b.issues||[]).filter(i=>F(i,c)&&!r.issues.some(j=>j.s===i.s&&j.a===i.a&&Math.abs((j.w??-9)-(i.w??-9))<=1&&!!j.note===!!i.note));o.push(JSON.stringify({...r,issues:[...r.issues,...add]}));}
fs.writeFileSync("res/"+out+"/w0.jsonl",o.join("\n")+"\n");
