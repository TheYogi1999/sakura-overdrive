# Sakura Overdrive

**Japan-inspired open-world browser racing game · Version 84**

[Play Sakura Overdrive](https://theyogi1999.github.io/sakura-overdrive/)

An original 3D racing sandbox with free roam, mountain and snow rally routes, coastal highways, street racing, tuning, police pursuits, changing weather and seasons, a photo mode and world reports. No external engine, game framework or build step is needed.

## Run locally

```sh
git clone https://github.com/TheYogi1999/sakura-overdrive.git
cd sakura-overdrive
python -m http.server 8080 --directory dist
```

Open http://localhost:8080. Use a current browser with WebGL support. WebGPU is an optional rendering mode. Keyboard, gamepad and touch controls are supported.

## Development

- `dist/`: complete playable source (HTML, CSS, JavaScript and assets).
- `tests/`: regression tests for rendering, driving, UI, physics, AI, audio and map geometry.
- `tools/`: audio asset preparation scripts.
- `MULTIPLAYER.md`: proposed multiplayer architecture; no live multiplayer server yet.

Run targeted regressions from the repository root using Node.js:

```sh
node tests/interface.cjs
node tests/road-radio84.cjs
node tests/performance.cjs
```

See [AGENTS.md](AGENTS.md) for the shared ChatGPT/Codex and Claude workflow. Every push to `main` publishes the static `dist/` directory on GitHub Pages.

## Migration note

This repository starts with the existing version 84 snapshot. Older versions remain in the previous project's history, not in this GitHub repository. Browser-local saves are specific to each website origin; existing saves are not automatically transferred to GitHub Pages.
