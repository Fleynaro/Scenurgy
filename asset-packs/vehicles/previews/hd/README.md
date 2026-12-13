# Vehicles · HD inspection

[Pack](../../README.md) · [Capture plan](plan.json)

Status: **7 of 7 Gallery cards captured and visually inspected**, one recipe per card. These are native Babylon.js WebGL stills in Chromium 134 on Linux / SwiftShader, not reference art or CPU thumbnails. Inspection checks framing, readable material separation and visible defects on these views; it does not certify every preset, camera or device.

The common panel floor is a static inspection deck, including for the ship and aircraft. This is not a water, flight or traffic simulation.

## Repeat

Run at the repository root with a fresh output directory. The [plan](plan.json) uses each card’s first preset (index 0) with only the listed explicit overrides. It intentionally keeps automatic framing live, so changing a model's measured bounds may move the camera.

```sh
SCENURGY_REVIEW_WIDTH=1280 node tools/provider-fixtures/asset-review.mjs /tmp/review-vehicles asset-packs/vehicles/previews/hd/plan.json
```

## Captured frames

1280 × 720, HD viewer, studio rig at intensity 1, context enabled, grid off. Seed and LOD/detail are the exposed controls; “preset” means the provider selects its own values. The **Calls** column includes the context contribution (**Stage**). **Buffers** are measured model bytes, including vertex colours, chart UVs and any source map storage. **Maps** is a separate RGBA8 GPU estimate including mip levels; do not add this to Buffers as a transfer count.

| Image | Example | Seed | Detail | Profile | Triangles | Calls | Stage | Buffers (B) | Maps (B) |
| --- | --- | ---: | --- | --- | ---: | ---: | ---: | ---: | ---: |
| [`modern-car`](modern-car.jpg) | Carmine S · Sports sedan | 71026 | near | deck | 35744 | 26 | 1 | 2000448 | 0 |
| [`motorcycle`](motorcycle.jpg) | Apex · Supersport | 201 | near | deck | 30692 | 23 | 1 | 1839864 | 0 |
| [`modular-truck`](modular-truck.jpg) | Copperline · Highway 6×4 | 1103 | near | deck | 43922 | 26 | 1 | 2534124 | 0 |
| [`passenger-bus`](passenger-bus.jpg) | Azure · Low-floor city bus | 2701 | near | deck | 31928 | 27 | 1 | 1838688 | 0 |
| [`modular-train`](modular-train.jpg) | Ural 302 | 173 | near | deck | 18728 | 23 | 1 | 1123008 | 0 |
| [`civil-aircraft`](civil-aircraft.jpg) | Meridian · 180 | 941 | near | deck | 119962 | 20 | 1 | 6357852 | 0 |
| [`procedural-ships`](procedural-ships.jpg) | Riviera 27 | 83 | near | deck | 9050 | 17 | 1 | 500508 | 0 |

## Camera and stage

Eye XYZ, target XYZ and vertical FOV in radians at capture. The viewer used a maximum anisotropic filter of 8×. Probe bytes describe the shared reflection resource; shadow size is a side length, not a count of shadow passes. These are settled frames. Device FPS, initial compilation, driver allocations, render targets and real mobile performance are not measured here.

| Card | Eye, target, FOV | Probe (B) | Shadow (px) | Practical lights |
| --- | --- | ---: | ---: | ---: |
| `modern-car` | `3.88436, 2.66926, 5.90112, 0, 0.71, -0.0173836, 0.58` | 32760 | 2048 | 0 |
| `motorcycle` | `2.04506, 1.64642, 3.111, 0, 0.6149, -0.005, 0.58` | 32760 | 2048 | 0 |
| `modular-truck` | `8.94411, 6.59196, 9.06465, 0, 2.08057, -4.56328, 0.58` | 32760 | 2048 | 0 |
| `passenger-bus` | `9.58667, 6.452, 8.58199, 0, 1.6165, -6.025, 0.58` | 32760 | 2048 | 0 |
| `modular-train` | `15.0951, 10.5399, 13, 0, 2.926, -10, 0.58` | 32760 | 2048 | 0 |
| `civil-aircraft` | `25.3523, 18.3376, 38.6286, 0, 5.54996, 0, 0.58` | 32760 | 2048 | 0 |
| `procedural-ships` | `24.646, 17.1926, 36.8865, 0, 4.76123, -0.666, 0.58` | 32760 | 2048 | 0 |
