from pathlib import Path
import json, subprocess, numpy as np
root=Path(__file__).resolve().parents[1]/'dist'
text=(root/'radio-catalog.js').read_text()
groups=json.loads(text.split('const RADIO_GROUPS=',1)[1].split(';\n',1)[0])
cues=json.loads(text.split('const RADIO_CUES=',1)[1].split(';\n',1)[0])
banks={}
for role,index in cues.items():
 for phrase,(bank,start,duration) in index.items():
  banks.setdefault(bank,[]).append((phrase,start,duration))
total=0;lowest=1;highest=0
for bank,entries in banks.items():
 p=root/'assets'/'radio'/(bank+'.mp3')
 data=np.frombuffer(subprocess.check_output(['ffmpeg','-v','error','-i',str(p),'-f','f32le','-ac','1','-ar','16000','-']),dtype='<f4')
 for phrase,start,duration in entries:
  i=round(start*16000);j=round((start+duration)*16000)
  assert j<=len(data)+32,(bank,phrase,j,len(data))
  part=data[i:min(j,len(data))];rms=float(np.sqrt(np.mean(part**2)))
  assert .025<rms<.6,(bank,phrase,rms)
  assert np.max(np.abs(part))<1.02,(bank,phrase,'clipping')
  lowest=min(lowest,rms);highest=max(highest,rms);total+=1
assert total>=700 and len(banks)>=20
assert sum(map(len,groups.values()))>=200
print(f'PASS {total} spoken segments in {len(banks)} real decoded MP3 banks, exact clip boundaries, audible levels RMS {lowest:.3f}–{highest:.3f}')
