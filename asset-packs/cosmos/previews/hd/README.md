# Cosmos · HD inspection

[Pack](../../README.md) · [Capture plan](plan.json)

Status: **7 of 7 Gallery cards captured and visually inspected**, one recipe per card. These are native Babylon.js WebGL stills in Chromium 134 on Linux / SwiftShader, not reference art or CPU thumbnails. Inspection checks framing, readable material separation and visible defects on these views; it does not certify every preset, camera or device.

The planet and asteroid captures use 2K source maps. Those earlier images
used a separate checkbox; the current plan requests that resolution via
the viewer's **HD** quality tier. The asteroid plan now includes the
refined high-detail mineral pigment. A composed system keeps its original
child map budgets and authored sky. The Earth recipe is a synthetic
Earth-like field, not a geographically accurate map.

## Repeat

Run at the repository root with a fresh output directory. The [plan](plan.json) uses each card’s first preset (index 0) with only the listed explicit overrides. It intentionally keeps automatic framing live, so changing a model's measured bounds may move the camera.

```sh
SCENURGY_REVIEW_WIDTH=1280 node tools/provider-fixtures/asset-review.mjs /tmp/review-cosmos asset-packs/cosmos/previews/hd/plan.json
```

## Captured frames

1280 × 720, HD viewer, studio rig at intensity 1, context enabled, grid off. Seed and LOD/detail are the exposed controls; “preset” means the provider selects its own values. The **Calls** column includes the context contribution (**Stage**). **Buffers** are measured model bytes, including vertex colours, chart UVs and any source map storage. **Maps** is a separate RGBA8 GPU estimate including mip levels; do not add this to Buffers as a transfer count.

| Image | Example | Seed | Detail | Profile | Triangles | Calls | Stage | Buffers (B) | Maps (B) |
| --- | --- | ---: | --- | --- | ---: | ---: | ---: | ---: | ---: |
| [`planet`](planet.jpg) | Earth · 2K source | 156 | near | orbit | 53840 | 4 | 1 | 11714736 | 13981016 |
| [`small-body`](small-body.jpg) | Rocky asteroid · earlier 2K source | 156 | near | orbit | 32064 | 3 | 1 | 9114784 | 11184812 |
| [`star`](star.jpg) | Sun | 1729 | near | orbit | 82080 | 4 | 1 | 4160064 | 2796204 |
| [`star-sky`](star-sky.jpg) | Dark Milky Way | 1729 | near | orbit | 122032 | 2 | 0 | 5947224 | 0 |
| [`galaxy`](galaxy.jpg) | Blue grand design | 2707 | near | orbit | 113348 | 9 | 1 | 6347488 | 0 |
| [`nebula`](nebula.jpg) | Ionization front | 2707 | near | orbit | 81704 | 6 | 1 | 4575424 | 0 |
| [`space-system`](space-system.jpg) | Solar System | preset | mid | orbit | 94548 | 35 | 0 | 4039968 | 699052 |

## Camera and stage

Eye XYZ, target XYZ and vertical FOV in radians at capture. The viewer used a maximum anisotropic filter of 8×. Probe bytes describe the shared reflection resource; shadow size is a side length, not a count of shadow passes. These are settled frames. Device FPS, initial compilation, driver allocations, render targets and real mobile performance are not measured here.

| Card | Eye, target, FOV | Probe (B) | Shadow (px) | Practical lights |
| --- | --- | ---: | ---: | ---: |
| `planet` | `2.48171, 1.62876, 3.54477, 0, 0, 0, 0.58` | 32760 | off | 0 |
| `small-body` | `2.41641, 1.58063, 3.46112, -0.00211871, -0.00665474, 0.00659683, 0.58` | 32760 | off | 0 |
| `star` | `2.70646, 1.77541, 3.86992, 0.00268263, 0.000913143, 0.00795496, 0.58` | 32760 | off | 0 |
| `star-sky` | `0.0120517, 0.0105741, 0.0234585, -0.00437295, -0.000205398, -1.72853e-06, 0.58` | 32760 | off | 0 |
| `galaxy` | `2.79387, 1.81551, 3.94825, 0.0239511, -0.00239623, -0.00819433, 0.58` | 32760 | off | 0 |
| `nebula` | `2.14846, 1.40321, 2.85495, 0.0342412, 0.0156405, -0.164901, 0.58` | 32760 | off | 0 |
| `space-system` | `6.98404, 4.59044, 10.1374, -0.00931263, 0.000675976, 0.148343, 0.58` | 32760 | off | 0 |
