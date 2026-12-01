# mrmuminov/quran-fastconformer-ctc-ar (CC BY 4.0) int8 ONNX, NeMo-style mel front-end in numpy; greedy CTC.
import numpy as np, onnxruntime as ort, json
D = '/workspace/models/fastconformer'
FB = np.fromfile(f'{D}/onnx/fb.bin', dtype=np.float32).reshape(80, 257)
V = json.load(open(f'{D}/vocab.json')); V = V if isinstance(V, list) else V.get('chars') or V.get('vocab') or list(V)
so = ort.SessionOptions(); so.intra_op_num_threads = 4
S = ort.InferenceSession(f'{D}/onnx/model_int8.onnx', so, providers=['CPUExecutionProvider'])
WIN = np.hanning(400).astype(np.float32)  # torch.hann_window(400, periodic=False)
def mel(x):
    x = np.concatenate([x[:1], x[1:] - 0.97 * x[:-1]]).astype(np.float32)
    x = np.pad(x, (256, 256))
    n = 1 + (len(x) - 512) // 160
    idx = np.arange(512)[None, :] + 160 * np.arange(n)[:, None]
    w = np.zeros(512, np.float32); w[56:456] = WIN
    spec = np.abs(np.fft.rfft(x[idx] * w, 512)) ** 2
    m = np.log(spec @ FB.T + 2 ** -24).T  # [80, T]
    m = (m - m.mean(1, keepdims=True)) / (m.std(1, keepdims=True) + 1e-5)
    return m.astype(np.float32)
def logprobs(x):
    f = mel(x)[None]
    lp, ln = S.run(None, {'features': f, 'lengths': np.array([f.shape[2]], np.int64)})
    return lp[0][: int(ln[0])]
def greedy(lp):
    ids = lp.argmax(1); out = []; prev = -1; blank = lp.shape[1] - 1
    for i in ids:
        if i != prev and i != blank: out.append(V[i])
        prev = i
    return ''.join(out)
if __name__ == '__main__':
    import sys
    print([(i.name, i.shape) for i in S.get_inputs()], len(V))
    for f in sys.argv[1:]:
        x = np.fromfile(f, dtype=np.float32); print(greedy(logprobs(x)))
