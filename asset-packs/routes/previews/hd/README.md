# Routes · HD inspection

[Pack](../../README.md) · [Capture plan](plan.json)

Status: **6 of 6 Gallery cards captured and visually inspected**, one recipe per card. These are native Babylon.js WebGL stills in Chromium 134 on Linux / SwiftShader, not reference art or CPU thumbnails. Inspection checks framing, readable material separation and visible defects on these views; it does not certify every preset, camera or device.

The ground is an inspection receiver, not a graded terrain solution. Finite ends and isolated junctions are intentional. The elevated pedestrian flight is viewed from above without a fictitious ground far beneath the upper portal.

## Repeat

Run at the repository root with a fresh output directory. The [plan](plan.json) uses each card’s first preset (index 0) with only the listed explicit overrides. Fitted cameras follow measured bounds. A builder may instead supply a view into a specific opening.

```sh
SCENURGY_REVIEW_WIDTH=1280 node tools/provider-fixtures/asset-review.mjs /tmp/review-routes asset-packs/routes/previews/hd/plan.json
```

## Captured frames

1280 × 720, HD viewer, studio rig at intensity 1, context enabled, grid off. Seed and LOD/detail are the exposed controls; “preset” means the provider selects its own values. The **Calls** column includes the context contribution (**Stage**). **Buffers** are measured model bytes, including vertex colours, chart UVs and any source map storage. **Maps** is a separate RGBA8 GPU estimate including mip levels; do not add this to Buffers as a transfer count.

| Image | Example | Seed | Detail | Profile | Triangles | Calls | Stage | Buffers (B) | Maps (B) |
| --- | --- | ---: | --- | --- | ---: | ---: | ---: | ---: | ---: |
| [`bridges`](bridges.jpg) | Harbour stays | preset | 0 | landscape | 5656 | 7 | 2 | 441168 | 0 |
| [`roadway`](roadway.jpg) | Civic boulevard | 46 | 0 | landscape | 1652 | 12 | 2 | 128856 | 0 |
| [`interchange`](interchange.jpg) | Four-ramp diamond | 46 | 0 | landscape | 43314 | 15 | 2 | 3515784 | 0 |
| [`rail`](rail.jpg) | River valley | 358 | 0 | landscape | 7532 | 12 | 2 | 587496 | 0 |
| [`level-crossing`](level-crossing.jpg) | Town crossing | 358 | 0 | landscape | 8210 | 35 | 2 | 640380 | 0 |
| [`pedestrian`](pedestrian.jpg) | Mosaic ascent | 47 | 0 | landscape/none | 10226 | 7 | 0 | 797628 | 0 |

## Camera and stage

Eye XYZ, target XYZ and vertical FOV in radians at capture. The viewer used a maximum anisotropic filter of 8×. Probe bytes describe the shared reflection resource; shadow size is a side length, not a count of shadow passes. These are settled frames. Device FPS, initial compilation, driver allocations, render targets and real mobile performance are not measured here.

| Card | Eye, target, FOV | Probe (B) | Shadow (px) | Practical lights |
| --- | --- | ---: | ---: | ---: |
| `bridges` | `58.1347, 32.1029, 86.0257, 0, 10.5116, 34, 0.58` | 32760 | 2048 | 0 |
| `roadway` | `29.4056, 37.1444, 57.9137, -7.37023, 0.816, 25.0024, 0.58` | 32760 | 2048 | 0 |
| `interchange` | `265.377, 268.764, 237.491, 0, 3.797, 0, 0.58` | 32760 | 2048 | 0 |
| `rail` | `15.5297, 13.205, 20.0495, 1.70488, -0.100581, 7.6774, 0.58` | 32760 | 2048 | 0 |
| `level-crossing` | `22.172, 21.9056, 31.8421, 0, -0.28725, 12, 0.58` | 32760 | 2048 | 0 |
| `pedestrian` | `10.0131, 13.546, 12.6901, 2.41994, 1.71, 5.89479, 0.58` | 32760 | 2048 | 0 |
