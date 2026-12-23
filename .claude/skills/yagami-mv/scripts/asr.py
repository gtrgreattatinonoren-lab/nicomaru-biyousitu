from faster_whisper import WhisperModel
import json,sys
m=WhisperModel("tools/wm/m",device="cpu",compute_type="int8",cpu_threads=4)
import numpy as np,wave
A=np.frombuffer(wave.open("s16.wav").readframes(10**9),np.int16).astype(np.float32)/32768
P=sys.argv[1] if len(sys.argv)>1 else ""   # words from the supplied lyrics help recognition
segs,_=m.transcribe(A,language="ja",word_timestamps=True,condition_on_previous_text=False,initial_prompt=P,beam_size=5,vad_filter=False)
o=[]
for s in segs:
    print(f"{s.start:7.2f}-{s.end:7.2f} {s.text}",flush=True); o.append([s.start,s.end,s.text,[(w.start,w.end,w.word) for w in s.words]])
json.dump(o,open("asr.json","w"),ensure_ascii=False)
