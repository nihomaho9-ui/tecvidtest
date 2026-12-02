# join GOP words with the app's final verdict (prestop snapshot) and v2 candidates
import json,os,sys
cases={c['id']:c for c in json.load(open('/workspace/bench-data/rb/cases.json'))}
R=json.load(open('/workspace/repos/tecvidtest/public/tilawa-v2/ref-v3.json')); A={(x['s'],x['a']):x for x in R['ayahs']}
def load(n):
    m={}
    for f in os.listdir('/workspace/bench-data/rb/res/'+n):
        for l in open(f'/workspace/bench-data/rb/res/{n}/{f}'):
            if l.strip(): r=json.loads(l); m[r['id']]=r
    return m
def rows(gopf, app, v2):
    AP=load(app); V2=load(v2); out=[]
    for l in open(gopf):
        g=json.loads(l); c=cases[g['id']]; a=AP.get(g['id']); b=V2.get(g['id'])
        if not a or a.get('err'): continue
        ps=[s for s in a.get('snaps',[]) if s.get('why')=='prestop']; V={f"{v[0]}:{v[1]}:{v[2]}":v for v in (ps[-1]['v'] if ps else [])}
        cd={f"{x['s']}:{x['a']}:{x['w']}":x for x in (b.get('cands') or [])} if b else {}
        for w in g['words']:
            k=f"{w['s']}:{w['a']}:{w['w']}"; n=len(A[(w['s'],w['a'])]['p'].split('|'))
            out.append(dict(w, id=g['id'], kind=c['kind'], tgt=c['kind']=='sub' and w['a']==c['b'] and abs(w['w']-c['tw'])<=0 , near=c['kind']=='sub' and w['a']==c['b'] and abs(w['w']-c['tw'])<=1,
              app=(V.get(k) or [None]*4)[3], v2=(cd.get(k) or {}).get('kind'), v2s=(cd.get(k) or {}).get('state'), edge=not(0<w['w']<n-1)))
    return out
if __name__=='__main__':
    rs=rows(*sys.argv[1:4]); import collections
    print(collections.Counter(r['app'] for r in rs))
    print('targets', [(r['id'],r['app'],r['v2'],r['v2s'],r['gmin'],r['gmean']) for r in rs if r['tgt']])
    print('clean low', sorted([(r['gmean'],r['gmin'],r['app'],r['v2'],r['id'],r['a'],r['w']) for r in rs if r['kind'] in('clean','restart') and r['gmean'] is not None and not r['edge']])[:12])
