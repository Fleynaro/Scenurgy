# Utilities · HD inspection

[Pack](../../README.md) · [Capture plan](plan.json)

Status: **8 of 8 Gallery cards captured and visually inspected**, one recipe per card. These are native Babylon.js WebGL stills in Chromium 134 on Linux / SwiftShader, not reference art or CPU thumbnails. Inspection checks framing, readable material separation and visible defects on these views; it does not certify every preset, camera or device.

The shared stage supplies context only. It contributes no collision, placement or semantic parts to the inspected object.

## Repeat

Run at the repository root with a fresh output directory. The [plan](plan.json) uses each card’s first preset (index 0) with only the listed explicit overrides. It intentionally keeps automatic framing live, so changing a model's measured bounds may move the camera.

```sh
SCENURGY_REVIEW_WIDTH=1280 node tools/provider-fixtures/asset-review.mjs /tmp/review-utilities asset-packs/utilities/previews/hd/plan.json
```

## Captured frames

1280 × 720, HD viewer, studio rig at intensity 1, context enabled, grid off. Seed and LOD/detail are the exposed controls; “preset” means the provider selects its own values. The **Calls** column includes the context contribution (**Stage**). **Buffers** are measured model bytes, including vertex colours, chart UVs and any source map storage. **Maps** is a separate RGBA8 GPU estimate including mip levels; do not add this to Buffers as a transfer count.

| Image | Example | Seed | Detail | Profile | Triangles | Calls | Stage | Buffers (B) | Maps (B) |
| --- | --- | ---: | --- | --- | ---: | ---: | ---: | ---: | ---: |
| [`drain-grate`](drain-grate.jpg) | Quayside | preset | near | deck/matte | 1536 | 4 | 1 | 67296 | 0 |
| [`access-cover`](access-cover.jpg) | Civic bronze | preset | near | deck/matte | 2824 | 5 | 1 | 135696 | 0 |
| [`service-pole`](service-pole.jpg) | Timber line | preset | near | deck/matte | 3360 | 6 | 1 | 143760 | 0 |
| [`service-cabinet`](service-cabinet.jpg) | Verge cabinet | preset | near | deck/matte | 2688 | 7 | 1 | 115584 | 0 |
| [`hydrant`](hydrant.jpg) | Dock red | preset | near | deck/matte | 4640 | 4 | 1 | 218592 | 0 |
| [`pipe-section`](pipe-section.jpg) | Pier span | preset | near | deck/matte | 2640 | 5 | 1 | 139104 | 0 |
| [`water-stand`](water-stand.jpg) | Garden brass | preset | near | deck/matte | 3200 | 5 | 1 | 147984 | 0 |
| [`condenser`](condenser.jpg) | Twin fan | preset | near | deck/matte | 6752 | 5 | 1 | 323808 | 0 |

## Camera and stage

Eye XYZ, target XYZ and vertical FOV in radians at capture. The viewer used a maximum anisotropic filter of 8×. Probe bytes describe the shared reflection resource; shadow size is a side length, not a count of shadow passes. These are settled frames. Device FPS, initial compilation, driver allocations, render targets and real mobile performance are not measured here.

| Card | Eye, target, FOV | Probe (B) | Shadow (px) | Practical lights |
| --- | --- | ---: | ---: | ---: |
| `drain-grate` | `0.603161, 0.343262, 0.899462, 0, 0.0390288, -0.01956, 0.58` | 32760 | 2048 | 0 |
| `access-cover` | `0.501348, 0.286761, 0.763893, 0, 0.0338816, 0, 0.58` | 32760 | 2048 | 0 |
| `service-pole` | `7.83871, 7.21414, 11.9437, 0, 3.26031, 0, 0.58` | 32760 | 2048 | 0 |
| `service-cabinet` | `2.16589, 1.83847, 3.31759, 0, 0.746, 0.017472, 0.58` | 32760 | 2048 | 0 |
| `hydrant` | `1.1182, 1.01902, 1.73733, 0, 0.455, 0.0335472, 0.58` | 32760 | 2048 | 0 |
| `pipe-section` | `1.76216, 1.29031, 2.69332, 0, 0.401475, 0.00835454, 0.58` | 32760 | 2048 | 0 |
| `water-stand` | `1.56505, 1.43441, 2.5758, 0, 0.645, 0.191173, 0.58` | 32760 | 2048 | 0 |
| `condenser` | `1.25051, 0.946404, 1.90538, 0, 0.315648, 0, 0.58` | 32760 | 2048 | 0 |
