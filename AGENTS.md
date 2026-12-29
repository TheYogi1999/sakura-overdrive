# Sakura Overdrive: shared development guide

This repository is the shared source of truth for human, ChatGPT/Codex and Claude development. Version 84 is the initial migrated snapshot.

## Collaboration
- Read this file and the current `main` before editing. Pull the latest changes. Use a distinct branch per feature or fix (e.g. `fix/road-junction`, `feat/garage-ui`).
- Coordinate ownership of overlapping modules through GitHub issues. Never overwrite unrelated work, force-push `main`, or upload credentials, private exports or machine-specific artifacts.
- Open a PR with the intent, affected modules, test results, known limitations and, when useful, before/after screenshots or world coordinates. Resolve conflicts explicitly. Merge only reviewed, tested changes. Main is deployed automatically.
- Agents do not share live conversation memory; use issues, PR descriptions and this file for handoffs.

## Project layout and constraints
- `dist/` is the editable source, not generated output. No external runtime dependencies or build step. Preserve relative paths so project GitHub Pages works at a subpath.
- Preserve player saves, customization, accessibility and control mappings; migrate data formats explicitly. Test keyboard, gamepad and touch when modifying UI or input.
- `sim.js` contains core simulation/world logic; `graphics.js`, `webgpu.js`, `landscape.js`, `vehicles.js`, `effects.js` and related modules render the world; `game.js` coordinates gameplay; `menus.js` handles menus. Inspect actual definitions before changing behavior.
- Police radio uses the existing audio assets and catalogs; preserve playback integrity and avoid repetitive or interrupted dialogue. Read [RADIO-VOICES.md](RADIO-VOICES.md) before changing speech or adding phrases. Every call sign has exactly one fixed actor; append new recordings with the documented voice ID, never swap actors, and leave unrecorded events silent.
- Keep expensive GPU features optional. Avoid allocations in frame loops, cap effects, profile before claiming FPS improvements, preserve context-loss recovery and fallback rendering.
- Keep map reports reproducible: game version, X/Z meters, Y elevation, heading, district, road, weather, time, season, radius and description.
- Preserve asset licenses and original assets. Do not add an open-source license without the owner's decision.

## Testing and releases
Serve with `python -m http.server 8080 --directory dist`. Run nearby `tests/*.cjs` with Node; some Python/render tests require additional local tooling. At minimum run interface and relevant regressions. Check a real browser if possible and distinguish simulated tests from GPU validation. Update version/cache-busting values consistently when shipping a game update. Never claim an unmeasured feature or deployment is verified.
