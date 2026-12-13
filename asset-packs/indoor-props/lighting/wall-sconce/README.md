# Wall sconce

Decorative wall fixture with backplate, articulated radial branches, etched diffusers and metal bezels.

![Wall sconce, direct near-level geometry](preview.jpg)

The CPU studio render above uses **Twin wall lamps**, not a concept illustration. Open `/models.html?model=indoor-props/wall-sconce` in the local gallery after `npm run dev`. [Recipe](index.ts) · [Category](../README.md) · [Construction and testing](../../technical/README.md).

## Editable examples

- **Twin wall lamps**: Two pale amber diffusers on polished arms.
- **Bedside globe**: Single short diffuser with no decorative bands.
- **Mirror light**: Five compact frosted heads with cool glass.

## Parameters

Right-handed millimetres before uniform scaling; +Y up, +Z front. Choose a preset, then override any cells independently. Colour values are packed sRGB8.

| Key           | Range        | Step |   Default | Meaning                                                                              |
| ------------- | ------------ | ---: | --------: | ------------------------------------------------------------------------------------ |
| `plateWidth`  | 63 … 319 mm  |    1 |       129 | Backplate width.                                                                     |
| `plateHeight` | 124 … 517 mm |    1 |       256 | Backplate height.                                                                    |
| `branches`    | 1 … 5        |    1 |         2 | Number of illuminated arms.                                                          |
| `spacing`     | 64 … 277 mm  |    1 |       168 | Horizontal gap between arm centres.                                                  |
| `reach`       | 76 … 339 mm  |    1 |       167 | Projection from the wall.                                                            |
| `shade`       | 23 … 97 mm   |    1 |        49 | Diffuser radius before fitting between neighbours.                                   |
| `rise`        | 69 … 301 mm  |    1 |       163 | Diffuser height.                                                                     |
| `bands`       | 0 … 5        |    1 |         2 | Decorative lamp rings.                                                               |
| `lightColor`  | 0 … 16777215 |    1 | `#ffd58d` | Emissive glass colour, packed sRGB8.                                                 |
| `brightness`  | 0 … 2        | 0.01 |      0.58 | Self-emission, not a scene light or luminous flux. Zero gives an unlit material.     |
| `size`        | 0.5 … 2 ×    | 0.01 |         1 | Uniform scale around the support plane. Local dimensions are in nominal millimetres. |
| `paint`       | 0 … 16777215 |    1 | `#4f4140` | Main coating, packed sRGB8.                                                          |
| `trim`        | 0 … 16777215 |    1 | `#d8a561` | Independent insert or control colour, packed sRGB8.                                  |
| `metallic`    | 0 … 1        | 0.01 |      0.78 | Metal exposure of the main coating; zero is a dielectric.                            |
| `polish`      | 0 … 1        | 0.01 |      0.65 | Polish main coating and trim from satin to glossy.                                   |
| `wear`        | 0 … 1        | 0.01 |      0.06 | Surface abrasion on the coatings, without altering the silhouette.                   |
| `lod`         | 0 … 2        |    1 |         0 | 0 inspection, 1 room scale, 2 distant silhouette.                                    |

## Construction evidence

Default envelope (X × Y × Z): 266.3 × 291.5 × 224.7 mm. Pick families: `plate`, `arms`. The same static occupancy box is retained at every level; only actual emitted surfaces are pickable.

| LOD | Triangles | Buffer bytes | Draws | Visible slots |
| --- | --------: | -----------: | ----: | ------------: |
| 0   |      3800 |        80400 |     4 |            14 |
| 1   |      1368 |        30096 |     4 |            14 |
| 2   |       192 |         6912 |     3 |             8 |

### Optional native rear-contact evidence

The [wall-mount preparation](mount.ts) retains the original Gallery
triangles and independent finish/shape controls. It adds a required,
provider-owned rear datum in the actual `plate.back` part. That datum
normalises contact to local Z=0 without pretending the article origin is
flush with the wall. A separate same-part backing box sits **inside** the
machined plate, distinct from the old whole-article occupancy envelope.
The complete native backing rectangle is measured on both sides and in
both native tiers; changed glazing, a shifted plate, or a missing
coarse rear cap cannot be excused by a matching proxy ID.

The [retained Site wall read](../../../settlement/specialists/site/vertical-wall.ts)
checks an independently verified current native wall, the entire projected
body, and its unobstructed forward/use volumes. First support is a single
cardinal opaque, mechanically solid panel. It requires oppositely facing
continuous wall skin at the same thickness in both tiers, not guessed
coverage at a door or window. On the body volume only, the exact contact
plane leaves a one-micrometre normal skin; no lateral or vertical room is
created. The reader adds no World owner, relationship, support lease,
active menu, scene light, heat/electrical simulation or rated load.

Run [the native wall test](../../../../tests/integration/generation/site-native-wall-mount.test.ts)
with `npx vitest run tests/integration/generation/site-native-wall-mount.test.ts --minWorkers=1 --maxWorkers=1 --no-file-parallelism`.
Two native branch/size combinations and their actual wall survive a cold
authenticated read. Real glazing, door cutout, corner obstruction,
whole-object-only backing, shifted datum and near-only plate are refused.

### Optional reference-seat edition

The retained two-tier seat is intentionally not a reference pose proof:
at LOD0 the plate is chamfered and that earlier backing crosses its bevel.
The separate `wall-fixtures` 1.1 stock measures the _common_ native rear cap
including LOD0; it does not rewrite the old construction or change Gallery
triangles. A pinned materializer recreates and compares the complete
recipe before offering any buffers. The composed placement test checks
the complete analytic solids against the surveyed reference envelope
and the exact canonical asset-root pose against the actual receiver:
the port frame and the model origin differ by millimetres.

The read binds the original source recipe and current World receipt
frontier, with a distinctly named but still unowned candidate.
An isolated CPU facet probe verifies stable opaque rear-plate attribution
on both opposing held-out poses after cold recovery. It does not prove
whole-scene visibility, runtime mounting, light or any World publication.

## Native Models review

![Wall sconce · Twin wall lamps · native Babylon HD](context.jpg)

**Wall sconce · Twin wall lamps** · 3,800 triangles · 1 live practical.

[HD settings and reproduction](../../README.md#native-models-review)
