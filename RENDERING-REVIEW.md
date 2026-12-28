# Rendering review · v51 (feedback from Claude)

## Implemented

- The near directional depth map contains static world geometry only. A separate local map inside the same RG depth atlas renders current vehicle transforms every frame, including the player, nearby opponents, truck trailers and the helicopter as appropriate. The two shadow visibilities are combined without leaving a cached moving silhouette in the static map.
- Directional maps snap the light-view translation to their texel lattice. The vehicle projection is cropped from the cached near matrix and retains its depth mapping, so sampling does not require another texture unit or varying.
- Optional distant static cascade: on Ultra, full detail, desktop and in daylight, a 768-pixel map covers a 124-metre half-width. It blends smoothly with the near map, uses resident tiles and updates at a slower rate. Disable it with **Fernschatten**. The adaptive budget suspends it automatically. If the extra atlas allocation fails, the renderer first drops the distant map, then falls back to the old shared map.
- Redundant caster submissions are conservatively culled in light space. The lowest adaptive quality modes retain the existing fast contact-shadow fallback.
- Optional **GPU-Passzeiten** in Graphics & Performance samples timing approximately every 650 ms per rendered pass, using asynchronous WebGL timer queries where supported. CPU submission timing is explicitly labelled as such when GPU timing is unavailable. The 3D-scene total includes multiple materials and effects; it does not isolate individual fragment shader branches.

## Deliberately deferred

The shader and palettes currently use normalized, artist-authored RGB with non-linear/linear assumptions mixed. Changing only a gamma exponent would break brightness, fog, highlights, blending, tone mapping, paint and HDR. A real linear-light pipeline needs texture colour-space classification (colour vs noncolour maps), correct decode/encode, linear lighting and composition, and calibrated reference scenes for every season and weather. Keep v51 colour grading unchanged.

Splitting the large world shader by surface class is a plausible but unproven optimization. On mobile, additional shader switches and batching costs may outweigh reduced per-fragment work. First record the scene pass time and frame cadence on representative devices. Compare a controlled road/foliage/car variant against the identical camera, resolution, FX and world state before deciding whether to integrate it.

## Verification and suggested run

`node tests/sun-shadows51.cjs` checks the atlas size, texel snapping, dynamic UV mapping, every-frame vehicle passes, static cache, teleport and fallback, and timer query handling.

`node tests/headlight-shadows.cjs` tests lights and fallback when extra atlas allocations fail.

`python3 tests/render-shadow-probe.py` (Linux with EGL and GLES2 libraries) compiles the actual GLSL shadow functions and reads real synthetic framebuffer pixels. It tests a moved vehicle mask, no stale silhouette, static and distant regions, and disabling the far region.

For user-device comparison: clear weather, midday, same car and scene, fixed resolution. Enable GPU-Passzeiten and note the 3D and shadow timings under Balanced, High and Ultra. In Ultra compare Fernschatten on/off. Re-test at dusk and in the garage. These samples are not a guarantee of 120 FPS; device GPU and display/browser cadence matter. A full colour-pipeline rewrite or material-based shader split should be reviewed separately.
