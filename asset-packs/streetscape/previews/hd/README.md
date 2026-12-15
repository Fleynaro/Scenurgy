# Streetscape · HD inspection

[Pack](../../README.md) · [Capture plan](plan.json)

Status: **11 of 11 Gallery cards captured and visually inspected**. The first nine use one recipe per card. The [two traffic cards](#traffic-cards) have a separate review of all twelve presets. These are native Babylon.js WebGL stills in Chromium 134 on Linux / SwiftShader, not reference art or CPU thumbnails. Inspection checks framing, readable material separation and visible defects on these views; it does not certify every preset, camera or device.

The shared stage supplies context only. It contributes no collision, placement or semantic parts to the inspected object.

## Repeat

Run at the repository root with a fresh output directory. The [plan](plan.json) uses each card’s first preset (index 0) with only the listed explicit overrides. Fitted cameras follow measured bounds. A builder may instead supply a view into a specific opening.

```sh
SCENURGY_REVIEW_WIDTH=1280 node tools/provider-fixtures/asset-review.mjs /tmp/review-streetscape asset-packs/streetscape/previews/hd/plan.json
```

## Captured frames

1280 × 720, HD viewer, studio rig at intensity 1, context enabled, grid off. Seed and LOD/detail are the exposed controls; “preset” means the provider selects its own values. The **Calls** column includes the context contribution (**Stage**). **Buffers** are measured model bytes, including vertex colours, chart UVs and any source map storage. **Maps** is a separate RGBA8 GPU estimate including mip levels; do not add this to Buffers as a transfer count.

| Image | Example | Seed | Detail | Profile | Triangles | Calls | Stage | Buffers (B) | Maps (B) |
| --- | --- | ---: | --- | --- | ---: | ---: | ---: | ---: | ---: |
| [`fence`](fence.jpg) | Manor ironwork | 137 | near | landscape | 9840 | 6 | 2 | 404304 | 0 |
| [`street-light`](street-light.jpg) | Promenade triad | preset | near | landscape | 3520 | 5 | 2 | 115296 | 0 |
| [`planter`](planter.jpg) | Rose trough | 137 | near | landscape | 10272 | 8 | 2 | 324624 | 0 |
| [`bollard`](bollard.jpg) | Night markers | preset | near | landscape | 1152 | 5 | 2 | 35424 | 0 |
| [`shelter`](shelter.jpg) | City line | preset | near | landscape | 4896 | 7 | 2 | 208176 | 0 |
| [`waiting-seats`](waiting-seats.jpg) | Quayside blue | preset | near | landscape | 2784 | 6 | 2 | 100896 | 0 |
| [`cycle-rack`](cycle-rack.jpg) | Market stands | preset | near | landscape | 4608 | 4 | 2 | 141696 | 0 |
| [`litter-bin`](litter-bin.jpg) | Garden bin | preset | near | landscape | 6048 | 7 | 2 | 239616 | 0 |
| [`direction-post`](direction-post.jpg) | Canal walks | preset | near | landscape | 3616 | 5 | 2 | 147792 | 0 |

## Camera and stage

Eye XYZ, target XYZ and vertical FOV in radians at capture. The viewer used a maximum anisotropic filter of 8×. Probe bytes describe the shared reflection resource; shadow size is a side length, not a count of shadow passes. These are settled frames. Device FPS, initial compilation, driver allocations, render targets and real mobile performance are not measured here.

| Card | Eye, target, FOV | Probe (B) | Shadow (px) | Practical lights |
| --- | --- | ---: | ---: | ---: |
| `fence` | `6.3837, 3.21091, 5.71288, 0, 0.84, 0, 0.58` | 32760 | 2048 | 0 |
| `street-light` | `7.44502, 5.06008, 6.66268, 0, 2.295, 0, 0.58` | 32760 | 2048 | 0 |
| `planter` | `2.65268, 1.4633, 2.37393, 0, 0.478092, 0, 0.58` | 32760 | 2048 | 0 |
| `bollard` | `3.34854, 1.72365, 2.99667, 0, 0.48, 0, 0.58` | 32760 | 2048 | 0 |
| `shelter` | `7.43073, 4.24513, 6.64989, 0, 1.48535, 0, 0.58` | 32760 | 2048 | 0 |
| `waiting-seats` | `2.58265, 1.39271, 2.25461, 0, 0.43351, -0.0566486, 0.58` | 32760 | 2048 | 0 |
| `cycle-rack` | `2.77123, 1.438, 2.48002, 0, 0.408764, 0, 0.58` | 32760 | 2048 | 0 |
| `litter-bin` | `1.99414, 1.32062, 1.78459, 0, 0.58, 0, 0.58` | 32760 | 2048 | 0 |
| `direction-post` | `4.51941, 3.01527, 3.77963, 0.0868231, 1.369, -0.187175, 0.58` | 32760 | 2048 | 0 |

## Traffic cards

[Eight road signs](../../traffic-sign/README.md) · [Four signals](../../traffic-signal/README.md) · [Traffic review plan](traffic.json)

The second pass uses the public Gallery in Chromium 134 / Linux SwiftShader with HD materials, High inspection geometry and the landscape stage. The builders’ contact sheets are centre crops of the 896 × 504 frames (552 × 490 pixels, shown at 440 × 390). Recreate the original frames with:

```sh
SCENURGY_REVIEW_WIDTH=896 SCENURGY_REVIEW_SCOPED=1 node tools/provider-fixtures/asset-review.mjs /tmp/review-traffic asset-packs/streetscape/previews/hd/traffic.json
```

Below, each row shows the rear at Near, then a Mid and a Far example. These keep the camera close for inspection. The Mid stop sign retains its lettering (1,312 triangles). The Far priority sign retains its three diamond fields (112 triangles). The amber signal at Mid has 1,728 triangles. The green signal at Far has 144 triangles and preserves its three circuit owners. These are different presets, not a time series.

![Back plates, middle distance and low-cost distant representations of both fixtures](traffic-review.jpg)

## City stock

The [review plan](city.json) uses HD materials, High geometry and a landscape context. Reproduce the four example sheets with this command, then centre-frame the four shots in preset order. Geometry tiers are checked independently by the [three-level integration tests](../../../../tests/integration/assets/streetscape.test.ts). These are native model captures, not proof of automatic city placement.

```sh
SCENURGY_REVIEW_WIDTH=640 SCENURGY_REVIEW_SCOPED=1 node tools/provider-fixtures/asset-review.mjs /tmp/street-city asset-packs/streetscape/previews/hd/city.json
```
