# Sakura Overdrive

**Japan-inspired open-world browser racing game · Version 119**

[Play Sakura Overdrive](https://theyogi1999.github.io/sakura-overdrive/)

An original 3D racing sandbox with free roam, mountain and snow rally routes, coastal highways, street racing, tuning, police pursuits, changing weather and seasons, a photo mode and world reports. No external engine, game framework or build step is needed.

## Run locally

```sh
git clone https://github.com/TheYogi1999/sakura-overdrive.git
cd sakura-overdrive
python -m http.server 8080 --directory dist
```

Open http://localhost:8080. Use a current browser with WebGL support. WebGPU is an optional rendering mode. Keyboard, gamepad and touch controls are supported.

## Engine audio (v97)
The player's engine uses five original generated motor characters (I4, boxer, I6, rotary, V8). Each mono PCM bank contains three seamless RPM loops. The V8 audition chosen by the user is used for the Shiden GTR and V8 swaps; other characters follow stock cars or motor swaps. The existing engine/load samples are retained quietly and serve as a fallback. Three active player voices are reused, banks are loaded only when needed, and the existing spatial NPC audio is unchanged. The offline loop preparation recipe is `tools/build-engine-banks97.py` (requires the original audition WAVs, NumPy and SciPy; no runtime dependency).

## AIR ONE helicopter (v101)

The redesigned patrol helicopter has an original faceted silver/navy airframe, geometric cockpit glazing, twin recessed-engine intakes, swept stabilizers, POLICE and AIR 01 markings, metal skids, a mechanical two-blade main rotor, and a hollow fenestron with a seven-blade tail fan. Existing pursuit logic, searchlight, sirens, radio actors and audio behavior are retained. The Canvas fallback has a matching simplified silhouette. Both rotors share explicit model-space anchors with their animation transforms; the body, main rotor and tail rotor remain cached GPU meshes (three draws per visible helicopter per pass).

- Geometry and renderer entry point: `dist/vehicles.js` (`buildAirOneMeshes`, `renderHelicopter`).
- Fallback: `dist/fallback.js`.
- Regression: `node tests/air-one-model101.cjs`.
- [Model preview](docs/air-one-preview.png) (offline render of the actual generated geometry, not an in-game screenshot).

## AIR ONE flight & rotor wash (v112)

Air One plans against terrain, bridge decks and the indexed world solids (including building roofs and tree crowns). A swept rotor envelope and local clearance interlock supplement the periodic path planner. The pilot prefers an open lateral detour over climbing, gains altitude when necessary, and banks/pitches smoothly with its acceleration. On a freshly observed, aligned car travelling at least 24 m/s, about 160–177 m of clear straight road and a safe approach enable a low pass: approximately 11.5 m above the deck, with an intended lead of 55–72 m. Curves, tunnels, obstacles, wrong road layers and stale dispatch records cancel the low pass. The aircraft never receives hidden player coordinates; sight and gimbal behavior are unchanged.

Radial rotor wash comes from the surface under the actual helicopter, with dust on dry surfaces, powder in winter and lighter mist on wet ground. It fades with altitude and uses the existing budgeted smoke batch and Canvas overlay, with no new draw pass or vehicle force. Water, covered surfaces and mismatched deck heights suppress emission. The full new v111 drive-in garage roof footprint blocks aerial sight, the searchlight and dust, even with its doors open.

- Flight planner and safety interlock: `dist/race.js`; bank/pitch render transform: `dist/vehicles.js`; wash emitter: `dist/effects.js`.
- Regression: `node tests/air-one-flight112.cjs` (open runway, real motorway segment, blocked straight, lateral detour, overflight, stale intel, ground particles/weather).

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

## Police radio map expansion (v99)
The spoken English radio has 136 new natural segments and matching classic recordings (272 segments total), retaining the established ground, air and dispatch actors. All 32 slip roads are identified by their eight interchange names and entry/exit direction; the Sakura Ring has four sectors. Local feeder, village and industrial roads have their own reports. Road lookup considers the vehicle's actual elevation and local road segments so traffic below an elevated motorway does not trigger a false motorway call. More pursuit, visual-contact, roadblock and action variants share the existing queue and persistent least-recently-used history. Audio banks are loaded on demand; if an extension bank fails, only a recorded phrase from the same locked speaker family is used. Original scripts and offline preparation recipes are in `tools/radio-motorway99-lines.json`, `tools/pack-motorway-radio99.py` (requires the three source speech reels and their timed plans), and `tools/build-radio-classic-motorway99.py`.

## Civilian collision radio (v100)
Significant direct player/traffic contacts now use a dedicated radio event rather than a generic obstacle-impact report. A ground patrol or Air One must actually see the collision; a patrol can report it before pursuit begins without changing the wanted level. Contacts are debounced for eight simulation seconds, use the existing queue and never interrupt an active transmission. Two distinct traffic desk speakers relay the witnessed collision: Traffic Control for significant impacts, Traffic Supervisor for hard impacts. They have ten new English phrases in two separate recorded MP3 banks, use one fixed voice each, and never borrow old recordings. Old units retain their existing voices and do not speak the new text. The permanent actor IDs, exact transcripts, packing recipe and extension rules are documented in [RADIO-VOICES.md](RADIO-VOICES.md) and `tools/radio-voices100.json`.
