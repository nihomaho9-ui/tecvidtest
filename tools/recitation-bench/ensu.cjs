// node ensu.cjs BASE V2(with cands) APP OUT STATES  -- BASE + v2 *uncertain* wrong/omitted candidates where the app's own
// final verdict for that word is one of STATES (comma list, e.g. wrong or wrong,unsure)
const fs=require("fs");const C=new Map(JSON.parse(fs.readFileSync("cases.json")).map(c=>[c.id,c]));const [base,v2,app,out,sts,kk]=process.argv.slice(2);const KK=new Set((kk||"wrong,omitted").split(","));const S=new Set(sts.split(","));
const load=n=>new Map(fs.readdirSync("res/"+n).flatMap(f=>fs.readFileSync("res/"+n+"/"+f,"utf8").split("\n").filter(Boolean).map(JSON.parse)).map(r=>[r.id,r]));
const R=load(base),B=load(v2),A=load(app);const MAP={omitted:"possible_omission",wrong:"possible_substitution"};fs.mkdirSync("res/"+out,{recursive:true});const o=[];
for(const [id,r] of R){const c=C.get(id),b=B.get(id),a=A.get(id);const add=[];
 if(b&&a&&!a.err){const ps=(a.snaps||[]).filter(s=>s.why==="prestop").pop();const V=new Map((ps?.v||[]).map(v=>[`${v[0]}:${v[1]}:${v[2]}`,v]));
  for(const x of b.cands||[]){if(x.state!=="uncertain"||!MAP[x.kind]||!KK.has(x.kind)||!(x.s===c.s&&x.a>c.exp.ayah))continue;const v=V.get(`${x.s}:${x.a}:${x.w}`);if(!v||!S.has(v[3]))continue;
   if(r.issues.some(j=>j.s===x.s&&j.a===x.a&&Math.abs((j.w??-9)-x.w)<=1))continue;add.push({s:x.s,a:x.a,w:x.w,kind:MAP[x.kind],src:"ens"});}}
 o.push(JSON.stringify({...r,issues:[...r.issues,...add]}));}
fs.writeFileSync("res/"+out+"/w0.jsonl",o.join("\n")+"\n");
