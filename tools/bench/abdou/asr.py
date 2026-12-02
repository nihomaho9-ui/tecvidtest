# python asr.py LIST.json DIR OUT.jsonl  -- Abdou/quran-asr-small (MIT) int8 transcripts of 16 kHz f32 clips
import sys, json, numpy as np, sherpa_onnx, os
lst, d, out = sys.argv[1:4]
rec = sherpa_onnx.OfflineRecognizer.from_zipformer_ctc(model="/workspace/models/abdou/model.int8.onnx", tokens="/workspace/models/abdou/tokens.txt", num_threads=4)
done = set()
if os.path.exists(out): done = {json.loads(l)["id"] for l in open(out)}
f = open(out, "a")
for x in json.load(open(lst)):
    if x["id"] in done: continue
    pcm = np.fromfile(f"{d}/{x['id']}.f32", dtype=np.float32)
    s = rec.create_stream(); s.accept_waveform(16000, pcm); rec.decode_stream(s)
    f.write(json.dumps({"id": x["id"], "text": s.result.text.replace("▁", " ").strip()}, ensure_ascii=False) + "\n"); f.flush()
