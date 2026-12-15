# OG-9 · Homing Spider Droid

![Graphite, unposed, native Babylon inspection](near.jpg)

[Ground vehicles](../README.md) · [Public API](index.ts) · [All controls](parameters.ts) · [Licence](LICENSE.mesh.md) · [Mesh survey and captures](../../../../../tools/og-9-remake/README.md) · [Tests](../../../../../tests/unit/og-9.test.ts)

Open **Models → Star Wars → OG-9 · Homing Spider Droid**
(`/models.html?model=star-wars%2Fog-9`). Choose **Walk · four beats** to
scrub the steps or **Park · settle** to keep all four pads planted. Deselect
the clip to see the original neutral stance. Walking in place is intentional.

The [Databank](https://www.starwars.com/databank/homing-spider-droid)
identifies the droid. We adapted the geometry and skin of
[Homing Spider Droid](https://sketchfab.com/3d-models/homing-spider-droid-5b714fe3a31f42e197ec0ed0e4d27c56)
by [Mind Mulch for The Masses](https://sketchfab.com/mindmulchforthemasses),
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
The source has **55 joints and no animation**. Both clips and all surface
finishes are new. No supplied textures or UVs are required.

```ts
import { buildOg9, describeOg9, og9Walk } from "@scenurgy/star-wars-pack/vehicles/og-9";

const options = { width: 1.05, period: 3.75, stride: 0.33, lift: 0.078 };
const model = await buildOg9(0, options, "hd");
const walk = await og9Walk(options); // same joint palette and dimensions
const { construction, joints, sourceNodes } = await describeOg9(options);
```

## Gait

A half-turn around Y maps the source into right-handed metres (+Y up, +Z
forward). All 55 original palette slots keep their parent links. Two root
nodes support four twelve-joint assemblies and a five-joint central body.
Joint names and source node numbers are available even without decoding
the vertex payload. Forty-one bones contribute nonzero skin weights.

[The solver](rig.ts) measures each scaled two-link chain. It swivels the
socket, solves the triangle with a pole taken from the original bend, drives
the paired linkage and counter-rotates the foot. The carrier shifts toward
the other three pads. Subtracting that displacement from the ankle target
keeps support independent of the body motion. The legs lift a quarter
cycle apart. During support their fore-aft motion exactly opposes the
intended ground speed, `height * stride / period` metres/second. Swing
uses a quintic displacement and a sine-squared lift. The shared clock
samples swing more densely and includes every handover. The animation
is in place, not root motion or terrain-following physics.

## Parameters

All four examples (Graphite, Ochre flats, Depot, High clearance) are editable
combinations. The [field definitions](parameters.ts) list defaults and steps.
The nominal 7.32 m standing height is a scale setting, not a measured value
in the submitted file.

| Fields | Effect |
| --- | --- |
| `height`, `width`, `length` | 4.8–10 m tall; track width and fore-aft span independently 0.9–1.13× |
| `period`, `stride`, `lift` | 2.4–7 s per loop; travel 0.1–0.34 and pad clearance 0.02–0.081 of standing height |
| `swing`, `sway`, `bob` | 16–25% of a loop in transfer per foot, weight shift up to 2.1% and heave amplitude up to 1.2% of height |
| `enamel`, `steel`, `hinge`, `recess`, `band`, `lens` | 24-bit RGB for shell, shafts, swivels, seals, painted bands, indicator |
| `seed`, `glow` | 0–65535 repeatable surface variation; indicator emission 0–3 |
| `contrast`, `gloss`, `wear`, `dust`, `rain` | Independent 0–1 panel variation, coating, chipped paint, pad soil, staining |
| `lod` | Near, Mid, Far in Models; 0, 1, 2 in the public builder |

[Paint](paint.ts) uses an azimuth chart on the shell and a diagonal axial
chart on the leg tubes. Panels, fasteners, trim, streaks and wear stay in
bind UV space as the leg moves. Other parts use material and per-island
pigments. Light is not painted into any surface. Eco, Standard, HD, Ultra
allocate 128, 256, 512, 1024 pixels per edge of each chart independently of
geometry. Geometry Eco limits Near to Mid.

## Representation

[Construction](construction.ts) assigns each island a stable surface slot
and part under its owning joint. [Geometry](geometry.ts) batches islands
per finish, preserving their hit ranges. Mid and Far omit entire small
islands, never arbitrary faces. The shaft, damper, sole, paired links,
indicator and extremal geometry survive at all distances. The construction
has four ground ports and 23 neutral kinematic boxes, not animated contact
physics, destructible skin, or a drive controller.

## Measured output

Models at default dimensions and Eco material quality; **six** model draws
and the same 10.363 × 7.320 × 6.817 m bind envelope (X, Y, Z) in each case.
Bytes are the Models measurement including motion and procedural charts,
not renderer memory or a mobile frame-rate prediction.

| Representation | Vertices | Triangles | Visible ranges | Bytes |
| --- | ---: | ---: | ---: | ---: |
| Near | 12,705 | 11,754 | 273 | 1,371,708 |
| Mid | 11,600 | 10,994 | 215 | 1,287,588 |
| Far | 7,967 | 7,836 | 115 | 1,007,064 |

In local Babylon NullEngine tests the skinned pads were sampled at 138
times per loop plus lift and contact transitions, two Park samples and a
bind reset. Cases covered all three default tiers and two combinations of
shape and motion extremes. The maximum measured planted-pad X or Z error
relative to expected belt motion was 0.020 mm rounded up. The worst
vertical gap or penetration of the required supports was below 0.007 mm.
These are sampled residuals on a flat plane, not a guarantee for all poses.

## Native Models captures

Babylon / Chromium, HD coatings, 1440 × 810 on the deck. The Graphite
frames use one camera and the same 4.1 s walk, half a cycle apart.
The mover changes sides while the other three pads remain at floor level.

| Graphite · 89% | Graphite · 39% |
| --- | --- |
| ![Left front transfer](walk-890.jpg) | ![Right front transfer](walk-390.jpg) |

![Ochre flats, longer step and wider track, rear view at 63.5%](walk-635.jpg)
