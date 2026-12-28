#!/usr/bin/env python3
"""Pack separately generated speech reels into radio atlases.
Input JSON contains approved timed transcripts and verified WAV paths.
No original audio or signed continuation file is placed in the repository.
"""
from pathlib import Path
import json, sys, subprocess, wave, tempfile, math
import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfilt, resample_poly
ROOT=Path(__file__).resolve().parents[1]; OUT=ROOT/'dist'/'assets'/'radio'; RATE=24000
plans=json.loads(Path(sys.argv[1]).read_text())
catalog={role:{} for role in ('dispatch','ground','air')}; report=[]
for role in catalog:
 bank=[]; bank_len=0; bank_no=0; role_count=0
 with tempfile.TemporaryDirectory(dir=ROOT) as temp:
  temp=Path(temp)
  def flush():
   global bank_len,bank_no,role_count
   if not bank:return
   name=f'natural83-{role}-{bank_no:02d}'
   wav=temp/'bank.wav'
   with wave.open(str(wav),'wb') as f:
    f.setnchannels(1);f.setsampwidth(2);f.setframerate(RATE);f.writeframes(np.concatenate(bank).astype('<i2').tobytes())
   subprocess.run(['ffmpeg','-v','error','-y','-i',str(wav),'-c:a','libmp3lame','-b:a','48k','-ar',str(RATE),str(OUT/(name+'.mp3'))],check=True)
   bank.clear();bank_len=0;bank_no+=1
  for p in plans:
   if p['role']!=role:continue
   sr,raw=wavfile.read(p['path'])
   if np.issubdtype(raw.dtype,np.integer):raw=raw.astype(np.float64)/max(abs(np.iinfo(raw.dtype).min),np.iinfo(raw.dtype).max)
   else:raw=raw.astype(np.float64)
   if raw.ndim==2:raw=raw.mean(axis=1)
   assert abs(len(raw)/sr-p['seconds'])<.15,(p['label'],len(raw)/sr,p['seconds'])
   # Preserve speech resonance; gentler bandwidth than v80's robotic tone.
   raw=sosfilt(butter(3,[185,4650],fs=sr,btype='bandpass',output='sos'),raw)
   # Choose the quietest boundary between adjacent script rows instead of
   # blindly cutting at the timestamp; then trim and fade individual phrases.
   frame=max(1,sr//100);e=np.sqrt(np.mean(raw[:len(raw)//frame*frame].reshape(-1,frame)**2,axis=1))
   def divide(a,b):
    m=(a+b)/2; lo=max(1,int((m-.28)*sr/frame));hi=min(len(e)-2,int((m+.28)*sr/frame))
    if hi<=lo:return int(m*sr)
    sm=np.convolve(e[max(0,lo-2):hi+3],np.ones(5)/5,mode='valid');i=lo+int(np.argmin(sm[:hi-lo+1]))
    return i*frame
   cuts=[0]+[divide(a['end'],b['start']) for a,b in zip(p['rows'],p['rows'][1:])]+[len(raw)]
   accepted=0
   for i,row in enumerate(p['rows']):
    data=raw[cuts[i]:cuts[i+1]]
    if len(data)<sr*.18:continue
    n=len(data)//frame;env=np.sqrt(np.mean(data[:n*frame].reshape(n,frame)**2,axis=1))
    peak=float(np.max(env));gate=max(.00016,peak*.045)
    active=np.flatnonzero(env>gate)
    if len(active)<12 or peak<.001:
     report.append((p['label'],row['key'],'not enough speech energy'));continue
    l=max(0,active[0]*frame-int(.045*sr));r=min(len(data),(active[-1]+1)*frame+int(.075*sr))
    speech=data[l:r];duration=len(speech)/sr
    if duration<.19 or duration>row['end']-row['start']+1.0:
     report.append((p['label'],row['key'],'unreliable duration'));continue
    if (active[0]<2 and i>0 and env[0]>peak*.18) or (active[-1]>=len(env)-2 and i<len(p['rows'])-1 and env[-1]>peak*.18):
     report.append((p['label'],row['key'],'speech crosses boundary'));continue
    # Match voice levels before the existing game mixing and ducking.
    rms=np.sqrt(np.mean(speech**2));speech=np.tanh(speech*(.155/max(rms,.0008))*1.12)*.86
    g=math.gcd(sr,RATE);speech=resample_poly(speech,RATE//g,sr//g)
    fade=min(int(.009*RATE),len(speech)//3);ramp=np.linspace(0,1,fade)
    if fade:speech[:fade]*=ramp;speech[-fade:]*=ramp[::-1]
    pcm=np.clip(np.concatenate([np.zeros(int(.025*RATE)),speech,np.zeros(int(.07*RATE))])*32767,-32767,32767).astype('<i2')
    if bank_len+len(pcm)>RATE*35:flush()
    name=f'natural83-{role}-{bank_no:02d}'
    catalog[role][row['key']]=[name,round(bank_len/RATE,6),round(len(pcm)/RATE,6)]
    bank.append(pcm);bank_len+=len(pcm);accepted+=1;role_count+=1
   print(f'{p["label"]}: {accepted}/{len(p["rows"])} accepted',flush=True)
  flush()
 print(f'{role}: {role_count} segments, {bank_no} banks',flush=True)
groups={}
for p in plans:
 for row in p['rows']:
  if row['key'] in catalog[p['role']]:
   groups.setdefault(row['group'],[])
   if row['key'] not in groups[row['group']]:groups[row['group']].append(row['key'])
(ROOT/'dist'/'radio-pursuit.js').write_text("'use strict';\n// Additional original pursuit transmissions.\nconst RADIO_PURSUIT="+json.dumps({"groups":groups,"cues":catalog},ensure_ascii=False,separators=(',',':'))+";\n")
print('Natural segments:',sum(map(len,catalog.values())),'skipped:',len(report))
for row in report:print('Skipped:',*row)
