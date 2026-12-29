#!/usr/bin/env python3
"""Render v99 motorway phrases using the same fixed Flite actors as the v80 pack.
Requires ctypes/libflite, NumPy/SciPy and FFmpeg; output is original game speech.
"""
from pathlib import Path
import ctypes as c, json, re, subprocess, tempfile, wave
import numpy as np
from scipy.signal import butter, sosfilt

root = Path(__file__).resolve().parents[1]
file = root / 'dist/radio-motorway.js'
data = json.loads(re.search(r'const RADIO_MOTORWAY=(.*);\s*$', file.read_text()).group(1))
out = root / 'dist/assets/radio'
script = {p['role']: [row['key'] for row in p['rows']] for p in json.loads((root/'tools/radio-motorway99-lines.json').read_text())}
flite = c.CDLL('libflite.so.1', mode=c.RTLD_GLOBAL)
flite.flite_init()
flite.flite_text_to_wave.argtypes = [c.c_char_p, c.c_void_p]
flite.flite_text_to_wave.restype = c.c_void_p
flite.cst_wave_save_riff.argtypes = [c.c_void_p, c.c_char_p]
flite.cst_wave_save_riff.restype = c.c_int
flite.delete_wave.argtypes = [c.c_void_p]
sos = butter(3, [280, 3450], btype='bandpass', fs=16000, output='sos')
data['classicCues'] = {}
for role, actor in {'dispatch':'slt', 'ground':'rms', 'air':'awb'}.items():
    lib = c.CDLL('libflite_cmu_us_' + actor + '.so.1')
    reg = getattr(lib, 'register_cmu_us_' + actor)
    reg.argtypes = [c.c_char_p]
    reg.restype = c.c_void_p
    voice = reg(None)
    catalog = data['classicCues'][role] = {}
    clips, offset, bank_no = [], 0, 0
    name = lambda: f"classic99-{role}-{bank_no:02d}"
    with tempfile.TemporaryDirectory(dir=root) as tmp:
        temp = Path(tmp)
        def flush():
            global clips, offset, bank_no
            if not clips:
                return
            with wave.open(str(temp/'bank.wav'),'wb') as f:
                f.setnchannels(1); f.setsampwidth(2); f.setframerate(16000)
                f.writeframes(np.concatenate(clips).tobytes())
            subprocess.run(['ffmpeg','-v','error','-y','-i',str(temp/'bank.wav'),'-c:a','libmp3lame','-b:a','40k','-ar','16000',str(out/(name()+'.mp3'))],check=True)
            clips, offset = [], 0
            bank_no += 1
        for phrase in script[role]:
            path = temp / 'phrase.wav'
            w = flite.flite_text_to_wave(phrase.encode(), voice)
            assert w and flite.cst_wave_save_riff(w, str(path).encode()) == 0
            flite.delete_wave(w)
            with wave.open(str(path)) as f:
                raw = np.frombuffer(f.readframes(f.getnframes()), dtype='<i2').astype(np.float64) / 32768
            active = np.flatnonzero(abs(raw) > .002)
            if len(active):
                raw = raw[max(0, active[0]-640):min(len(raw), active[-1]+1000)]
            raw = sosfilt(sos, raw)
            rms = np.sqrt(np.mean(raw**2))
            raw = np.tanh(raw * min(5, .145/max(.008,rms)) * 1.38) * .82
            pcm = np.clip(np.concatenate([np.zeros(320),raw,np.zeros(960)])*32767,-32767,32767).astype('<i2')
            if offset + len(pcm) > 35*16000: flush()
            catalog[phrase] = [name(), round(offset/16000,5), round(len(pcm)/16000,5)]
            clips.append(pcm); offset += len(pcm)
        flush()
file.write_text("'use strict';\n// Original motorway and pursuit transmissions in matching natural and classic voice families.\nconst RADIO_MOTORWAY="+json.dumps(data,ensure_ascii=False,separators=(',',':'))+";\n")
print('Built',sum(map(len,data['classicCues'].values())),'classic expansion clips with the original role-specific actors.')
