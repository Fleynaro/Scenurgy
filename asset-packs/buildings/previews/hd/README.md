# Buildings · HD inspection

[Pack](../../README.md) · [Capture plan](plan.json)

Status: **4 of 4 Gallery cards captured and visually inspected**, one recipe per card. These are native Babylon.js WebGL stills in Chromium 134 on Linux / SwiftShader, not reference art or CPU thumbnails. Inspection checks framing, readable material separation and visible defects on these views; it does not certify every preset, camera or device.

The shared stage supplies context only. It contributes no collision, placement or semantic parts to the inspected object.

## Repeat

Run at the repository root with a fresh output directory. The [plan](plan.json) uses each card’s first preset (index 0) with only the listed explicit overrides. It intentionally keeps automatic framing live, so changing a model's measured bounds may move the camera.

```sh
SCENURGY_REVIEW_WIDTH=1280 node tools/provider-fixtures/asset-review.mjs /tmp/review-buildings asset-packs/buildings/previews/hd/plan.json
```

## Captured frames

1280 × 720, HD viewer, studio rig at intensity 1, context enabled, grid off. Seed and LOD/detail are the exposed controls; “preset” means the provider selects its own values. The **Calls** column includes the context contribution (**Stage**). **Buffers** are measured model bytes, including vertex colours, chart UVs and any source map storage. **Maps** is a separate RGBA8 GPU estimate including mip levels; do not add this to Buffers as a transfer count.

| Image | Example | Seed | Detail | Profile | Triangles | Calls | Stage | Buffers (B) | Maps (B) |
| --- | --- | ---: | --- | --- | ---: | ---: | ---: | ---: | ---: |
| [`houses`](houses.jpg) | Alpine lodge | 41017 | near | landscape | 13404 | 19 | 2 | 723960 | 0 |
| [`apartments`](apartments.jpg) | Amber Avenue | 8317 | near | landscape | 44828 | 14 | 2 | 2420712 | 0 |
| [`commercial`](commercial.jpg) | Helix Exchange | 3127 | near | landscape | 59072 | 12 | 2 | 3176544 | 0 |
| [`industrial`](industrial.jpg) | Copper Junction | 1871 | near | landscape | 34412 | 17 | 2 | 1843272 | 0 |

## Camera and stage

Eye XYZ, target XYZ and vertical FOV in radians at capture. The viewer used a maximum anisotropic filter of 8×. Probe bytes describe the shared reflection resource; shadow size is a side length, not a count of shadow passes. These are settled frames. Device FPS, initial compilation, driver allocations, render targets and real mobile performance are not measured here.

| Card | Eye, target, FOV | Probe (B) | Shadow (px) | Practical lights |
| --- | --- | ---: | ---: | ---: |
| `houses` | `27.6603, 15.9053, 25.5686, 0, 5.63231, 0.815, 0.58` | 32760 | 2048 | 0 |
| `apartments` | `79.032, 46.2855, 70.7271, 0, 16.933, 0, 0.58` | 32760 | 2048 | 0 |
| `commercial` | `167.157, 111.653, 149.592, 0, 49.5707, 0, 0.58` | 32760 | 2048 | 0 |
| `industrial` | `80.3622, 44.3357, 70.2635, -3.665, 13.1279, -4.93392, 0.58` | 32760 | 2048 | 0 |
