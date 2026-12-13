# Settlement · HD inspection

[Pack](../../README.md) · [Capture plan](plan.json)

Status: **24 of 24 Gallery cards captured and visually inspected**, one recipe per card. These are native Babylon.js WebGL stills in Chromium 134 on Linux / SwiftShader, not reference art or CPU thumbnails. Inspection checks framing, readable material separation and visible defects on these views; it does not certify every preset, camera or device.

Site stock is inspected individually. **site-tree**, **site-rock**, **site-boat** and the fallback shells are deliberately low-poly references. The isolated **site-surface** shows its own cut edge and bounded terrain instead of an extra infinite ground below it. These views are not districts, a change to World placement or a claim of finished photoreal geometry.

## Repeat

Run at the repository root with a fresh output directory. The [plan](plan.json) uses each card’s first preset (index 0) with only the listed explicit overrides. Fitted cameras follow measured bounds. A builder may instead supply a view into a specific opening.

```sh
SCENURGY_REVIEW_WIDTH=1280 node tools/provider-fixtures/asset-review.mjs /tmp/review-settlement asset-packs/settlement/previews/hd/plan.json
```

## Captured frames

1280 × 720, HD viewer, studio rig at intensity 1, context enabled, grid off. Seed and LOD/detail are the exposed controls; “preset” means the provider selects its own values. The **Calls** column includes the context contribution (**Stage**). **Buffers** are measured model bytes, including vertex colours, chart UVs and any source map storage. **Maps** is a separate RGBA8 GPU estimate including mip levels; do not add this to Buffers as a transfer count.

| Image | Example | Seed | Detail | Profile | Triangles | Calls | Stage | Buffers (B) | Maps (B) |
| --- | --- | ---: | --- | --- | ---: | ---: | ---: | ---: | ---: |
| [`site-house`](site-house.jpg) | Timber gable | 13 | near | landscape | 1952 | 25 | 2 | 167072 | 0 |
| [`site-hall`](site-hall.jpg) | Village hall | 13 | near | landscape | 3780 | 25 | 2 | 324280 | 0 |
| [`site-tower`](site-tower.jpg) | Spired lookout | 13 | near | landscape | 3430 | 15 | 2 | 295060 | 0 |
| [`site-tent`](site-tent.jpg) | Ochre camp tent | preset | preset | landscape | 223 | 11 | 2 | 19138 | 0 |
| [`site-stall`](site-stall.jpg) | Harvest stall | 13 | near | landscape | 460 | 11 | 2 | 45000 | 0 |
| [`site-pad`](site-pad.jpg) | Apron markers | preset | preset | landscape | 216 | 6 | 2 | 16656 | 0 |
| [`site-tree`](site-tree.jpg) | Broadleaf crown | 13 | near | landscape | 332 | 5 | 2 | 36392 | 0 |
| [`site-lamp`](site-lamp.jpg) | Caged lantern | preset | near | landscape | 180 | 8 | 2 | 14360 | 0 |
| [`site-bench`](site-bench.jpg) | Park bench | preset | near | deck/matte | 236 | 6 | 1 | 18696 | 0 |
| [`site-well`](site-well.jpg) | Open well | preset | near | landscape | 572 | 9 | 2 | 48552 | 0 |
| [`site-rock`](site-rock.jpg) | Broad outcrop | 13 | near | landscape | 52 | 3 | 2 | 5912 | 0 |
| [`site-boat`](site-boat.jpg) | Sailing skiff | preset | near | landscape | 389 | 9 | 2 | 32534 | 0 |
| [`site-table`](site-table.jpg) | Planked worktop | preset | near | deck/matte | 212 | 4 | 1 | 16632 | 0 |
| [`site-seat`](site-seat.jpg) | Carpenter’s chair | preset | near | deck/matte | 236 | 6 | 1 | 18696 | 0 |
| [`site-bed`](site-bed.jpg) | Timber bedstead | preset | near | deck/matte | 408 | 8 | 1 | 31248 | 0 |
| [`site-shelf`](site-shelf.jpg) | Joiner’s shelf | preset | near | deck/matte | 668 | 6 | 1 | 50088 | 0 |
| [`site-room`](site-room.jpg) | Timber room | 13 | near | landscape | 688 | 11 | 2 | 58848 | 0 |
| [`site-cave`](site-cave.jpg) | Wide grotto | 13 | near | landscape | 120 | 8 | 2 | 10480 | 0 |
| [`gable-cottage`](gable-cottage.jpg) | Finished cottage | preset | preset | landscape | 316 | 29 | 2 | 17160 | 0 |
| [`crossing-deck`](crossing-deck.jpg) | Complete crossing | preset | preset | landscape | 408 | 36 | 2 | 22032 | 0 |
| [`hall-shell`](hall-shell.jpg) | Complete hall | preset | preset | landscape | 1840 | 156 | 2 | 99456 | 0 |
| [`hall-stair`](hall-stair.jpg) | Complete flight | preset | preset | landscape | 192 | 38 | 2 | 9648 | 0 |
| [`level-pavement`](level-pavement.jpg) | Footpath | preset | preset | landscape | 12 | 3 | 2 | 648 | 0 |
| [`site-surface`](site-surface.jpg) | Wayside well | 13 | near | landscape/none | 5155 | 44 | 0 | 496250 | 0 |

