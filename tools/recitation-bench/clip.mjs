import fs from 'node:fs'; import {seg} from './cases.mjs';
const cache=new Map();
const rd=(r,s,a,rate=16000)=>{const k=`${r}-${s}-${a}`; const ck=k+'@'+rate; if(!cache.has(ck)){const b=fs.readFileSync(`${rate===16000?'audio':'audio48'}/${k}.f32`);cache.set(ck,new Float32Array(b.buffer,b.byteOffset,b.byteLength/4).slice()); if(cache.size>40)cache.delete(cache.keys().next().value);} return cache.get(ck);};
function pieces(r,s,a,rate=16000){const x=rd(r,s,a,rate); const ms=rate/1000; const sg=seg(r,s,a); const n=sg.length; const b=[0]; for(let i=1;i<n;i++) b.push(Math.round((sg[i-1].en+sg[i].st)/2*ms)); b.push(x.length); const P={}; sg.forEach((w,i)=>P[w.pos]=x.subarray(Math.min(b[i],x.length),Math.min(b[i+1],x.length))); return P;}
function fade(a,rate=16000){const o=a.slice();const f=Math.min(Math.round(160*rate/16000),o.length>>1);for(let i=0;i<f;i++){o[i]*=i/f;o[o.length-1-i]*=i/f;}return o;}
export function assemble(c,rate=16000){const out=[];
  for(const p of c.parts){ if(!p.keep){out.push(rd(c.r,p.s,p.a,rate));continue;}
    const P=pieces(c.r,p.s,p.a,rate);
    for(const pos of p.keep){ if(p.replace&&pos===p.replace.at){const D=pieces(c.r,p.replace.donor.s,p.replace.donor.a,rate); out.push(fade(D[p.replace.donor.pos],rate));} else out.push(fade(P[pos],rate)); } }
  const n=out.reduce((a,x)=>a+x.length,0); const o=new Float32Array(n+rate); let q=0; for(const x of out){o.set(x,q);q+=x.length;} return o;}
