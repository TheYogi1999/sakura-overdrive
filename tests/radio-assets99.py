"""Decode actual new MP3 banks, validate all cue coverage and boundaries."""
from pathlib import Path
import json, subprocess
import numpy as np
root=Path(__file__).resolve().parents[1]
data=json.loads((root/'dist/radio-motorway.js').read_text().split('const RADIO_MOTORWAY=',1)[1].split(';\n',1)[0])
plan=json.loads((root/'tools/radio-motorway99-lines.json').read_text())
expected={p['role']:{r['key'] for r in p['rows']} for p in plan}
banks={}
for family,prefix in [('cues','natural99-'),('classicCues','classic99-')]:
 for role,cues in data[family].items():
  assert set(cues)==expected[role],(family,role,expected[role]-set(cues))
  for phrase,(bank,start,duration) in cues.items():
   assert bank.startswith(prefix+role+'-') and duration>=.19 and start>=0
   banks.setdefault(bank,[]).append((phrase,start,duration))
total=0;lo=1;hi=0
for b,entries in banks.items():
 path=root/'dist/assets/radio'/(b+'.mp3')
 pcm=np.frombuffer(subprocess.check_output(['ffmpeg','-v','error','-i',str(path),'-f','f32le','-ac','1','-ar','24000','-']),dtype='<f4')
 assert 0<len(pcm)/24000<35.15,(b,len(pcm)/24000)
 last=0
 for phrase,start,duration in sorted(entries,key=lambda v:v[1]):
  assert abs(start-last)<.002,(b,phrase)
  last=start+duration
  i,j=round(start*24000),round(last*24000)
  assert j<=len(pcm)+32,(b,phrase)
  clip=pcm[i:min(j,len(pcm))]
  rms=float(np.sqrt(np.mean(clip**2)))
  assert .025<rms<.65,(b,phrase,rms)
  assert np.max(np.abs(clip))<1.02,(b,phrase,'clipping')
  lo=min(lo,rms);hi=max(hi,rms);total+=1
assert total==2*sum(map(len,expected.values()))==272
print(f'PASS {total} recorded segments in {len(banks)} decoded banks; cue coverage, duration, contiguous boundaries, levels {lo:.3f}–{hi:.3f}')
