# Suspended walkway

[Star Wars levels](../README.md) · [Theed Palace Power Core](../naboo/theed-palace/power-core/README.md) · [Console](../../props/console/README.md)

A separate **Levels** card and SDK provider (`star-wars:walkway.make`). It builds decks, not a room. The hall supplies the layout, light shafts, wall/corridor interfaces and consoles. The dark folded lip, triplets of radial lamps, perimeter dashes and four-cell gold inlays use the owner's two power-hall references for proportions and cadence. The dimensions below are adjustable modelling choices, not film measurements.

![Models renders of the four editable examples: Shaft annulus, Axial bridge, Return sweep and Console pad, in reading order](presets.jpg)

## Babylon HD inspection

![Annular walkway from above](../review/walkway.jpg)

1536 × 864 · [Camera and preset](../review.json) · [Lighting, materials and measured costs](../review/README.md)

## Build or reuse

Run `npm run dev`, open `/models.html?model=star-wars%2Fwalkway`, choose a preset and edit the individual controls. For SDK use, [the public entry point](index.ts) exports `linkWalkway(pin)`, `decodeWalkwayParameters` and `walkwayContact`. Prepare once; request one LOD at a time. The sealed v1 recipe contains the complete settings and the contact digest. Restore does not silently default missing controls. A stale pin, altered construction, incompatible placement or unusable budget cannot produce a successful build.

For an assembly, pass an existing mesh list into the same geometry library. Nothing here places an entity into World. Components use metres, right-handed XYZ, +Y up. Positive bearing maps +X toward +Z. The editor takes **degrees**; the placement API takes **radians**. A span starts at its datum and advances along its bearing. A circular piece uses its centre as datum and its initial radius as bearing. The standalone card centres spans around zero.

```ts
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import {
  appendWalkway,
  attachWalkway,
  appendWalkwayOrbit,
} from "@scenurgy/star-wars-pack/levels/walkway";

const meshes: GalleryMesh[] = [];
const bridge = appendWalkway(meshes, 0, {
  id: "west",
  shape: "span",
  x: -8,
  y: 0,
  z: 0,
  yaw: 0,
  width: 1.8,
  length: 8,
  stripePattern: "grid",
});
const exit = bridge.ports[1];
if (!exit) throw Error("Expected an open bridge");
const bend = attachWalkway(exit, {
  id: "bend",
  shape: "arc",
  radius: 4.5,
  sweep: -Math.PI / 3,
  width: 1.8,
});
appendWalkway(meshes, 0, bend);
const tier = appendWalkwayOrbit(meshes, 0, {
  id: "lower",
  x: 0,
  y: -4.2,
  z: 0,
  startYaw: Math.PI / 8,
  count: 8,
  orbitRadius: 14.5,
  ringRadius: 2.2,
  ringWidth: 1.55,
  linkWidth: 1.45,
  pitch: 1.25,
  spread: 0.66,
  duty: 0.55,
});
```

- Both calls append material batches and return `parts`, `slots` and `contact`. Each chart's root is an identity frame. For example, `left.pad.tread` is centred on the pad surface; a console owner can use that pose to reference a footprint **on** the pad. The deck does not invent a load rating, console position or support certification.
- A span or arc has two [SDK attachment ports](ports.ts), `<id>.in` and `<id>.out`. Contract `star-wars:walkway.join` v1 uses local +X outward, +Y up, +Z across, an XYZW rotation, chord width, depth and lower inset. Standalone IDs are `walk.in` and `walk.out`; every representation retains both. `attachWalkway(fixed, next, 0 | 1)` rigidly seats either end and checks it. `assertWalkwayJoin` rejects raised, rolled, misaligned, undersized or mismatched sections (0.1 mm position/profile tolerance). These are flat deck cuts, not interchangeable with a corridor's full opening.
- An uncut ring has no planar end. For real connections use `appendWalkwayOrbit`: 3–24 nodes, 1–128 m orbital radius, a pair of checked `joins` per link. Each rail meets the outer stock circle at a different angle. [Layout](layout.ts) cuts a chord through those intersections, inserts boundary samples in the ring and removes the sidewall along the cut. The link shares the cut, not a second floor over the ring. The centre stays open. Too little spacing, excessive width or a cut entering the bore fails **before** changing the draw list.
- Choose unique local prefixes (up to 44 characters); keep component origins within ±512 m of the assembly frame for Float32 precision. A join check is local: the caller still owns clearance to other levels and validation of the complete layout.

## Controls

The [canonical parameter table](parameters.ts) defines the editor units, steps, bounds, defaults and sparse-input decoder. The examples in [gallery.ts](gallery.ts) only supply editable values. In particular a grille works on a bend, and a bar bank can be installed on a straight span.

