# Corner sectional

[Lounge](../README.md) · [Builder](index.ts) · [Construction and verification contract](../../catalog/README.md)

A modular return extends the selected sofa end into a second run of seats on its own plinth.

![Gallery: Corner suite](view.jpg)

![Gallery: Left chaise](alternate.jpg)

## Construction and use

This provider owns **`furniture:make.sectional`** and yields `furniture:kind.sectional`. The builder expands dimensioned members in a right-handed metre frame (+Y up, +Z front). The nominal width, height and depth describe the main body; use the measured construction bounds for clearance. Place the base on Y = 0; no wall constraint is implied.

Default visible component families: `leg`, `rail`, `base`, `seat`, `back`, `arm`, `welt`. Each repeated occurrence owns a separate surface slot. The nominal recipe has 34 part nodes, 23 static contact proxies, 8 support ports and 5 optional reference datums. These are not a simulation of articulated use or damage. See the [workshop](../../catalog/workshop.ts) for assembly, material assignment and contact policy.

### Editable examples

- **Corner suite**: Right-hand return with twin seats.
- **Left chaise**: Low, broad and reversed with one return cushion.
- **Lounge hall**: Deep return and four front modules.

The images above are actual Gallery renders of the first two examples at near detail. The worker receives numeric assignments, never a preset label. Mix individual dimensions and finish controls; there is no seed-dependent branch.

### Controls

Values below are for **Corner suite**, not a forced palette. Distances are metres where indicated; unlabelled ratios and strengths are dimensionless. RGB values are packed sRGB8.

| Key        | Meaning                     | Gallery default | Domain             | Step  |
| ---------- | --------------------------- | --------------- | ------------------ | ----- |
| `lod`      | Geometry detail             | `near`          | near / mid / far   | n/a   |
| `width`    | Width (m)                   | `2.74`          | 1.91 to 3.84       | 0.01  |
| `height`   | Height (m)                  | `0.87`          | 0.6 to 1.22        | 0.01  |
| `depth`    | Depth (m)                   | `0.96`          | 0.67 to 1.35       | 0.01  |
| `rounding` | Edge easing                 | `0.48`          | 0 to 1             | 0.01  |
| `wood`     | Frame stain                 | `#28262b`       | #000000 to #ffffff | 1     |
| `inset`    | Secondary stock             | `#4f4241`       | #000000 to #ffffff | 1     |
| `polish`   | Varnish gloss               | `0.64`          | 0 to 1             | 0.01  |
| `wear`     | Surface wear                | `0.07`          | 0 to 1             | 0.01  |
| `texture`  | Grain / weave contrast      | `0.5`           | 0 to 1             | 0.01  |
| `fabric`   | Upholstery                  | `#637588`       | #000000 to #ffffff | 1     |
| `trim`     | Contrasting textile         | `#d4ac6c`       | #000000 to #ffffff | 1     |
| `turn`     | Lathe bead relief           | `0.48`          | 0 to 1             | 0.01  |
| `taper`    | Foot taper                  | `0.38`          | 0 to 1             | 0.01  |
| `gauge`    | Support gauge               | `1`             | 0.65 to 1.35       | 0.01  |
| `seats`    | Front bays                  | `3`             | 2 to 5             | 1     |
| `sideRun`  | Return bays                 | `2`             | 1 to 3             | 1     |
| `end`      | Return end: left 0, right 1 | `1`             | 0 to 1             | 1     |
| `overhang` | Return length / depth       | `1.35`          | 0.65 to 2.3        | 0.01  |
| `arm`      | Arm width / width           | `0.065`         | 0.04 to 0.1        | 0.005 |
| `piping`   | Cushion gap / width         | `0.02`          | 0.005 to 0.055     | 0.005 |
| `loft`     | Cushion rounding            | `0.24`          | 0.09 to 0.42       | 0.01  |
| `rise`     | Seat height / height        | `0.52`          | 0.42 to 0.58       | 0.01  |

### Measured geometry

Actual default SDK buffers. Sweep peak includes all named examples, both endpoints, opposite alternating extremes and four non-preset combinations. Lower detail reuses the same ports and collider inventory. Small fittings may lose their optical hits when omitted.

| Level | Triangles | Vertices | Buffer bytes | Surface ranges | Draws | Sweep peak triangles |
| ----- | --------- | -------- | ------------ | -------------- | ----- | -------------------- |
| Near  | 5376      | 3508     | 116448       | 26             | 4     | 6720                 |
| Mid   | 1664      | 1300     | 41184        | 26             | 4     | 2112                 |
| Far   | 308       | 504      | 13944        | 23             | 3     | 368                  |

Run `npx vitest run tests/integration/assets/furniture-gallery.test.ts -t "sectional"` from the repository root. For the frame, start `npm run dev` and open `/models.html?model=furniture%2Fsectional`. Select the example, Studio at 1.10, grid off, Perspective, and wait for a complete paint. The [pack notes](../../catalog/README.md) document the camera, supported guarantees and exclusions.

## Native Models review

![Corner sectional · Corner suite · native Babylon HD](context.jpg)

**Corner sectional · Corner suite** · 5,376 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
