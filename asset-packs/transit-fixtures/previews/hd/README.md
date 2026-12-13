# Transit fixtures · HD inspection

[Pack](../../README.md) · [Capture plan](plan.json)

Status: **8 of 8 Gallery cards captured and visually inspected**, one recipe per card. These are native Babylon.js WebGL stills in Chromium 134 on Linux / SwiftShader, not reference art or CPU thumbnails. Inspection checks framing, readable material separation and visible defects on these views; it does not certify every preset, camera or device.

The shared stage supplies context only. It contributes no collision, placement or semantic parts to the inspected object.

## Repeat

Run at the repository root with a fresh output directory. The [plan](plan.json) uses each card’s first preset (index 0) with only the listed explicit overrides. It intentionally keeps automatic framing live, so changing a model's measured bounds may move the camera.

```sh
SCENURGY_REVIEW_WIDTH=1280 node tools/provider-fixtures/asset-review.mjs /tmp/review-transit-fixtures asset-packs/transit-fixtures/previews/hd/plan.json
```

## Captured frames

1280 × 720, HD viewer, studio rig at intensity 1, context enabled, grid off. Seed and LOD/detail are the exposed controls; “preset” means the provider selects its own values. The **Calls** column includes the context contribution (**Stage**). **Buffers** are measured model bytes, including vertex colours, chart UVs and any source map storage. **Maps** is a separate RGBA8 GPU estimate including mip levels; do not add this to Buffers as a transfer count.

| Image | Example | Seed | Detail | Profile | Triangles | Calls | Stage | Buffers (B) | Maps (B) |
| --- | --- | ---: | --- | --- | ---: | ---: | ---: | ---: | ---: |
| [`stair-hood`](stair-hood.jpg) | Glazed arcade | preset | near | deck/matte | 6984 | 7 | 1 | 225072 | 0 |
| [`platform-edge`](platform-edge.jpg) | City edge | preset | near | deck/matte | 4060 | 5 | 1 | 177960 | 0 |
| [`fare-gate`](fare-gate.jpg) | Metro pair | preset | near | deck/matte | 5616 | 8 | 1 | 188064 | 0 |
| [`ticket-machine`](ticket-machine.jpg) | Blue concourse | preset | near | deck/matte | 3404 | 7 | 1 | 99528 | 0 |
| [`platform-screen`](platform-screen.jpg) | Glass barrier | preset | near | deck/matte | 3020 | 7 | 1 | 104712 | 0 |
| [`wheel-stop`](wheel-stop.jpg) | Rubber curb | preset | near | deck/matte | 584 | 5 | 1 | 23856 | 0 |
| [`dock-fender`](dock-fender.jpg) | Ferry berth | preset | near | deck/matte | 2904 | 5 | 1 | 147600 | 0 |
| [`mooring-cleat`](mooring-cleat.jpg) | Harbour cleat | preset | near | deck/matte | 2124 | 4 | 1 | 131400 | 0 |

## Camera and stage

Eye XYZ, target XYZ and vertical FOV in radians at capture. The viewer used a maximum anisotropic filter of 8×. Probe bytes describe the shared reflection resource; shadow size is a side length, not a count of shadow passes. These are settled frames. Device FPS, initial compilation, driver allocations, render targets and real mobile performance are not measured here.

| Card | Eye, target, FOV | Probe (B) | Shadow (px) | Practical lights |
| --- | --- | ---: | ---: | ---: |
| `stair-hood` | `6.64556, 5.08701, 10.1257, 0, 1.735, 0, 0.58` | 32760 | 2048 | 0 |
| `platform-edge` | `2.492, 1.60296, 3.79701, 0, 0.346, 0, 0.58` | 32760 | 2048 | 0 |
| `fare-gate` | `1.91319, 1.47701, 2.91508, 0, 0.512, 0, 0.58` | 32760 | 2048 | 0 |
| `ticket-machine` | `2.24059, 2.0464, 3.48243, 0, 0.91625, 0.0685, 0.58` | 32760 | 2048 | 0 |
| `platform-screen` | `3.75379, 3.08841, 5.72507, 0, 1.195, 0.0055, 0.58` | 32760 | 2048 | 0 |
| `wheel-stop` | `1.17661, 0.678981, 1.79278, 0, 0.0855, 0, 0.58` | 32760 | 2048 | 0 |
| `dock-fender` | `1.01952, 0.881743, 1.84087, 0, 0.3675, 0.28745, 0.58` | 32760 | 2048 | 0 |
| `mooring-cleat` | `0.549805, 0.414275, 0.837725, 0, 0.136954, 0, 0.58` | 32760 | 2048 | 0 |
