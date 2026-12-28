# Performance and stability · v56

## Background terrain streaming
- `terrain-worker.js` builds the same deterministic world meshes in a worker. Geometry arrives as transferable typed buffers. No player identity or save data goes to the worker.
- At most one job/result is staged. Main-thread uploads use at most two mesh units per frame, or stop after ~1.25 ms measured submission. Published meshes are complete. If the view changes, unused results and partial GPU buffers are released.
- The immediate driving surface is still generated synchronously if required (e.g. teleport, worker startup). On worker errors/timeouts the original synchronous path remains available. This avoids missing roads. Synchronous builds can still hitch.
- Collision and road layout stay on the main thread. Broken props are reconciled by deterministic indices; stale damaged geometry is regenerated if needed.

## Rendering
- Conservative camera-frustum mesh and tree bounds eliminate off-screen submissions. Shadow, reflection and headlight caster paths retain their independent visibility logic. This is **not** GPU depth-based occlusion culling.
- Tree instance draws are grouped by mesh/LOD; repeated identity model-matrix writes are skipped. Native WebGL typed buffers can be uploaded directly.
- Geometry memory is estimated from resident terrain mesh vertex/index sizes and tree instance buffers, with a quality/device budget. Reduce detail first, then distant residency. It is not the browser's actual total VRAM; essential nearby terrain remains resident even under pressure.

## Benchmark
- Settings → Grafik & Leistung → 3D-Benchmark: 12 s of real frame intervals during driving or garage preview, including long frames.
- Average FPS, slowest 1% average FPS, P95/max frame intervals, CPU submission, long-frame count, minimum render scaling and estimated peak geometry. The scene and route must match for meaningful comparisons. The original idle browser cadence probe is still separate.

## WebGPU
- Hybrid WebGL geometry + WebGPU finish (not a native WebGPU geometry renderer).
- Limit outstanding GPU completion fences, recover through a temporary SDR WebGL finish under overload, resume after cooldown. Unchanged post parameters are not uploaded again; HDR peak is a uniform instead of restarting the device.
- No guarantee of 120 FPS on arbitrary hardware. Browser/device testing and real-user measurements are required.

## Regression tests
- `node tests/terrain-worker56.cjs`: real Node worker transport; compare packed buffers byte-for-byte with synchronous terrain/vegetation, test ownership and stale result cleanup.
- `node tests/performance.cjs`: 60/120 Hz adaptation, benchmark calculation, frustum intersection.
- `node tests/webgpu-post.cjs`: mocked pipeline, resource cleanup, HDR uniform, backpressure.
- `node tests/interface.cjs`: WebGL-call and Canvas harness, UI and context recovery.
- `node tests/customization-streaming.cjs`: 13-minute simulated traversal, bounded geometry allocations.
