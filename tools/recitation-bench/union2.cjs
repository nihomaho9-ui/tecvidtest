// node union2.cjs CUR V2 OUT KINDS — app issues + v2 confirmed events of KINDS (comma list), same filters as src/omit-v2.ts
const fs=require("fs");const [cur,v2,out,kinds]=process.argv.slice(2);const K=new Set(kinds.split(","));const cases=new Map(JSON.parse(fs.readFileSync("cases.json")).map(c=>[c.id,c]));
const load=n=>{const m=new Map();for(const f of fs.readdirSync("res/"+n))for(const l of fs.readFileSync("res/"+n+"/"+f,"utf8").split("\n"))if(l){const r=JSON.parse(l);m.set(r.id,r);}return m;};
const MAP={omitted:"possible_omission",wrong:"possible_substitution",skipped:"possible_skip",added:"possible_addition"};
const A=load(cur),B=load(v2);fs.mkdirSync("res/"+out,{recursive:true});const o=[];
for(const [id,r] of A){const b=B.get(id);if(!b||r.err)continue;const c=cases.get(id);const add=(b.issues||[]).filter(i=>K.has(i.kind)&&i.s===c.s&&i.a>c.exp.ayah&&!r.issues.some(j=>j.s===i.s&&j.a===i.a&&Math.abs((j.w??-9)-(i.w??-9))<=1)).map(i=>({s:i.s,a:i.a,w:i.w,kind:MAP[i.kind],src:"tilawa-v2"}));o.push(JSON.stringify({...r,issues:[...r.issues,...add]}));}
fs.writeFileSync("res/"+out+"/w0.jsonl",o.join("\n")+"\n");
