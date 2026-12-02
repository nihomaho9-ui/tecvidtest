import re
# Features read from a quran-transcript phonetic string of 5:109 words 7-14 (قالوا ... الغيوب)
def feats(t):
    t = t.replace(' ', '')
    o = {}
    m = re.search(r'لَنَ(ا*)ء', t); o['separate_madd'] = len(m.group(1)) if m else None
    m = re.search(r'ءِ(ن+)َك', t); o['noon_mosh'] = len(m.group(1)) if m else None
    m = re.search(r'ءَ([نں]+)ت', t); o['noon_mokh'] = m.group(1) if m else None
    o['qalqala'] = t.endswith('ڇ') if t else None
    m = re.search(r'قَ(ا*)ل', t); o['qalo_alif'] = len(m.group(1)) if m else None
    m = re.search(r'لُ(ۥ*)', t); o['qalo_waw'] = len(m.group(1)) if m else None
    return o
