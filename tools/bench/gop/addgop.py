# python addgop.py BASE GOPJSONL OUT TH NB [MODE]  -> BASE + possible_substitution where word gmean<TH and both neighbours gmean>NB
import json,os,sys
B,GF,OUT,TH,NB=sys.argv[1],sys.argv[2],sys.argv[3],float(sys.argv[4]),float(sys.argv[5]); MODE=sys.argv[6] if len(sys.argv)>6 else 'nb'
RB='/workspace/bench-data/rb/res/'
cases={c['id']:c for c in json.load(open('/workspace/bench-data/rb/cases.json'))}
base={}
for f in os.listdir(RB+B):
    for l in open(RB+B+'/'+f):
        if l.strip(): r=json.loads(l); base[r['id']]=r
G={json.loads(l)['id']:json.loads(l)['words'] for l in open(GF)}
os.makedirs(RB+OUT,exist_ok=True); o=[]; n=0
for i,r in base.items():
    add=[]
    ws=G.get(i,[]); by={(w['a'],w['w']):w for w in ws}
    for w in ws:
        g=w['gmean']
        if g is None or g>=TH: continue
        L=by.get((w['a'],w['w']-1)); R=by.get((w['a'],w['w']+1))
        if not L or not R or L['gmean'] is None or R['gmean'] is None: continue
        if MODE=='nb' and not (L['gmean']>NB and R['gmean']>NB): continue
        if MODE=='ay':
            oth=sorted(x['gmean'] for x in ws if x['a']==w['a'] and x['w']!=w['w'] and x['gmean'] is not None)
            if not oth or oth[len(oth)//2]<=NB or not (L['gmean']>NB and R['gmean']>NB): continue
        if any(j['s']==w['s'] and j['a']==w['a'] and abs((j.get('w') if j.get('w') is not None else -9)-w['w'])<=1 for j in r['issues']+add): continue
        add.append({'s':w['s'],'a':w['a'],'w':w['w'],'kind':'possible_substitution','src':'gop','g':g}); n+=1
    o.append(json.dumps({**r,'issues':r['issues']+add}))
open(RB+OUT+'/w0.jsonl','w').write('\n'.join(o)+'\n'); print(OUT,'added',n)
