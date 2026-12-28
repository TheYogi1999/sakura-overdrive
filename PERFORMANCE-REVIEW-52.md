# Rendering, recovery, assets and pursuit – v52

## Streaming buffers
- Retained Float32/Uint16 geometry builders for glowing emitters, boost jets, smoke, falling rain/snow, carwash and water droplets. The live draws reset the logical size, not the underlying arrays. Static Mesh builders and the exported independent test helpers remain unchanged.
- GPU vertex/index buffer objects and capacity persist. Grow geometrically only when necessary and transfer only used ranges via bufferSubData. Other dynamic producers benefit from retained typed staging storage automatically.
- Oversize mesh chunking remains available (indices promote to Uint32 in the builder if necessary).
- Bounded reuse reduces allocation without a visual-quality reduction. A browser's actual JS GC pauses, GPU synchronization costs and sustained FPS still need measurement on target devices.

## Context recovery
- Prevent default context loss, preserve the original connected hidden canvas, and use a separate CanvasRenderer during the interruption.
- Rebuild WebGL shaders, textures, static render models and tile GPU buffers upon webglcontextrestored. Retain collision data, broken roadside props, race state, vehicles, upgrades, routes, tyre tracks and user settings.
- Resume the opted-in WebGPU post pass only after restoration. If rebuilding fails, retain compatibility mode. No page reload required in the normal restoration path.

## Assets
- 29 WAVs: 5,809,504 bytes -> 3,716,309 bytes FLAC (36.03% less). Each sample's decoded PCM, channels, sample rate and length verified identical to its original. FLAC is requested first; a 666,532-byte total MP3 compatibility set is requested only if FLAC fails. Legacy loop seam is blended at the decoded sample boundary if necessary.
- Normal atlas: 2,555,320 bytes PNG -> 2,087,474 bytes lossless WebP (18.31% less); all 1024×1024 RGBA pixels verified equal.
- Tests retain original decoded PCM and normal-pixel SHA-256 digests; run `python tests/asset-integrity52.py` using ffmpeg / ffprobe / Pillow.

## Police
- Eight maximum independent patrols, replenished from distant invisible patrols where possible. Near-player target of three; far patrols outside the 380 m radius update at 30 Hz instead of 120 Hz; additional pursuit population is capped. Spawn validation still requires actual camera/occluder checks.
- Pursuit-spec vehicles receive moderate durability, grip, braking/handling and power upgrades; high-energy impacts can still disable or flip them. Major roadside hazards still damage them.
- Longer search time and slightly faster reinforcement cadence. Pursuit looks ahead along same-road bends instead of cutting directly through terrain.
- Helicopter has a faster, smooth velocity-controlled orbit and predictive spotlight with bounded motion. Only confirmed last sightings update dispatch. Tunnel, terrain, building and shelter occlusion preserved.
- Automated moving target scenario on an open runway at 48 m/s: 10 seconds, mean visible aim error 1.03 m (not a claim about other roads/hardware).
