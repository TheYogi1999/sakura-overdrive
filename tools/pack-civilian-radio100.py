#!/usr/bin/env python3
"""Pack the two original v100 speech reels into separate, actor-locked MP3 banks.

Usage: python tools/pack-civilian-radio100.py CONTROL.wav SUPERVISOR.wav
Requires NumPy, SciPy and FFmpeg. The signed continuations and original WAVs
are private source material and must never be committed to the repository.
"""
from pathlib import Path
import json
import math
import subprocess
import sys
import tempfile
import wave

import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfilt, resample_poly

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'dist' / 'assets' / 'radio'
RATE = 24000
PLAN = json.loads((ROOT / 'tools' / 'radio-voices100.json').read_text())


def pack_actor(actor, path):
    sr, raw = wavfile.read(path)
    assert len(raw) / sr >= actor['seconds'] - .05, 'Incomplete speech reel'
    if np.issubdtype(raw.dtype, np.integer):
        raw = raw.astype(np.float64) / max(abs(np.iinfo(raw.dtype).min), np.iinfo(raw.dtype).max)
    else:
        raw = raw.astype(np.float64)
    if raw.ndim == 2:
        raw = raw.mean(axis=1)
    raw = sosfilt(butter(3, [185, 4650], fs=sr, btype='bandpass', output='sos'), raw)
    frame = sr // 100
    rows = actor['rows']
    cuts = [0] + [round((a['end'] + b['start']) / 2 * sr) for a, b in zip(rows, rows[1:])] + [len(raw)]
    bank = f"traffic100-{actor['actor']}-00"
    clips, cues, groups, offset = [], {}, {}, 0
    for i, row in enumerate(rows):
        data = raw[cuts[i]:cuts[i+1]]
        env = np.sqrt(np.mean(data[:len(data)//frame*frame].reshape(-1, frame)**2, axis=1))
        peak = float(env.max())
        active = np.flatnonzero(env > max(.00016, peak * .045))
        assert peak > .001 and len(active) >= 12, (actor['actor'], row['text'], 'no speech energy')
        # Reserve a generous quiet margin so initial consonants/breaths and
        # the last syllable are not discarded with the inter-line silence.
        l = max(0, active[0]*frame - round(.14*sr))
        r = min(len(data), (active[-1]+1)*frame + round(.20*sr))
        speech = data[l:r]
        duration = len(speech)/sr
        assert 1.0 < duration < row['end']-row['start']+1.8, (actor['actor'], row['text'], duration)
        assert (i == 0 or active[0] > 2) and (i == len(rows)-1 or active[-1] < len(env)-3), 'Speech reaches cut boundary'
        rms = np.sqrt(np.mean(speech**2))
        # Match the established v99 game-radio bandwidth and loudness.
        speech = np.tanh(speech * (.155/max(rms, .0008)) * 1.12) * .86
        g = math.gcd(sr, RATE)
        speech = resample_poly(speech, RATE//g, sr//g)
        fade = min(round(.012*RATE), len(speech)//3)
        ramp = np.linspace(0, 1, fade)
        speech[:fade] *= ramp
        speech[-fade:] *= ramp[::-1]
        pcm = np.clip(np.concatenate([np.zeros(round(.025*RATE)), speech, np.zeros(round(.09*RATE))])*32767, -32767, 32767).astype('<i2')
        cues[row['text']] = [bank, round(offset/RATE, 6), round(len(pcm)/RATE, 6)]
        groups.setdefault(row['group'], []).append(row['text'])
        clips.append(pcm)
        offset += len(pcm)
        print(f"{actor['actor']} {i+1}: {duration:.2f}s, source RMS {rms:.4f}")
    assert offset < RATE*35
    with tempfile.TemporaryDirectory(dir=ROOT) as tmp:
        wav = Path(tmp) / 'bank.wav'
        with wave.open(str(wav), 'wb') as f:
            f.setnchannels(1); f.setsampwidth(2); f.setframerate(RATE)
            f.writeframes(np.concatenate(clips).tobytes())
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(wav), '-c:a', 'libmp3lame', '-b:a', '48k', '-ar', str(RATE), str(OUT / (bank+'.mp3'))], check=True)
    return {'role': actor['actor'], 'groups': groups, 'cues': cues}


if __name__ == '__main__':
    assert len(sys.argv) == 3, __doc__
    OUT.mkdir(parents=True, exist_ok=True)
    speakers = {a['speaker']: pack_actor(a, p) for a, p in zip(PLAN['actors'], sys.argv[1:])}
    result = {'speakers': speakers}
    (ROOT / 'dist' / 'radio-civilian.js').write_text("'use strict';\n// Independent v100 traffic voices. Never mix with legacy speaker banks.\nconst RADIO_CIVILIAN="+json.dumps(result, ensure_ascii=False, separators=(',', ':'))+";\n")
    print(f"Packed {sum(len(a['cues']) for a in speakers.values())} phrases with {len(speakers)} distinct locked actors.")
