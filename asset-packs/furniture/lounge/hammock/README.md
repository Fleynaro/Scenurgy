# Indoor hammock stand

[Lounge](../README.md) · [Builder](index.ts) · [Construction and verification contract](../../catalog/README.md)

An arched textile sling hangs between spreading bars and braided fan lines on a low timber stand.

![Gallery: Sunroom](view.jpg)

![Gallery: Canvas](alternate.jpg)

## Construction and use

This provider owns **`furniture:make.hammock`** and yields `furniture:kind.hammock`. The builder expands dimensioned members in a right-handed metre frame (+Y up, +Z front). The nominal width, height and depth describe the main body; use the measured construction bounds for clearance. Place the base on Y = 0; no wall constraint is implied.

Default visible component families: `keel`, `strut`, `foot`, `spreader`, `cord`, `weave`, `hook`. Each repeated occurrence owns a separate surface slot. The nominal recipe has 106 part nodes, 98 static contact proxies, 2 support ports and 1 optional reference datums. These are not a simulation of articulated use or damage. See the [workshop](../../catalog/workshop.ts) for assembly, material assignment and contact policy.

### Editable examples

- **Sunroom**: Seven textile strips over a low oak stand.
- **Canvas**: Short high-tension sling on a pale frame.
- **Bohemian**: Deep suspended bed, high-contrast weave.

The images above are actual Gallery renders of the first two examples at near detail. The worker receives numeric assignments, never a preset label. Mix individual dimensions and finish controls; there is no seed-dependent branch.

### Controls

Values below are for **Sunroom**, not a forced palette. Distances are metres where indicated; unlabelled ratios and strengths are dimensionless. RGB values are packed sRGB8.

| Key        | Meaning                | Gallery default | Domain             | Step  |
| ---------- | ---------------------- | --------------- | ------------------ | ----- |
| `lod`      | Geometry detail        | `near`          | near / mid / far   | n/a   |
| `width`    | Width (m)              | `2.84`          | 1.98 to 3.98       | 0.01  |
| `height`   | Height (m)             | `1.19`          | 0.83 to 1.67       | 0.01  |
| `depth`    | Depth (m)              | `0.93`          | 0.65 to 1.31       | 0.01  |
| `rounding` | Edge easing            | `0.48`          | 0 to 1             | 0.01  |
| `wood`     | Frame stain            | `#976640`       | #000000 to #ffffff | 1     |
| `inset`    | Secondary stock        | `#ae804c`       | #000000 to #ffffff | 1     |
| `polish`   | Varnish gloss          | `0.14`          | 0 to 1             | 0.01  |
| `wear`     | Surface wear           | `0.58`          | 0 to 1             | 0.01  |
| `texture`  | Grain / weave contrast | `0.5`           | 0 to 1             | 0.01  |
| `fabric`   | Upholstery             | `#446b73`       | #000000 to #ffffff | 1     |
| `trim`     | Contrasting textile    | `#d3b77a`       | #000000 to #ffffff | 1     |
| `metal`    | Fittings               | `#ad8549`       | #000000 to #ffffff | 1     |
| `sag`      | Sling sag / height     | `0.34`          | 0.15 to 0.51       | 0.01  |
| `reach`    | Sling fraction of span | `0.68`          | 0.48 to 0.81       | 0.01  |
| `stripes`  | Woven stripes          | `7`             | 3 to 10            | 1     |
| `stations` | Longitudinal divisions | `11`            | 6 to 14            | 1     |
| `cords`    | Fan cords per end      | `6`             | 3 to 10            | 1     |
| `lift`     | Suspension / height    | `0.86`          | 0.8 to 0.95        | 0.01  |
| `gauge`    | Stand width / height   | `0.062`         | 0.04 to 0.085      | 0.001 |

### Measured geometry

Actual default SDK buffers. Sweep peak includes all named examples, both endpoints, opposite alternating extremes and four non-preset combinations. Lower detail reuses the same ports and collider inventory. Small fittings may lose their optical hits when omitted.

| Level | Triangles | Vertices | Buffer bytes | Surface ranges | Draws | Sweep peak triangles |
| ----- | --------- | -------- | ------------ | -------------- | ----- | -------------------- |
| Near  | 2652      | 3298     | 95064        | 98             | 5     | 3792                 |
| Mid   | 1756      | 2642     | 73944        | 98             | 5     | 2768                 |
| Far   | 1240      | 2256     | 61584        | 98             | 5     | 2124                 |

Run `npx vitest run tests/integration/assets/furniture-gallery.test.ts -t "hammock"` from the repository root. For the frame, start `npm run dev` and open `/models.html?model=furniture%2Fhammock`. Select the example, Studio at 1.10, grid off, Perspective, and wait for a complete paint. The [pack notes](../../catalog/README.md) document the camera, supported guarantees and exclusions.

## Native Models review

![Indoor hammock stand · Sunroom · native Babylon HD](context.jpg)

**Indoor hammock stand · Sunroom** · 2,652 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
