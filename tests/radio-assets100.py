"""Validate the actual v100 traffic MP3 banks and persistent speaker registry."""
from pathlib import Path
import json
import subprocess
import numpy as np

root = Path(__file__).resolve().parents[1]
plan = json.loads((root/'tools/radio-voices100.json').read_text())
data = json.loads((root/'dist/radio-civilian.js').read_text().split('const RADIO_CIVILIAN=',1)[1].split(';\n',1)[0])['speakers']
assert len(plan['actors']) == len(data) == 2
assert len({a['voice_id'] for a in plan['actors']}) == 2, 'actors must use distinct persistent voices'
banks = set()
total = 0
for actor in plan['actors']:
    entry = data[actor['speaker']]
    assert entry['role'] == actor['actor'] and actor['rate'] == 1
    texts = [r['text'] for r in actor['rows']]
    assert texts == entry['groups']['civilianImpact']
    assert set(texts) == set(entry['cues'])
    bank_names = {cue[0] for cue in entry['cues'].values()}
    assert not banks & bank_names, 'different speakers cannot share a bank'
    banks |= bank_names
    for name in bank_names:
        assert name.startswith('traffic100-'+actor['actor']+'-')
        path = root/'dist/assets/radio'/(name+'.mp3')
        pcm = np.frombuffer(subprocess.check_output(['ffmpeg','-v','error','-i',str(path),'-f','f32le','-ac','1','-ar','24000','-']),dtype='<f4')
        assert 0 < len(pcm)/24000 < 35.15
        last = 0
        for text, (bank, start, duration) in sorted(entry['cues'].items(),key=lambda x:x[1][1]):
            if bank != name:
                continue
            assert abs(start-last) < .002 and 1.0 < duration < 6.3, text
            last = start+duration
            i,j = round(start*24000),round(last*24000)
            assert j <= len(pcm)+32, text
            clip = pcm[i:min(j,len(pcm))]
            assert .025 < np.sqrt(np.mean(clip**2)) < .65, (text, 'level')
            assert np.max(np.abs(clip)) < 1.02, (text,'clipping')
            total += 1
        assert abs(last-len(pcm)/24000) < .05, (name,'unmapped tail')
assert total == 10 and len(banks) == 2
print(f'PASS {total} decoded traffic phrases, two separate actor banks, exact cue coverage, timing and levels')
