# Coffee table

[Tables](../README.md) · [Builder](index.ts) · [Construction and verification contract](../../catalog/README.md)

A low twin-sled base carries a floating inset glass panel and an optional slatted magazine tier.

![Gallery: Gallery](view.jpg)

![Gallery: Loft](alternate.jpg)

## Construction and use

This provider owns **`furniture:make.coffee-table`** and yields `furniture:kind.coffee-table`. The builder expands dimensioned members in a right-handed metre frame (+Y up, +Z front). The nominal width, height and depth describe the main body; use the measured construction bounds for clearance. Place the base on Y = 0; no wall constraint is implied.

Default visible component families: `rail`, `sled`, `post`, `brace`, `bearer`, `pane`, `plank`. Each repeated occurrence owns a separate surface slot. The nominal recipe has 28 part nodes, 20 static contact proxies, 2 support ports and 1 optional reference datums. These are not a simulation of articulated use or damage. See the [workshop](../../catalog/workshop.ts) for assembly, material assignment and contact policy.

### Editable examples

- **Gallery**: Cool glazing on bronzed sleds.
- **Loft**: Clear wide pane without a shelf.
- **Atrium**: Warm glass, strong oak surround and high rack.

The images above are actual Gallery renders of the first two examples at near detail. The worker receives numeric assignments, never a preset label. Mix individual dimensions and finish controls; there is no seed-dependent branch.

### Controls

Values below are for **Gallery**, not a forced palette. Distances are metres where indicated; unlabelled ratios and strengths are dimensionless. RGB values are packed sRGB8.

| Key         | Meaning                | Gallery default | Domain             | Step  |
| ----------- | ---------------------- | --------------- | ------------------ | ----- |
| `lod`       | Geometry detail        | `near`          | near / mid / far   | n/a   |
| `width`     | Width (m)              | `1.24`          | 0.86 to 1.74       | 0.01  |
| `height`    | Height (m)             | `0.43`          | 0.3 to 0.61        | 0.01  |
| `depth`     | Depth (m)              | `0.69`          | 0.48 to 0.97       | 0.01  |
| `rounding`  | Edge easing            | `0.48`          | 0 to 1             | 0.01  |
| `wood`      | Frame stain            | `#28262b`       | #000000 to #ffffff | 1     |
| `inset`     | Secondary stock        | `#99624c`       | #000000 to #ffffff | 1     |
| `polish`    | Varnish gloss          | `0.64`          | 0 to 1             | 0.01  |
| `wear`      | Surface wear           | `0.07`          | 0 to 1             | 0.01  |
| `texture`   | Grain / weave contrast | `0.5`           | 0 to 1             | 0.01  |
| `metal`     | Fittings               | `#ad8549`       | #000000 to #ffffff | 1     |
| `glass`     | Transmitted glass tint | `#a4c7d8`       | #000000 to #ffffff | 1     |
| `edge`      | Frame width / depth    | `0.105`         | 0.06 to 0.17       | 0.005 |
| `shelf`     | Shelf planks           | `5`             | 0 to 9             | 1     |
| `shelfLift` | Shelf height / height  | `0.26`          | 0.16 to 0.52       | 0.01  |
| `insetLeg`  | Sled setback / width   | `0.1`           | 0.06 to 0.22       | 0.01  |
| `stock`     | Sled gauge / height    | `0.096`         | 0.06 to 0.135      | 0.001 |
| `pane`      | Pane thickness (m)     | `0.012`         | 0.006 to 0.026     | 0.002 |

### Measured geometry

Actual default SDK buffers. Sweep peak includes all named examples, both endpoints, opposite alternating extremes and four non-preset combinations. Lower detail reuses the same ports and collider inventory. Small fittings may lose their optical hits when omitted.

| Level | Triangles | Vertices | Buffer bytes | Surface ranges | Draws | Sweep peak triangles |
| ----- | --------- | -------- | ------------ | -------------- | ----- | -------------------- |
| Near  | 3660      | 2494     | 81816        | 20             | 4     | 4428                 |
| Mid   | 1228      | 974      | 30744        | 20             | 4     | 1484                 |
| Far   | 240       | 480      | 12960        | 20             | 4     | 288                  |

Run `npx vitest run tests/integration/assets/furniture-gallery.test.ts -t "coffee-table"` from the repository root. For the frame, start `npm run dev` and open `/models.html?model=furniture%2Fcoffee-table`. Select the example, Studio at 1.10, grid off, Perspective, and wait for a complete paint. The [pack notes](../../catalog/README.md) document the camera, supported guarantees and exclusions.

## Native Models review

![Coffee table · Gallery · native Babylon HD](context.jpg)

**Coffee table · Gallery** · 3,660 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
