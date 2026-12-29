"""Build compact player-engine loop banks from the five original v97 audition WAVs.

Offline only: requires NumPy/SciPy; the browser loads ordinary mono PCM WAVs.
Usage: python tools/build-engine-banks97.py /path/to/engine-sound-final
The source recordings are the generated auditions (V8 selected by the user), not game audio
from any commercial title. The resulting sounds are stylized pitched fragments.
"""
import argparse, json, math
from fractions import Fraction
from pathlib import Path
import numpy as np
from scipy import signal
from scipy.io import wavfile

SR = 32000
# Low, mid and high: region in seconds, approximate source pulse frequency,
# measured from the audition; the target ratio is continuous across bands.
BANKS = {
    'i4': ('01-I4-Turbo-Rally', 89, [(0.40, 1.50, 90), (2.36, 3.04, 128), (3.24, 4.04, 232)]),
    'boxer': ('02-Boxer-4-Turbo', 50, [(0.14, 1.35, 50), (2.65, 4.47, 65), (4.70, 6.61, 65)]),
    'i6': ('03-I6-Twin-Turbo', 49, [(0.72, 1.52, 43), (3.15, 4.06, 122), (5.69, 6.85, 209)]),
    'rotary': ('04-Wankel-Rotary', 101, [(0.35, 1.35, 111), (1.62, 2.34, 121), (4.05, 6.55, 224)]),
    'v8': ('05-V8-Race', 60, [(0.71, 1.62, 59), (3.03, 4.77, 64), (4.89, 7.95, 63)]),
}
ANCHORS = (0.14, 0.51, 0.87)
# Must match the mixer target function 0.58 + 3 * rpm.
RATIOS = tuple((.58 + 3 * rpm) / (0.58 + 3 * ANCHORS[0]) for rpm in ANCHORS)

def make_loop(source, lo, hi, pitch, base, band):
    x = source[round(lo * SR):round(hi * SR)].copy()
    ratio = base * RATIOS[band] / pitch
    f = Fraction(1 / ratio).limit_denominator(1500)
    x = signal.resample_poly(x, f.numerator, f.denominator)
    x = signal.sosfiltfilt(signal.butter(2, 28, 'highpass', fs=SR, output='sos'), x)
    x = signal.sosfiltfilt(signal.butter(2, (5800, 8500, 11500)[band], 'lowpass', fs=SR, output='sos'), x)
    # Match tail phase to head over a search range before raised-cosine splice.
    # The resulting last sample approaches the source sample just before the
    # first sample: continuous circular waveform rather than a fade-to-silence.
    overlap = min(round(.040 * SR), len(x) // 9)
    search = min(round(.060 * SR), len(x) // 10)
    head = x[:overlap]
    tail = x[-overlap-search:]
    scores = signal.correlate(tail, head, mode='valid')
    energy = np.sqrt(np.maximum(1e-12, signal.convolve(tail*tail, np.ones(overlap), mode='valid') * np.dot(head, head)))
    # Prefer larger loops if two candidates have similar correlation.
    best = int(np.argmax(scores / energy + np.linspace(0, .02, len(scores))))
    x = x[:len(x)-search+best]
    y = x[overlap:].copy()
    t = (1-np.cos(np.linspace(0, math.pi, overlap))) * .5
    y[-overlap:] = (1-t)*y[-overlap:] + t*x[:overlap]
    # Normalize RMS for the crossfade, with a peak ceiling. No clipping or
    # loudness jumps; preserve natural modulation/character of each excerpt.
    # Finish with a very short endpoint correction, even for unvoiced/noisy
    # rotary passages where the natural waveform may have a steep slope.
    edge = min(round(.002 * SR), len(y)//8)
    y[-edge:] += (y[0]-y[-1]) * (1-np.cos(np.linspace(0,math.pi,edge))) * .5
    y -= np.mean(y)
    scale = min(.132/max(1e-8,np.sqrt(np.mean(y*y))), .83/max(1e-8,np.max(abs(y))))
    y *= scale
    assert len(y) >= SR*.23
    return y

def main():
    p = argparse.ArgumentParser()
    p.add_argument('source', type=Path)
    p.add_argument('--out', type=Path, default=Path(__file__).resolve().parents[1]/'dist/assets/engine-banks')
    args = p.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    result = {}
    for name, (file, base, ranges) in BANKS.items():
        sr, x = wavfile.read(args.source/f'Sakura-Motor-{file}.wav')
        x = x.astype(np.float64)/32768
        if x.ndim > 1:
            x = x.mean(axis=1)
        common = math.gcd(sr, SR)
        x = signal.resample_poly(x, SR//common, sr//common)
        pieces = [make_loop(x, lo, hi, pitch, base, i) for i, (lo,hi,pitch) in enumerate(ranges)]
        frames = [0]
        for y in pieces:
            frames.append(frames[-1]+len(y))
            diff = np.abs(np.diff(y))
            seam = abs(y[-1]-y[0])
            print(f'{name:7} {len(y)/SR:4.2f}s rms={20*np.log10(np.sqrt(np.mean(y*y))):5.1f}dB peak={np.max(abs(y)):.3f} seam={seam:.5f} (p99={np.percentile(diff,99):.5f})')
            assert seam <= max(.025, np.percentile(diff,99)*1.4), 'loop seam'
        wavfile.write(args.out/f'{name}.wav', SR, np.round(np.concatenate(pieces)*32767).astype('<i2'))
        result[name] = frames
    print('Atlas frame boundaries:', json.dumps(result, separators=(',', ':')))
    print('Total WAV bytes:', sum(f.stat().st_size for f in args.out.glob('*.wav')))
if __name__ == '__main__':
    main()
