# Muaalem (ONNX export of obadx/muaalem-model-v3_2) on real clips with onnxruntime: phoneme text + timing + peak RAM.
#   python muaalem_ort.py MODEL.onnx THREADS NAME qdat|iqra [LIMIT]
import sys, os, json, time, resource, numpy as np, onnxruntime as ort, torch
from transformers import AutoFeatureExtractor
from quran_muaalem.modeling.multi_level_tokenizer import MultiLevelTokenizer
from quran_muaalem.decode import phonemes_level_greedy_decode
sys.path.insert(0, os.path.dirname(__file__)); from muaalem_feats import feats
path, th, name, ds = sys.argv[1], int(sys.argv[2]), sys.argv[3], sys.argv[4]; lim = int(sys.argv[5]) if len(sys.argv) > 5 else 10**9
M = 'obadx/muaalem-model-v3_2'; proc = AutoFeatureExtractor.from_pretrained(M); tok = MultiLevelTokenizer(M)
levels = json.load(open('/workspace/models/muaalem/levels.json')); pi = levels.index('phonemes')
so = ort.SessionOptions(); so.intra_op_num_threads = th; so.inter_op_num_threads = 1
t0 = time.time(); sess = ort.InferenceSession(path, so, providers=['CPUExecutionProvider']); load = time.time() - t0
if ds == 'qdat': L = [(x['id'], f"/workspace/bench-data/qdat/wav/{x['id']}.f32") for x in json.load(open('/workspace/bench-data/qdat/labels.json'))]
else: L = [(x['id'], f"/workspace/bench-data/iqra/qd/{x['id']}.f32") for x in json.load(open('/workspace/bench-data/iqra/qd/quranic_dev.json'))]
OUT = f'/workspace/bench-data/muaalem/{name}.{ds}.jsonl'; os.makedirs(os.path.dirname(OUT), exist_ok=True)
done = set(json.loads(l)['id'] for l in open(OUT)) if os.path.exists(OUT) else set()
n = 0
for id_, f in L:
    if id_ in done: continue
    if n >= lim: break
    w = np.fromfile(f, dtype='<f4'); t1 = time.time()
    x = proc([w], sampling_rate=16000, return_tensors='np')['input_features'].astype(np.float32)
    outs = sess.run(None, {'input_features': x}); dt = time.time() - t1
    p = torch.softmax(torch.from_numpy(outs[pi]), -1)
    text = phonemes_level_greedy_decode(p, tok.id_to_vocab['phonemes'])[0].text
    rec = {'id': id_, 'text': text, 'sec': dt, 'dur': len(w) / 16000}
    if ds == 'qdat': rec['f'] = feats(text)
    # frame-level argmax of every level (for teacher labels per site), 50 Hz
    rec['arg'] = {l: outs[j][0].argmax(-1).astype(int).tolist() for j, l in enumerate(levels)}
    open(OUT, 'a').write(json.dumps(rec, ensure_ascii=False) + '\n'); n += 1
print(json.dumps({'name': name, 'load_s': load, 'maxrss_GB': resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1e6, 'n': n}), flush=True)
