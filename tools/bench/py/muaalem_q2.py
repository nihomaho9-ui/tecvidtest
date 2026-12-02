from onnxruntime.quantization import quantize_dynamic, QuantType
import os
D='/workspace/models/muaalem'
quantize_dynamic(D+'/fp32/model.onnx',D+'/model.int8c.onnx',weight_type=QuantType.QInt8,op_types_to_quantize=['MatMul','Gemm','Conv'])
print('int8c',os.path.getsize(D+'/model.int8c.onnx')/1e6,'MB',flush=True)
