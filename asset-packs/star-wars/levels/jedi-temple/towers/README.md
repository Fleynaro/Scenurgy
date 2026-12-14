# Jedi Temple · Tower modules

[Temple kit](../README.md) · [High Council Chamber](council/README.md) · [Star Map Rotunda](rotunda/README.md) · [Council Seat](seat/README.md)

The two room builders share an editable construction method, not an immutable room mesh. They take the details from the supplied **council** and **tower** folders in the [reference set](https://github.com/Fleynaro/WorldGen/tree/main/model_references/star_wars/Jedi%20Temple). Dimensions, colours and the exterior night view are estimates; “Star Map Rotunda” describes what is visible, not a claim that the second room has a particular canonical name. No reference photograph or city model is embedded. This kit does not place one room relative to the other.

## Build and connect

```ts
import {
  buildHighCouncilChamber,
  buildStarMapRotunda,
  buildCouncilSeat,
} from "@scenurgy/star-wars-pack/levels/jedi-temple/towers";

// A previously unseen mixture: two tiers of windows, a smaller projector
// and a set of four armchairs, with the entrance on an elevated deck.
const room = await buildStarMapRotunda(
  1,
  { radius: 7.5, bays: 9, clerestory: true, seats: 4, projection: 86, cutaway: false },
  { via: "balcony", at: [12, 3.25, -8], yaw: 0.52, width: 2.4, height: 2.8, profile: "square" },
);
const council = await buildHighCouncilChamber(0, { seats: 0, arms: 5 });
const chair = await buildCouncilSeat(0, { seatRake: 0.18, armRise: 0.28 });
```

The first argument selects **one** LOD. The second is a sparse settings patch; the optional third is the target [Levels room socket](../../../../levels/plan/connection.ts). Without it the opening faces +Z from the origin. The floor is Y=0 and the centre of the drum is at Z=−(radius + throat). Socket bearing is in radians from +X toward +Z. A supplied socket sets the width and height unless explicitly contradicted. Use a Levels adapter for a nonrectangular aperture. The visual arch rises above the 2.4 × 2.8 m default rectangular clearance; there is no invisible cap, tall sill or placeholder door in either triangle stream.

- `entry.socket` (also `sockets[0]`) and `entry.port` give the planning and SDK views of the same required opening. `mounts` contain the individual chair frames. The loose chair has a complementary plug. A room with chairs already contains their geometry; do not instantiate duplicates on occupied mounts.
- `complete` includes the roof and all bays. `meshes` is its gallery view. By default `cutaway` peels the near walls and roof **only for inspection**. Use `complete` for an assembled room, never the survey mesh. Only the gallery adds a camera-relative sky, and only with `starfield` on and `cutaway` off.
- `construction` carries part poses, material/optical slots, static body, attachments, LOD declarations and SHA-256 of the unindexed `contact` triangles. That simplified collider includes panes and seats but not inlays, decorative mouldings or projected lights. There is no dynamic light, seated-character animation, breakage or automatic World publication.
- `planTower` checks clearances before tessellation. Wall bays use the apothem; half-span is radius × tan(π / bays). The first bay must fit the arch, jambs and piers. Seat centres are distributed along the arc outside the requested gap. A circumscribed chair footprint must clear the piers, the aisle and the next chair's footprint. Invalid combinations throw instead of silently shrinking a seat, removing an object or stretching the connection.

## Controls

[Source of truth](controls.ts). Room defaults are listed in order **Council / Rotunda**. The loose seat uses the first 14 rows, with the Council values. One of these is a hidden compatibility field: old drafts may contain `ambient`, but neither the chair nor room surfaces emit ambient fill. Only the lamps and projected points emit. Colours are packed RGB integers. LOD is part of a gallery draft but the explicit build argument wins. Global bounds do not override the geometric checks above.

| Group      | Key           | Meaning                              | Allowed           | Council | Rotunda |
| ---------- | ------------- | ------------------------------------ | ----------------- | ------- | ------- |
| Seat       | `seatWidth`   | Chair width (m)                      | 0.72…1.65 / 0.01  | 1.06    | 1.06    |
| Seat       | `seatDepth`   | Chair depth (m)                      | 0.7…1.6 / 0.01    | 1.05    | 1.05    |
| Seat       | `seatBack`    | Chair height (m)                     | 0.65…1.8 / 0.01   | 1.32    | 1.32    |
| Seat       | `seatBase`    | Plinth rise (m)                      | 0.09…0.35 / 0.01  | 0.19    | 0.19    |
| Seat       | `seatRake`    | Back sweep / depth                   | 0…0.22 / 0.01     | 0.12    | 0.12    |
| Seat       | `armRise`     | Armrest rise (m)                     | 0…0.36 / 0.01     | 0.19    | 0.19    |
| Seat       | `armFlare`    | Arm flare fraction                   | 0…0.3 / 0.01      | 0.08    | 0.08    |
| Seat       | `seatCurve`   | Section roundness                    | 0…1 / 0.01        | 0.28    | 0.28    |
| Seat       | `upholstery`  | Upholstery                           | RGB               | #822c32 | #822c32 |
| Finish     | `stone`       | Stone                                | RGB               | #55585d | #44454b |
| Finish     | `metal`       | Brushed alloy                        | RGB               | #93989e | #373841 |
| Finish     | `polish`      | Stone polish                         | 0…1 / 0.01        | 0.55    | 0.55    |
| Legacy     | `ambient`     | Hidden and ignored                   | 0…0.7 / 0.01      | 0       | 0       |
| Inspection | `lod`         | Detail level                         | 0…2 / 1           | 0       | 0       |
| Drum       | `radius`      | Radius to wall (m)                   | 4…12 / 0.01       | 6.15    | 5.45    |
| Drum       | `height`      | Clear height (m)                     | 3.8…13 / 0.01     | 7.7     | 5.05    |
| Drum       | `bays`        | Wall bays including passage          | 5…14 / 1          | 8       | 8       |
| Drum       | `sill`        | Window sill (m)                      | 0.3…1.3 / 0.01    | 0.67    | 0.58    |
| Drum       | `crown`       | Top band / height                    | 0.05…0.35 / 0.005 | 0.075   | 0.27    |
| Drum       | `rail`        | Lower pane / glass height            | 0.18…0.68 / 0.005 | 0.4     | 0.4     |
| Drum       | `taper`       | Upper pane narrowing                 | 0…0.52 / 0.01     | 0.28    | 0.28    |
| Drum       | `pier`        | Pier half-width (m)                  | 0.18…0.75 / 0.01  | 0.49    | 0.56    |
| Drum       | `flutes`      | Flutes per pier                      | 0…18 / 1          | 0       | 12      |
| Threshold  | `doorWidth`   | Passage width (m)                    | 1.2…5 / 0.001     | 2.4     | 2.4     |
| Threshold  | `doorHeight`  | Passage height (m)                   | 2…6 / 0.001       | 2.8     | 2.8     |
| Threshold  | `throat`      | Passage depth (m)                    | 0.24…2 / 0.01     | 0.57    | 0.57    |
| Threshold  | `shield`      | Shield drop                          | 0…1 / 0.01        | 0.94    | 0       |
| Ring       | `seats`       | Number of seats                      | 0…24 / 1          | 12      | 0       |
| Ring       | `setback`     | Seat centre from wall (m)            | 1…2.4 / 0.01      | 1.39    | 1.39    |
| Ring       | `breakAngle`  | Entry gap (degrees)                  | 25…145 / 1        | 52      | 52      |
| Ring       | `lowEvery`    | Low chair interval (0 off)           | 0…9 / 1           | 4       | 4       |
| Ring       | `wideEvery`   | Wing chair interval (0 off)          | 0…9 / 1           | 3       | 3       |
| Inlay      | `rose`        | Medallion / room radius              | 0.3…0.84 / 0.01   | 0.63    | 0.76    |
| Inlay      | `sprigs`      | Border leaves                        | 8…48 / 1          | 32      | 12      |
| Inlay      | `petals`      | Rosette divisions                    | 4…24 / 1          | 12      | 8       |
| Inlay      | `flower`      | Flower / medallion radius            | 0.22…0.6 / 0.01   | 0.44    | 0.42    |
| Ceiling    | `beams`       | Ceiling ribs                         | 0…16 / 1          | 8       | 0       |
| Ceiling    | `arms`        | Central luminaire arms               | 0…8 / 1           | 4       | 0       |
| Projection | `projection`  | Projected lights                     | 0…420 / 1         | 0       | 145     |
| Projection | `spread`      | Projected field radius               | 0.2…0.9 / 0.01    | 0.66    | 0.66    |
| Projection | `seed`        | Projection and sky seed              | 0…65535 / 1       | 513     | 513     |
| Inspection | `haze`        | Blue horizon strength                | 0…1 / 0.01        | 0.96    | 0.96    |
| Inspection | `horizon`     | Horizon elevation (degrees)          | -30…30 / 0.1      | 4       | 4       |
| Finish     | `paving`      | Paving                               | RGB               | #97675c | #604c4c |
| Finish     | `field`       | Medallion field                      | RGB               | #e7d0aa | #556377 |
| Finish     | `motif`       | Foliage pattern                      | RGB               | #34373f | #374252 |
| Finish     | `centre`      | Flower ground                        | RGB               | #bc7864 | #b19159 |
| Finish     | `petalColour` | Flower petals                        | RGB               | #f3e2d8 | #344056 |
| Finish     | `fillet`      | Ring edging                          | RGB               | #b88452 | #c4a675 |
| Finish     | `cap`         | Ceiling                              | RGB               | #827b77 | #705634 |
| Finish     | `panel`       | Entry shield                         | RGB               | #854b43 | #736449 |
| Finish     | `glow`        | Sconce emission                      | 0…3 / 0.01        | 1.08    | 1.08    |
| Finish     | `opacity`     | Pane opacity                         | 0.02…0.68 / 0.01  | 0.09    | 0.09    |
| Finish     | `tint`        | Glass tint                           | RGB               | #7290aa | #7290aa |
| Finish     | `light`       | Lamps                                | RGB               | #fff0d7 | #fff0d7 |
| Finish     | `starlight`   | Projection colour                    | RGB               | #d2eaff | #d2eaff |
| Drum       | `clerestory`  | Divided upper tier                   | toggle            | true    | false   |
| Inspection | `starfield`   | Preview night sky                    | toggle            | true    | true    |
| Inspection | `cutaway`     | Inspect through roof and front walls | toggle            | true    | true    |

## Construction and LOD evidence

[Drum](drum.ts) builds each pane between curved reveals, a continuous physical plane behind the glazing, pier shafts, and the illuminated throat. [Inlay](inlay.ts) constructs the pavement from radial bands, leaves and folded petals, not decals. A seed and stable sample number control the internal projection independently of the exterior [preview atmosphere](horizon.ts). [Stock](stock.ts) counts before writing typed buffers and batches by finish and survey visibility. Each hit range retains its own slot/part. For example, `tower.bay.4.lower` is transmissive, `tower.seat.2.pad` is upholstered, and `tower.field.point.17` is non-occluding. The coordinates of the latter do not drift when switching LOD.

LOD0, LOD1 and LOD2 from the same three cameras, left to right. Near/middle/far use 14/8/4 window courses, 32/18/10 half-column segments, and 112/64/32 medallion sectors. At distance, small trim, filaments and chair arm pads drop out; principal chair, glass, floor and passage identities survive. PBR inputs include roughness, metallic response, textile detail, pane opacity and emission. The horizon is an editable preview, not physical terrain outside the window.

![Council, rotunda and chair at three detail levels](detail.jpg)

Measured intact defaults, excluding optional display sky, collision floats and JS metadata from **geometry bytes**. Construction records include semantic metadata and mounts. Per-build guards: 98,000 triangles, 6,800,000 geometry bytes, 8,192 records and 40 draws. These are asset limits, not device frame-time promises.

| Builder | Triangles 0 / 1 / 2     | Geometry bytes 0 / 1 / 2      | Draws        | Parts           | Records             | Contact tris |
| ------- | ----------------------- | ----------------------------- | ------------ | --------------- | ------------------- | ------------ |
| Council | 22,504 / 11,584 / 5,908 | 1,358,064 / 697,152 / 358,008 | 27 / 25 / 25 | 753 / 578 / 431 | 1,501 / 1,151 / 857 | 690          |
| Rotunda | 8,632 / 4,860 / 2,672   | 539,472 / 301,800 / 177,120   | 26 / 25 / 23 | 573 / 513 / 328 | 1,285 / 1,020 / 650 | 186          |
| Seat    | 1,120 / 576 / 320       | 71,040 / 36,288 / 19,968      | 6 / 4 / 4    | 12 / 10 / 8     | 28 / 24 / 20        | 48           |

From the repo root: `npx vitest run tests/unit/jedi-temple-towers.test.ts`. The [focused tests](https://github.com/Fleynaro/Scenurgy/blob/f3a6da568a728ff39ef9c130d2c5a420919aa7a4/tests/unit/jedi-temple-towers.test.ts) exercise all nine presets at all three LODs, actual SDK geometry validation, translated/rotated openings, picked glass and seats, stable collision, rejections and an off-preset 13-bay room with 24 chairs and 420 points. The images here were captured in Chromium WebGL (SwiftShader), with the Babylon gallery renderer, not a mobile GPU. Reproduce by building the indicated [card](gallery.ts), loading it in [createViewer](../../../../../apps/client/gallery/rendering/index.ts) at 1440 × 810 with studio intensity 1, grid and rotation off. Use the camera coordinates in each builder README, vertical FOV in radians, near clip 0.025 m. The survey view uses the first preset as-is; interior views change only `cutaway` to false.
