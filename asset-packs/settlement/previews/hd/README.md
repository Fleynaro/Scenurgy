# Settlement · HD inspection

[Pack](../../README.md) · [Capture plan](plan.json)

Status: **24 of 24 Gallery cards captured and visually inspected**, one recipe per card. These are native Babylon.js WebGL stills in Chromium 134 on Linux / SwiftShader, not reference art or CPU thumbnails. Inspection checks framing, readable material separation and visible defects on these views; it does not certify every preset, camera or device.

## Repeat

Run at the repository root with a fresh output directory. The [plan](plan.json) uses each card’s first preset (index 0) with only the listed explicit overrides. Fitted cameras follow measured bounds. A builder may instead supply a view into a specific opening.

```sh
SCENURGY_REVIEW_WIDTH=1280 node tools/provider-fixtures/asset-review.mjs /tmp/review-settlement asset-packs/settlement/previews/hd/plan.json
```

## Captured frames

1280 × 720, HD viewer, studio rig at intensity 1, context enabled, grid off. Seed and LOD/detail are the exposed controls; “preset” means the provider selects its own values. The **Calls** column includes the context contribution (**Stage**). **Buffers** are measured model bytes, including vertex colours, chart UVs and any source map storage. **Maps** is a separate RGBA8 GPU estimate including mip levels; do not add this to Buffers as a transfer count.

| Image                                  | Example           |   Seed | Detail | Profile   | Triangles | Calls | Stage | Buffers (B) | Maps (B) |
| -------------------------------------- | ----------------- | -----: | ------ | --------- | --------: | ----: | ----: | ----------: | -------: |
| [`gable-cottage`](gable-cottage.jpg)   | Finished cottage  | preset | preset | landscape |       316 |    29 |     2 |       17160 |        0 |
| [`crossing-deck`](crossing-deck.jpg)   | Complete crossing | preset | preset | landscape |       408 |    36 |     2 |       22032 |        0 |
| [`hall-shell`](hall-shell.jpg)         | Complete hall     | preset | preset | landscape |      1840 |   156 |     2 |       99456 |        0 |
| [`hall-stair`](hall-stair.jpg)         | Complete flight   | preset | preset | landscape |       192 |    38 |     2 |        9648 |        0 |
| [`level-pavement`](level-pavement.jpg) | Footpath          | preset | preset | landscape |        12 |     3 |     2 |         648 |        0 |

## Camera and stage

Eye XYZ, target XYZ and vertical FOV in radians at capture. The viewer used a maximum anisotropic filter of 8×. Probe bytes describe the shared reflection resource; shadow size is a side length, not a count of shadow passes. These are settled frames. Device FPS, initial compilation, driver allocations, render targets and real mobile performance are not measured here.

| Card             | Eye, target, FOV                                      | Probe (B) | Shadow (px) | Practical lights |
| ---------------- | ----------------------------------------------------- | --------: | ----------: | ---------------: |
| `gable-cottage`  | `18.2222, 8.21603, 13.6226, 3, 2.5625, 0, 0.58`       |     32760 |        2048 |                0 |
| `crossing-deck`  | `39.9148, 24.826, 23.1916, 14, -0.0625, 0, 0.58`      |     32760 |        2048 |                0 |
| `hall-shell`     | `37.3859, 15.2264, 26.2979, 8, 4.3125, 0, 0.58`       |     32760 |        2048 |                0 |
| `hall-stair`     | `14.4277, 4.64166, 4.07008, 5.96875, 1.5, -3.5, 0.58` |     32760 |        2048 |                0 |
| `level-pavement` | `11.2595, 7.38706, 7.24663, 4, 0.0625, 0.75, 0.58`    |     32760 |        2048 |                0 |
