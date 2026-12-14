# Upholstered footstool

[Seating](../README.md) · [Builder](index.ts) · [Construction and verification contract](../../catalog/README.md)

A deep piped ottoman seat carries a quilted grid of cloth buttons on four squat bun feet.

![Gallery: Ottoman](view.jpg)

![Gallery: Royal](alternate.jpg)

## Post-build interaction

Lift the hinged cushion through 80° to expose the shallow well. The fabric, welt and buttons travel together. This is not an actor seating command.

The [standalone edition](../../world/README.md) and Models retain the required moving parts. The construction figures and stills on this page document the earlier static stock, not the interactive geometry or its cost.

## Construction and use

This provider owns **`furniture:make.footstool`** and yields `furniture:kind.footstool`. The builder expands dimensioned members in a right-handed metre frame (+Y up, +Z front). The nominal width, height and depth describe the main body; use the measured construction bounds for clearance. Place the base on Y = 0; no wall constraint is implied.

Default visible component families: `leg`, `rail`, `seat`, `welt`, `button`. Each repeated occurrence owns a separate surface slot. The static v1 recipe has 25 part nodes, 6 static contact proxies, 4 support ports and 1 optional reference datums. These are not a simulation of articulated use or damage. See the [workshop](../../catalog/workshop.ts) for assembly, material assignment and contact policy.

### Editable examples

- **Ottoman**: Three rows of pale cloth buttons.
- **Royal**: Deep wine cushion, walnut and dense buttoning.
- **Plain**: Low natural ash feet, square undivided pad.

The images above are actual Gallery renders of the first two examples at near detail. The worker receives numeric assignments, never a preset label. Mix individual dimensions and finish controls; there is no seed-dependent branch.

### Controls

Values below are for **Ottoman**, not a forced palette. Distances are metres where indicated; unlabelled ratios and strengths are dimensionless. RGB values are packed sRGB8.

| Key         | Meaning                | Gallery default | Domain             | Step |
| ----------- | ---------------------- | --------------- | ------------------ | ---- |
| `lod`       | Geometry detail        | `near`          | near / mid / far   | n/a  |
| `width`     | Width (m)              | `0.59`          | 0.41 to 0.83       | 0.01 |
| `height`    | Height (m)             | `0.38`          | 0.26 to 0.54       | 0.01 |
| `depth`     | Depth (m)              | `0.45`          | 0.31 to 0.63       | 0.01 |
| `rounding`  | Edge easing            | `0.48`          | 0 to 1             | 0.01 |
| `wood`      | Frame stain            | `#884a2d`       | #000000 to #ffffff | 1    |
| `inset`     | Secondary stock        | `#bc7950`       | #000000 to #ffffff | 1    |
| `polish`    | Varnish gloss          | `0.43`          | 0 to 1             | 0.01 |
| `wear`      | Surface wear           | `0.1`           | 0 to 1             | 0.01 |
| `texture`   | Grain / weave contrast | `0.5`           | 0 to 1             | 0.01 |
| `turn`      | Lathe bead relief      | `0.48`          | 0 to 1             | 0.01 |
| `taper`     | Foot taper             | `0.38`          | 0 to 1             | 0.01 |
| `gauge`     | Support gauge          | `1`             | 0.65 to 1.35       | 0.01 |
| `fabric`    | Upholstery             | `#396165`       | #000000 to #ffffff | 1    |
| `trim`      | Contrasting textile    | `#e4cdaa`       | #000000 to #ffffff | 1    |
| `feet`      | Foot height / height   | `0.35`          | 0.16 to 0.48       | 0.01 |
| `loft`      | Upholstery roll-off    | `0.47`          | 0.11 to 0.68       | 0.01 |
| `columns`   | Button columns         | `4`             | 0 to 8             | 1    |
| `rows`      | Button rows            | `3`             | 1 to 6             | 1    |
| `trimDepth` | Welt fraction          | `0.06`          | 0.03 to 0.13       | 0.01 |

### Measured geometry

Actual default SDK buffers. Sweep peak includes all named examples, both endpoints, opposite alternating extremes and four non-preset combinations. Lower detail reuses the same ports and collider inventory. Small fittings may lose their optical hits when omitted.

| Level | Triangles | Vertices | Buffer bytes | Surface ranges | Draws | Sweep peak triangles |
| ----- | --------- | -------- | ------------ | -------------- | ----- | -------------------- |
| Near  | 3072      | 2534     | 79248        | 19             | 4     | 7680                 |
| Mid   | 448       | 350      | 11088        | 7              | 4     | 448                  |
| Far   | 88        | 120      | 3408         | 6              | 3     | 88                   |

Run `npx vitest run tests/integration/assets/furniture-gallery.test.ts -t "footstool"` from the repository root. For the frame, start `npm run dev` and open `/models.html?model=furniture%2Ffootstool`. Select the example, Studio at 1.10, grid off, Perspective, and wait for a complete paint. The [pack notes](../../catalog/README.md) document the camera, supported guarantees and exclusions.

## Native Models review

![Upholstered footstool · Ottoman · native Babylon HD](context.jpg)

**Upholstered footstool · Ottoman** · 3,072 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
