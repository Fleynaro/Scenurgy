# Public space · HD inspection

[Pack](../../README.md) · [Capture plan](plan.json)

Status: **9 of 9 Gallery cards captured and visually inspected**, one recipe per card. These are native Babylon.js WebGL stills in Chromium 134 on Linux / SwiftShader, not reference art or CPU thumbnails. Inspection checks framing, readable material separation and visible defects on these views; it does not certify every preset, camera or device.

The shared stage supplies context only. It contributes no collision, placement or semantic parts to the inspected object.

## Repeat

Run at the repository root with a fresh output directory. The [plan](plan.json) uses each card’s first preset (index 0) with only the listed explicit overrides. Fitted cameras follow measured bounds. A builder may instead supply a view into a specific opening.

```sh
SCENURGY_REVIEW_WIDTH=1280 node tools/provider-fixtures/asset-review.mjs /tmp/review-public-space asset-packs/public-space/previews/hd/plan.json
```

## Captured frames

1280 × 720 (the additional statue view is 640 × 360, High geometry), HD viewer, studio rig at intensity 1, context enabled, grid off. Seed and LOD/detail are the exposed controls; “preset” means the provider selects its own values. The **Calls** column includes the context contribution (**Stage**). **Buffers** are measured model bytes, including vertex colours, chart UVs and any source map storage. **Maps** is a separate RGBA8 GPU estimate including mip levels; do not add this to Buffers as a transfer count.

| Image | Example | Seed | Detail | Profile | Triangles | Calls | Stage | Buffers (B) | Maps (B) |
| --- | --- | ---: | --- | --- | ---: | ---: | ---: | ---: | ---: |
| [`fountain`](fountain.jpg) | Promenade | preset | near | landscape | 11328 | 6 | 2 | 350832 | 0 |
| [`memorial`](memorial.jpg) | Obelisk | preset | near | landscape | 752 | 5 | 2 | 30864 | 0 |
| [`pergola`](pergola.jpg) | Garden oak | preset | near | landscape | 5616 | 5 | 2 | 241488 | 0 |
| [`street-clock`](street-clock.jpg) | Brass dial | preset | near | landscape | 8000 | 5 | 2 | 317952 | 0 |
| [`swing`](swing.jpg) | Courtyard | preset | near | landscape | 1984 | 5 | 2 | 70704 | 0 |
| [`climbing-frame`](climbing-frame.jpg) | Sun dome | preset | near | landscape | 12864 | 5 | 2 | 395568 | 0 |
| [`sports-goal`](sports-goal.jpg) | Five-a-side | preset | near | landscape | 5280 | 6 | 2 | 165408 | 0 |
| [`basketball-hoop`](basketball-hoop.jpg) | Glass court | preset | near | landscape | 5584 | 8 | 2 | 180960 | 0 |
| [`statue`](statue.jpg) | Orator | preset | near | landscape | 11664 | 5 | 2 | 213600 | 0 |

## Camera and stage

Eye XYZ, target XYZ and vertical FOV in radians at capture. The viewer used a maximum anisotropic filter of 8×. Probe bytes describe the shared reflection resource; shadow size is a side length, not a count of shadow passes. These are settled frames. Device FPS, initial compilation, driver allocations, render targets and real mobile performance are not measured here.

| Card | Eye, target, FOV | Probe (B) | Shadow (px) | Practical lights |
| --- | --- | ---: | ---: | ---: |
| `fountain` | `6.52449, 3.67206, 5.83888, 0, 1.24886, 0, 0.58` | 32760 | 2048 | 0 |
| `memorial` | `11.0335, 7.14284, 9.87406, 0, 3.045, 0, 0.58` | 32760 | 2048 | 0 |
| `pergola` | `8.91575, 4.85083, 7.97886, 0, 1.53951, 0, 0.58` | 32760 | 2048 | 0 |
| `street-clock` | `6.16392, 4.18928, 5.5162, 0, 1.9, 0, 0.58` | 32760 | 2048 | 0 |
| `swing` | `6.58775, 3.76357, 5.8955, 0, 1.31687, 0, 0.58` | 32760 | 2048 | 0 |
| `climbing-frame` | `5.95089, 3.21836, 5.32556, 0, 1.0082, 0, 0.58` | 32760 | 2048 | 0 |
| `sports-goal` | `6.90163, 3.66527, 5.44731, 0, 1.102, -0.72908, 0.58` | 32760 | 2048 | 0 |
| `basketball-hoop` | `6.42148, 4.34519, 6.58245, 0, 1.96025, 0.83575, 0.58` | 32760 | 2048 | 0 |
| `statue` | `-4.3, 3.12, 7, 0, 2.26, 0, 0.69` | 32760 | 2048 | 0 |