| Channel                                | Range and default                                  | Effect                                                                                                                    |
| -------------------------------------- | -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `shape`, `length`                      | span / arc / **ring** / pad; 0.4–160 m (15)        | Straight length only. A pad fills the centre.                                                                             |
| `radius`, `width`                      | 0.35–32 m (2.2); 0.45–9 m (1.55)                   | Centreline radius for curved stock, outside radius for pads. Rings and arcs need ≥0.08 m inner radius. Pads ignore width. |
| `yawDegrees`, `sweepDegrees`           | ±180° (0); signed 1–355° (100)                     | Initial bearing; only arcs take a partial signed turn.                                                                    |
| `thickness`, `bevel`, `ribDepth`       | 0.08–1.2 m (0.24); 0–1 (0.62); 0–0.2 m (0.035)     | Slab depth, folded shoulder inset and underside reinforcement. Zero projection removes ribs.                              |
| `stripePattern`, `edgeDashes`          | **bars** / grid / edge / none; true                | Select a marking primitive. Dashes can be disabled independently; none suppresses all markings.                           |
| `pitch`, `duty`, `spread`              | 0.55–8 m (1.45); 0.18–0.88 (0.51); 0.15–0.76 (0.6) | Target repeat distance, lit fraction along and coverage across. The run is evenly divided into at most 96 stations.       |
| `bars`, `gap`, `stroke`                | 1–6 (3); 0.08–0.75 (0.31); 0.015–0.09 (0.04)       | Number and dark fraction of individual diffusers, or line width relative to a grille cell.                                |
| `dashWidth`, `dashDuty`                | 0.005–0.055 (0.024); 0.15–0.95 (0.72)              | Perimeter mark width fraction and fraction of the station occupied.                                                       |
| `deckColor`, `trimColor`, `baseColor`  | packed RGB; `292c33`, `454a54`, `181c26`           | Independent walking plane, fascia/ribs and underside.                                                                     |
| `lightColor`, `gridColor`, `edgeColor` | packed RGB; `e3e8f6`, `cfb773`, `e3eaf5`           | Lens, inlaid grille and dashed edge tones.                                                                                |
| `glow`, `polish`, `wear`               | 0–3 (0.65); 0–1 (0.42); 0–1 (0.12)                 | Local emission, inverse roughness and weathering. No scene light is allocated per strip.                                  |
| `lod`                                  | **near** / mid / far                               | Requested geometry level, separate from the sealed design.                                                                |

## Geometry, Vision and inspection

[Feature generation](shape.ts) assigns each tread, keel, fascia, end plate, rib, lens, grille and perimeter mark an occurrence ID before batching. Geometry ranges resolve to that part and its opaque alloy, diffuser or inlay slot. The numeric addressing of retained lenses never shifts with LOD. Tread faces, portals and contacts remain fixed. Mid drops ribs and simplifies the edge folds. Far keeps one visible bar per bank or the two end strokes of a grille and simplifies the cheek to one slope. The central hole is not covered by an invisible box. The `Float32Array` contact is an XYZ triangle list of upward-facing walking surfaces, not solid decorative sides or an installed physics body.

![Models inspection: near, mid, far above; top, underside and front profile below](inspection.jpg)

Measured on the editable examples. Buffer bytes count positions, normals and indices, not the JS heap, draw metadata or GPU residency.

| Example       | Parts | Near / mid / far triangles |   Near / mid / far bytes |
| ------------- | ----: | -------------------------: | -----------------------: |
| Shaft annulus |    65 |        1,384 / 1,028 / 532 | 74,736 / 55,512 / 28,728 |
| Axial bridge  |    39 |             284 / 196 / 44 |  15,336 / 10,584 / 2,376 |
| Return sweep  |    57 |            632 / 428 / 224 | 34,128 / 23,112 / 12,096 |
| Console pad   |    34 |            752 / 474 / 346 | 43,680 / 28,668 / 21,756 |

The eight-node orbit above measures 12,672 / 9,264 / 4,848 triangles with 10 / 10 / 8 material batches and the same 1,200 tread contacts. Standalone admission limits are 12,500 / 8,400 / 4,000 triangles per module, not per hall. No mobile throughput or Havok installation is inferred.

Reproduce the images with **Camera angle → Perspective**, then **Save PNG** for each preset at near. For the annulus repeat at mid and far, and at near from **Top**, **Bottom** and **Front**. These sheets use actual Babylon/Chromium Models captures (1440 × 950 viewport, software WebGL), not concept art. The inspection also covered left/right/back and the undersides of all four presets.

Run `npx vitest run tests/unit/star-wars-walkway.test.ts` for [held-out geometry, hit ownership, replay and joint tests](../../../../tests/unit/star-wars-walkway.test.ts), including probes 4 mm on either side of the cut and signed endpoint placement.
