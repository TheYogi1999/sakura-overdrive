"""Optional asset verification with ffmpeg, ffprobe and Pillow."""
import hashlib, json, subprocess
from pathlib import Path
from PIL import Image
root = Path(__file__).resolve().parent
assets = root.parent / 'dist' / 'assets'
manifest = json.loads((root / 'asset-integrity52.json').read_text())
for sample in manifest['audio']:
    path = assets / sample['asset']
    pcm = subprocess.check_output(['ffmpeg', '-nostdin', '-v', 'error', '-i', str(path), '-f', 's32le', '-c:a', 'pcm_s32le', '-'])
    assert hashlib.sha256(pcm).hexdigest() == sample['pcmSha256'], path
    stream = json.loads(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'stream=sample_rate,channels,duration_ts', '-of', 'json', str(path)]))['streams'][0]
    assert all(stream[k] == sample[k] for k in ('sample_rate','channels','duration_ts')), path
    assert path.with_suffix('.mp3').stat().st_size > 0
normal = Image.open(assets / 'environment-normals.webp').convert('RGBA')
assert normal.size == (1024, 1024)
assert hashlib.sha256(normal.tobytes()).hexdigest() == manifest['normalRgbaSha256']
print(f"PASS {len(manifest['audio'])} audio samples match original PCM and duration; 1024² normal texture matches original RGBA.")