## Camera and stage

Eye XYZ, target XYZ and vertical FOV in radians at capture. The viewer used a maximum anisotropic filter of 8×. Probe bytes describe the shared reflection resource; shadow size is a side length, not a count of shadow passes. These are settled frames. Device FPS, initial compilation, driver allocations, render targets and real mobile performance are not measured here.

| Card | Eye, target, FOV | Probe (B) | Shadow (px) | Practical lights |
| --- | --- | ---: | ---: | ---: |
| `site-house` | `15.8593, 9.11133, 14.3628, 0, 3.22116, 0.17, 0.58` | 32760 | 2048 | 0 |
| `site-hall` | `25.4623, 15.5366, 22.9566, 0, 6.07994, 0.17, 0.58` | 32760 | 2048 | 0 |
| `site-tower` | `34.4483, 23.4082, 30.9866, 0, 10.6141, 0.1582, 0.58` | 32760 | 2048 | 0 |
| `site-tent` | `7.2105, 3.81798, 6.4528, 0, 1.14, 0, 0.58` | 32760 | 2048 | 0 |
| `site-stall` | `6.43621, 3.73691, 5.75988, 0, 1.3465, 0, 0.58` | 32760 | 2048 | 0 |
| `site-pad` | `10.5789, 10.6975, 9.46725, 0, 0.132, 0, 0.58` | 32760 | 2048 | 0 |
| `site-tree` | `13.9038, 9.3994, 12.2813, 0.0659238, 4.26, -0.102455, 0.58` | 32760 | 2048 | 0 |
| `site-lamp` | `5.2811, 3.585, 4.72615, 0, 1.6236, 0, 0.58` | 32760 | 2048 | 0 |
| `site-bench` | `1.60568, 1.22222, 2.43205, 0, 0.412313, -0.0144875, 0.58` | 32760 | 2048 | 0 |
| `site-well` | `4.28713, 2.60724, 3.83662, 0, 1.015, 0, 0.58` | 32760 | 2048 | 0 |
| `site-rock` | `2.57581, 1.45447, 2.30717, 0.0214405, 0.505769, 0.0212187, 0.58` | 32760 | 2048 | 0 |
| `site-boat` | `6.26646, 3.55552, 5.60796, 0, 1.22815, 0, 0.58` | 32760 | 2048 | 0 |
| `site-table` | `1.62903, 1.20909, 2.48211, 0, 0.387416, 0, 0.58` | 32760 | 2048 | 0 |
| `site-seat` | `1.36181, 1.12716, 2.06269, 0, 0.440268, -0.0122739, 0.58` | 32760 | 2048 | 0 |
| `site-bed` | `2.18813, 1.57696, 3.33401, 0, 0.473272, 0, 0.58` | 32760 | 2048 | 0 |
| `site-shelf` | `2.74477, 2.32761, 4.18503, 0, 0.94315, 0.00289249, 0.58` | 32760 | 2048 | 0 |
| `site-room` | `10.0985, 5.20521, 9.03436, -0.0279534, 1.44425, -0.0279533, 0.58` | 32760 | 2048 | 0 |
| `site-cave` | `9.82692, 5.24542, 8.75449, -0.0697684, 1.56979, -0.102229, 0.58` | 32760 | 2048 | 0 |
| `gable-cottage` | `18.2222, 8.21603, 13.6226, 3, 2.5625, 0, 0.58` | 32760 | 2048 | 0 |
| `crossing-deck` | `39.9148, 24.826, 23.1916, 14, -0.0625, 0, 0.58` | 32760 | 2048 | 0 |
| `hall-shell` | `37.3859, 15.2264, 26.2979, 8, 4.3125, 0, 0.58` | 32760 | 2048 | 0 |
| `hall-stair` | `14.4277, 4.64166, 4.07008, 5.96875, 1.5, -3.5, 0.58` | 32760 | 2048 | 0 |
| `level-pavement` | `11.2595, 7.38706, 7.24663, 4, 0.0625, 0.75, 0.58` | 32760 | 2048 | 0 |
| `site-surface` | `54.2152, 53.1446, 48.5181, 0, 2.29475, 0, 0.58` | 32760 | 2048 | 0 |
