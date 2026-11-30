import sys, json, time, resource, numpy as np, onnxruntime as ort
path, th = sys.argv[1], int(sys.argv[2]); D = '/workspace/bench-data/muaalem/feats'; meta = json.load(open(D + '/meta.json'))
so = ort.SessionOptions(); so.intra_op_num_threads = th; so.inter_op_num_threads = 1
t0 = time.time(); s = ort.InferenceSession(path, so, providers=['CPUExecutionProvider']); load = time.time() - t0
out = {'model': path.split('/')[-1], 'threads': th, 'load_s': round(load, 1), 'clips': []}
for m in meta:
    x = np.fromfile(f"{D}/{m['id']}.f32", dtype='<f4').reshape(1, m['T'], 160); r = []
    for _ in range(2): t1 = time.time(); s.run(None, {'input_features': x}); r.append(time.time() - t1)
    out['clips'].append({'dur': m['dur'], 's': round(min(r), 2), 'rtf': round(min(r) / m['dur'], 3)})
out['peak_GB'] = round(resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1e6, 2); print(json.dumps(out))
