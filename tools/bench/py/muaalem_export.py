# Export obadx/muaalem-model-v3_2 to ONNX (fp32, external data) and dynamic int8. Outputs in /workspace/models/muaalem.
import torch, os, sys, time, json, resource
from quran_muaalem.modeling.modeling_multi_level_ctc import Wav2Vec2BertForMultilevelCTC
D='/workspace/models/muaalem'; os.makedirs(D+'/fp32',exist_ok=True)
torch.set_num_threads(8)
m=Wav2Vec2BertForMultilevelCTC.from_pretrained('obadx/muaalem-model-v3_2').eval()
levels=list(m.level_to_lm_head.keys()); json.dump(levels,open(D+'/levels.json','w'))
class W(torch.nn.Module):
    def __init__(s,m): super().__init__(); s.m=m
    def forward(s,x):
        h=s.m.wav2vec2_bert(x)[0]  # no mask, batch 1
        return tuple(s.m.level_to_lm_head[l](h) for l in levels)
w=W(m).eval()
x=torch.randn(1,250,160)
if 'fp32' in sys.argv:
  with torch.no_grad():
    torch.onnx.export(w,(x,),D+'/fp32/model.onnx',input_names=['input_features'],output_names=levels,
      dynamic_axes={'input_features':{1:'T'},**{l:{1:'T'} for l in levels}},opset_version=17,dynamo=False)
  print('exported',time.ctime(),'maxrss GB',resource.getrusage(resource.RUSAGE_SELF).ru_maxrss/1e6,flush=True)
if 'int8' in sys.argv:
  del m,w
  from onnxruntime.quantization import quantize_dynamic, QuantType
  quantize_dynamic(D+'/fp32/model.onnx',D+'/model.int8.onnx',weight_type=QuantType.QInt8,op_types_to_quantize=['MatMul','Gemm'],use_external_data_format=False)
  print('int8',os.path.getsize(D+'/model.int8.onnx')/1e6,'MB',flush=True)
