# HisnLabs tajweed-v2 (Apache-2.0) on qdat_bench / IqraEval / clean pro clips: heard script, per-symbol prob+time, timing.
#   python hisn_run.py MODEL(int8|fp32) THREADS NAME qdat|iqra|clean [FRONT_DIR]
import sys, os, json, time, resource, glob, numpy as np, onnxruntime as ort
sys.path.insert(0, '/workspace/models/hisn'); sys.path.insert(0, '/workspace/bench-data')
from faster_whisper.feature_extractor import FeatureExtractor
from muaalem_feats import feats
mdl, th, name, ds = sys.argv[1], int(sys.argv[2]), sys.argv[3], sys.argv[4]; fdir = sys.argv[5] if len(sys.argv) > 5 else None
meta = json.load(open('/workspace/models/hisn/config.json')); LEAD = int(16000 * 0.4); FE = FeatureExtractor(feature_size=80)
so = ort.SessionOptions(); so.intra_op_num_threads = th; so.inter_op_num_threads = 1
t0 = time.time(); sess = ort.InferenceSession(f'/workspace/models/hisn/onnx/model-{mdl}.onnx', so, providers=['CPUExecutionProvider']); load = time.time() - t0
if ds == 'qdat': L = [(x['id'], f"/workspace/bench-data/qdat/wav/{x['id']}.f32", 5, 109) for x in json.load(open('/workspace/bench-data/qdat/labels.json'))]
elif ds == 'iqra': L = [(x['id'], f"/workspace/bench-data/iqra/qd/{x['id']}.f32", x['s'], x['a']) for x in json.load(open('/workspace/bench-data/iqra/qd/quranic_dev.json'))]
else: L = [(os.path.basename(f)[:-4], f, int(os.path.basename(f).split('-')[1]), int(os.path.basename(f).split('-')[2][:-4])) for f in sorted(glob.glob('/workspace/bench-data/rb/audio/*.f32'))]
OUT = f'/workspace/bench-data/hisn/{name}.{ds}.jsonl'; os.makedirs(os.path.dirname(OUT), exist_ok=True)
done = set(json.loads(l)['id'] for l in open(OUT)) if os.path.exists(OUT) else set()
for id_, f, s, a in L:
    if id_ in done: continue
    if fdir: f = f'{fdir}/{id_}.f32'
    if not os.path.exists(f): continue
    w = np.fromfile(f, dtype='<f4')
    if len(w) > 16000 * 29: continue
    t1 = time.time(); audio = np.concatenate([np.zeros(LEAD, np.float32), w, np.zeros(LEAD, np.float32)])
    mel = FE(audio, padding=0); mel = mel[:, : min(3000, mel.shape[1] // 2 * 2)]
    lp = sess.run(None, {'mel': mel[None].astype(np.float32), 'riwaya': np.array([0], np.int64)})[0][0]; dt = time.time() - t1
    ids, step = lp.argmax(-1), len(audio) / 16000 / lp.shape[0]; out, probs, times, prev = [], [], [], 0
    for t, i in enumerate(ids):
        if i != prev and i != 0: out.append(meta['phonemes'][i - 1]); probs.append(round(float(np.exp(lp[t, i])), 3)); times.append(round((t + 0.5) * step - LEAD / 16000, 3))
        prev = int(i)
    text = ''.join(out); rec = {'id': id_, 's': s, 'a': a, 'text': text, 'probs': probs, 'times': times, 'sec': dt, 'dur': len(w) / 16000}
    if ds == 'qdat': rec['f'] = feats(text)
    open(OUT, 'a').write(json.dumps(rec, ensure_ascii=False) + '\n')
print(json.dumps({'name': name, 'ds': ds, 'load_s': round(load, 2), 'maxrss_GB': resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1e6}))
