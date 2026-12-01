// node v2rep.cjs V2RES OUT  -- repeat notes from the v2 position trace: a locked jump back by exactly one word inside one ayah,
// at least 0.2 s after the previous position, and not straight after another backward step (those are relocks, not repeats)
const fs=require("fs");const [v2,out]=process.argv.slice(2);const C=new Map(JSON.parse(fs.readFileSync("cases.json")).map(c=>[c.id,c]));
fs.mkdirSync("res/"+out,{recursive:true});const o=[];
for(const f of fs.readdirSync("res/"+v2))for(const l of fs.readFileSync("res/"+v2+"/"+f,"utf8").split("\n")){if(!l)continue;const r=JSON.parse(l);const c=C.get(r.id);const iss=[];let p=null,back=false;
  for(const [t,st,a,w] of r.trace||[]){if(st!=="l")continue;const b=p&&a===p[0]&&w<p[1];
    if(b&&!back&&p[1]-w===1&&t-p[2]>=0.2&&a>=c.exp.ayah&&!iss.some(i=>i.a===a&&i.w===w-1))iss.push({s:c.s,a,w:w-1,kind:"repeat",note:"repeat",src:"v2trace"});
    back=!!b;p=[a,w,t];}
  o.push(JSON.stringify({...r,issues:iss}));}
fs.writeFileSync("res/"+out+"/w0.jsonl",o.join("\n")+"\n");
