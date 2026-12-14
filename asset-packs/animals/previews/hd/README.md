# Animals · HD inspection

[Pack](../../README.md) · [Capture plan](plan.json)

Status: **7 of 7 Gallery cards captured and visually inspected**, one recipe per card. These are native Babylon.js WebGL stills in Chromium 134 on Linux / SwiftShader, not reference art or CPU thumbnails. Inspection checks framing, readable material separation and visible defects on these views; it does not certify every preset, camera or device.

The stills show the original rigged stock at rest. The Horse row is the historical procedural baseline, not the current [fitted Models body](../../horses/README.md). They do not evaluate gait or garment fit in motion.

## Repeat

Run at the repository root with a fresh output directory. The [plan](plan.json) uses each card’s first preset (index 0) with only the listed explicit overrides. It intentionally keeps automatic framing live, so changing a model's measured bounds may move the camera.

```sh
SCENURGY_REVIEW_WIDTH=1280 node tools/provider-fixtures/asset-review.mjs /tmp/review-animals asset-packs/animals/previews/hd/plan.json
```

## Captured frames

1280 × 720, HD viewer, studio rig at intensity 1, context enabled, grid off. Seed and LOD/detail are the exposed controls; “preset” means the provider selects its own values. The **Calls** column includes the context contribution (**Stage**). **Buffers** are measured model bytes, including vertex colours, chart UVs and any source map storage. **Maps** is a separate RGBA8 GPU estimate including mip levels; do not add this to Buffers as a transfer count.

| Image | Example | Seed | Detail | Profile | Triangles | Calls | Stage | Buffers (B) | Maps (B) |
| --- | --- | ---: | --- | --- | ---: | ---: | ---: | ---: | ---: |
| [`ruminant`](ruminant.jpg) | Red stag | 413 | near | landscape | 27340 | 7 | 2 | 1288232 | 0 |
| [`felid`](felid.jpg) | Bengal tiger | 413 | near | landscape | 27272 | 8 | 2 | 1308048 | 0 |
| [`crocodilian`](crocodilian.jpg) | Nile crocodile | 413 | near | landscape | 22352 | 8 | 2 | 1023604 | 0 |
| [`snake`](snake.jpg) | Ball python | 413 | near | landscape | 23568 | 7 | 2 | 1091072 | 0 |
| [`bird`](bird.jpg) | Bald eagle | 413 | near | landscape | 15628 | 7 | 2 | 754720 | 0 |
| [`horse`](horse.jpg) | Bay | 413 | near | landscape | 20132 | 7 | 2 | 979592 | 0 |
| [`dog`](dog.jpg) | German Shepherd | 413 | near | landscape | 21232 | 8 | 2 | 1030336 | 0 |

## Camera and stage

Eye XYZ, target XYZ and vertical FOV in radians at capture. The viewer used a maximum anisotropic filter of 8×. Probe bytes describe the shared reflection resource; shadow size is a side length, not a count of shadow passes. These are settled frames. Device FPS, initial compilation, driver allocations, render targets and real mobile performance are not measured here.

| Card | Eye, target, FOV | Probe (B) | Shadow (px) | Practical lights |
| --- | --- | ---: | ---: | ---: |
| `ruminant` | `3.81869, 2.50211, 3.56774, 0, 1.08384, 0.150324, 0.58` | 32760 | 2048 | 0 |
| `felid` | `2.1244, 1.28354, 1.84412, 0, 0.494536, -0.0570488, 0.58` | 32760 | 2048 | 0 |
| `crocodilian` | `2.38406, 2.43413, 1.69397, -0.00364874, 0.18232, -0.442838, 0.58` | 32760 | 2048 | 0 |
| `snake` | `0.926458, 0.876526, 0.814088, 0.0684336, 0.0526783, 0.0462269, 0.58` | 32760 | 2048 | 0 |
| `bird` | `1.34927, 0.739899, 1.15872, 0, 0.23878, -0.0487649, 0.58` | 32760 | 2048 | 0 |
| `horse` | `3.98089, 2.60174, 3.74269, 0, 1.12324, 0.180124, 0.58` | 32760 | 2048 | 0 |
| `dog` | `1.85942, 1.15964, 1.59331, 0, 0.469053, -0.070716, 0.58` | 32760 | 2048 | 0 |
