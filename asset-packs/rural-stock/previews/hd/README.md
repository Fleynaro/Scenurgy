# Rural stock · HD inspection

[Pack](../../README.md) · [Capture plan](plan.json)

Status: **8 of 8 Gallery cards captured and visually inspected**, one recipe per card. These are native Babylon.js WebGL stills in Chromium 134 on Linux / SwiftShader, not reference art or CPU thumbnails. Inspection checks framing, readable material separation and visible defects on these views; it does not certify every preset, camera or device.

The shared stage supplies context only. It contributes no collision, placement or semantic parts to the inspected object.

## Repeat

Run at the repository root with a fresh output directory. The [plan](plan.json) uses each card’s first preset (index 0) with only the listed explicit overrides. Fitted cameras follow measured bounds. A builder may instead supply a view into a specific opening.

```sh
SCENURGY_REVIEW_WIDTH=1280 node tools/provider-fixtures/asset-review.mjs /tmp/review-rural-stock asset-packs/rural-stock/previews/hd/plan.json
```

## Captured frames

1280 × 720, HD viewer, studio rig at intensity 1, context enabled, grid off. Seed and LOD/detail are the exposed controls; “preset” means the provider selects its own values. The **Calls** column includes the context contribution (**Stage**). **Buffers** are measured model bytes, including vertex colours, chart UVs and any source map storage. **Maps** is a separate RGBA8 GPU estimate including mip levels; do not add this to Buffers as a transfer count.

| Image | Example | Seed | Detail | Profile | Triangles | Calls | Stage | Buffers (B) | Maps (B) |
| --- | --- | ---: | --- | --- | ---: | ---: | ---: | ---: | ---: |
| [`greenhouse`](greenhouse.jpg) | Orangery | 411 | near | landscape | 6432 | 6 | 2 | 276144 | 0 |
| [`hay-bale`](hay-bale.jpg) | Honey roll | 411 | near | landscape | 12624 | 5 | 2 | 542160 | 0 |
| [`stock-trough`](stock-trough.jpg) | Pasture tank | preset | near | landscape | 1872 | 6 | 2 | 80496 | 0 |
| [`horse-jump`](horse-jump.jpg) | Show ring | preset | near | landscape | 4320 | 6 | 2 | 184896 | 0 |
| [`trellis`](trellis.jpg) | Cottage fan | preset | near | landscape | 5424 | 4 | 2 | 233232 | 0 |
| [`draw-well`](draw-well.jpg) | Tile canopy | 411 | near | landscape | 8352 | 9 | 2 | 358608 | 0 |
| [`wheelbarrow`](wheelbarrow.jpg) | Garden barrow | preset | near | landscape | 3792 | 6 | 2 | 163008 | 0 |
| [`windpump`](windpump.jpg) | Prairie rotor | 411 | near | landscape | 8592 | 5 | 2 | 369216 | 0 |

## Camera and stage

Eye XYZ, target XYZ and vertical FOV in radians at capture. The viewer used a maximum anisotropic filter of 8×. Probe bytes describe the shared reflection resource; shadow size is a side length, not a count of shadow passes. These are settled frames. Device FPS, initial compilation, driver allocations, render targets and real mobile performance are not measured here.

| Card | Eye, target, FOV | Probe (B) | Shadow (px) | Practical lights |
| --- | --- | ---: | ---: | ---: |
| `greenhouse` | `8.54025, 4.80535, 7.69092, 0, 1.6335, 0.0481, 0.58` | 32760 | 2048 | 0 |
| `hay-bale` | `2.73104, 1.64149, 2.44352, 0, 0.627183, -0.000535339, 0.58` | 32760 | 2048 | 0 |
| `stock-trough` | `2.79447, 1.48192, 2.49612, 0.00524998, 0.446, 0, 0.58` | 32760 | 2048 | 0 |
| `horse-jump` | `4.93823, 2.74406, 4.41931, 0, 0.91, 0, 0.58` | 32760 | 2048 | 0 |
| `trellis` | `4.14171, 2.66398, 3.70648, 0, 1.12575, 0, 0.58` | 32760 | 2048 | 0 |
| `draw-well` | `5.3097, 3.36198, 4.75174, 0, 1.38996, 0, 0.58` | 32760 | 2048 | 0 |
| `wheelbarrow` | `2.03458, 1.10459, 1.75053, 0.0785, 0.3781, 0, 0.58` | 32760 | 2048 | 0 |
| `windpump` | `13.419, 8.72335, 11.5307, 0.00456882, 3.74124, -0.474094, 0.58` | 32760 | 2048 | 0 |
