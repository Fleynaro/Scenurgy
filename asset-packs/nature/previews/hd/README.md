# Nature · HD inspection

[Pack](../../README.md) · [Capture plan](plan.json)

Status: **9 of 9 Gallery cards captured and visually inspected**, one recipe per card. These are native Babylon.js WebGL stills in Chromium 134 on Linux / SwiftShader, not reference art or CPU thumbnails. Inspection checks framing, readable material separation and visible defects on these views; it does not certify every preset, camera or device.

The angular **subtractive-volume** is the actual voxel builder, shown from its entrance rather than behind a shoulder. The water and terrain cards are finite survey sections, not complete landscapes. The inspector omits a second ground plane under those sections. See the [surface notes](../../gallery/README.md) for how bank and water materials are sampled.

## Repeat

Run at the repository root with a fresh output directory. The [plan](plan.json) uses each card’s first preset (index 0) with only the listed explicit overrides. Fitted cameras follow measured bounds. A builder may instead supply a view into a specific opening.

```sh
SCENURGY_REVIEW_WIDTH=1280 node tools/provider-fixtures/asset-review.mjs /tmp/review-nature asset-packs/nature/previews/hd/plan.json
```

## Captured frames

1280 × 720, HD viewer, studio rig at intensity 1, context enabled, grid off. Seed and LOD/detail are the exposed controls; “preset” means the provider selects its own values. The **Calls** column includes the context contribution (**Stage**). **Buffers** are measured model bytes, including vertex colours, chart UVs and any source map storage. **Maps** is a separate RGBA8 GPU estimate including mip levels; do not add this to Buffers as a transfer count.

| Image                                          | Example          |   Seed | Detail | Profile        | Triangles | Calls | Stage | Buffers (B) | Maps (B) |
| ---------------------------------------------- | ---------------- | -----: | ------ | -------------- | --------: | ----: | ----: | ----------: | -------: |
| [`branching-tree`](branching-tree.jpg)         | Open-grown oak   |  41017 | 0      | landscape      |      8620 |     3 |     2 |     1652824 |  1398100 |
| [`relief-tile`](relief-tile.jpg)               | Grassland folds  |   1729 | 32     | landscape/none |      2424 |     1 |     0 |      319600 |   349524 |
| [`subtractive-volume`](subtractive-volume.jpg) | Rock arch        | preset | preset | landscape      |      1856 |     3 |     2 |      392064 |   349524 |
| [`lake-surface`](lake-surface.jpg)             | Round tarn       | preset | 32     | landscape/none |      3198 |     2 |     0 |      408920 |   436904 |
| [`river-reach`](river-reach.jpg)               | Shallow crossing | preset | 16     | landscape/none |       828 |     2 |     0 |      350152 |   436904 |
| [`grass`](grass.jpg)                           | Meadow fescue    |    341 | 0      | landscape      |      3816 |     3 |     2 |      152656 |        0 |
| [`rosette`](rosette.jpg)                       | Field daisies    |    341 | 0      | landscape      |      3496 |     3 |     2 |      124736 |        0 |
| [`shrub`](shrub.jpg)                           | Dog rose         |    341 | 0      | landscape      |     20844 |     3 |     2 |      790184 |        0 |
| [`rock`](rock.jpg)                             | Lichen granite   |   1801 | 0      | landscape      |      6208 |     3 |     2 |      162128 |        0 |

## Camera and stage

Eye XYZ, target XYZ and vertical FOV in radians at capture. The viewer used a maximum anisotropic filter of 8×. Probe bytes describe the shared reflection resource; shadow size is a side length, not a count of shadow passes. These are settled frames. Device FPS, initial compilation, driver allocations, render targets and real mobile performance are not measured here.

| Card                 | Eye, target, FOV                                                       | Probe (B) | Shadow (px) | Practical lights |
| -------------------- | ---------------------------------------------------------------------- | --------: | ----------: | ---------------: |
| `branching-tree`     | `23.5331, 15.2439, 20.0057, 0.666527, 6.75124, -0.45797, 0.58`         |     32760 |        2048 |                0 |
| `relief-tile`        | `124.826, 102.581, 115.071, 32, -0.2305, 32, 0.58`                     |     32760 |        2048 |                0 |
| `subtractive-volume` | `11, 12, 40, 7, 4, 7, 0.58`                                            |     32760 |        2048 |                0 |
| `lake-surface`       | `116.177, 98.7319, 107.331, 32, 5.5, 32, 0.58`                         |     32760 |        2048 |                0 |
| `river-reach`        | `129.68, 111.187, 119.415, 32, 3, 32, 0.58`                            |     32760 |        2048 |                0 |
| `grass`              | `1.37836, 0.860474, 1.18584, 0.0408607, 0.363726, -0.0111094, 0.58`    |     32760 |        2048 |                0 |
| `rosette`            | `0.703239, 0.421388, 0.612248, 0.0139318, 0.165379, -0.00462443, 0.58` |     32760 |        2048 |                0 |
| `shrub`              | `1.48003, 0.971492, 1.30208, -0.0195466, 0.41455, -0.0399103, 0.58`    |     32760 |        2048 |                0 |
| `rock`               | `2.85209, 1.5301, 2.59651, -0.0482152, 0.452924, 0.000980765, 0.58`    |     32760 |        2048 |                0 |
