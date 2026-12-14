# High chair

[Seating](../README.md) · [Builder](index.ts) · [Construction and verification contract](../../catalog/README.md)

A splayed raised seat integrates a wraparound feeding tray, safety post, footboard and back.

![Gallery: Nursery](view.jpg)

![Gallery: Farmhouse](alternate.jpg)

## Construction and use

This provider owns **`furniture:make.high-chair`** and yields `furniture:kind.high-chair`. The builder expands dimensioned members in a right-handed metre frame (+Y up, +Z front). The nominal width, height and depth describe the main body; use the measured construction bounds for clearance. Place the base on Y = 0; no wall constraint is implied.

Default visible component families: `leg`, `seat`, `crest`, `spindle`, `stile`, `arm`, `rim`, `brace`, `tray`, `footboard`. Each repeated occurrence owns a separate surface slot. The nominal recipe has 45 part nodes, 32 static contact proxies, 4 support ports and 1 optional reference datums. These are not a simulation of articulated use or damage. See the [workshop](../../catalog/workshop.ts) for assembly, material assignment and contact policy.

### Editable examples

- **Nursery**: Broad lip, padded seat and centre brace.
- **Farmhouse**: Fine back rods with a high step.
- **Painted**: Three uprights and a deeper spill tray.

The images above are actual Gallery renders of the first two examples at near detail. The worker receives numeric assignments, never a preset label. Mix individual dimensions and finish controls; there is no seed-dependent branch.

### Controls

Values below are for **Nursery**, not a forced palette. Distances are metres where indicated; unlabelled ratios and strengths are dimensionless. RGB values are packed sRGB8.

| Key        | Meaning                 | Gallery default | Domain             | Step  |
| ---------- | ----------------------- | --------------- | ------------------ | ----- |
| `lod`      | Geometry detail         | `near`          | near / mid / far   | n/a   |
| `width`    | Width (m)               | `0.51`          | 0.35 to 0.72       | 0.01  |
| `height`   | Height (m)              | `1.03`          | 0.72 to 1.45       | 0.01  |
| `depth`    | Depth (m)               | `0.58`          | 0.4 to 0.82        | 0.01  |
| `rounding` | Edge easing             | `0.48`          | 0 to 1             | 0.01  |
| `wood`     | Frame stain             | `#d1ac7c`       | #000000 to #ffffff | 1     |
| `inset`    | Secondary stock         | `#f6deb3`       | #000000 to #ffffff | 1     |
| `polish`   | Varnish gloss           | `0.18`          | 0 to 1             | 0.01  |
| `wear`     | Surface wear            | `0.04`          | 0 to 1             | 0.01  |
| `texture`  | Grain / weave contrast  | `0.5`           | 0 to 1             | 0.01  |
| `turn`     | Lathe bead relief       | `0.48`          | 0 to 1             | 0.01  |
| `taper`    | Foot taper              | `0.38`          | 0 to 1             | 0.01  |
| `gauge`    | Support gauge           | `1`             | 0.65 to 1.35       | 0.01  |
| `fabric`   | Upholstery              | `#396165`       | #000000 to #ffffff | 1     |
| `trim`     | Contrasting textile     | `#e4cdaa`       | #000000 to #ffffff | 1     |
| `spread`   | Leg spread / rise       | `0.16`          | 0.08 to 0.25       | 0.01  |
| `lift`     | Seat height / height    | `0.6`           | 0.51 to 0.67       | 0.01  |
| `tray`     | Tray depth / depth      | `0.52`          | 0.35 to 0.69       | 0.01  |
| `lip`      | Tray edge height (m)    | `0.022`         | 0.01 to 0.04       | 0.002 |
| `step`     | Footboard / seat height | `0.54`          | 0.38 to 0.74       | 0.01  |
| `uprights` | Back rods               | `5`             | 3 to 8             | 1     |

### Measured geometry

Actual default SDK buffers. Sweep peak includes all named examples, both endpoints, opposite alternating extremes and four non-preset combinations. Lower detail reuses the same ports and collider inventory. Small fittings may lose their optical hits when omitted.

| Level | Triangles | Vertices | Buffer bytes | Surface ranges | Draws | Sweep peak triangles |
| ----- | --------- | -------- | ------------ | -------------- | ----- | -------------------- |
| Near  | 5280      | 3588     | 117792       | 34             | 4     | 6000                 |
| Mid   | 1760      | 1492     | 46368        | 34             | 4     | 1952                 |
| Far   | 488       | 612      | 17616        | 32             | 4     | 536                  |

Run `npx vitest run tests/integration/assets/furniture-gallery.test.ts -t "high-chair"` from the repository root. For the frame, start `npm run dev` and open `/models.html?model=furniture%2Fhigh-chair`. Select the example, Studio at 1.10, grid off, Perspective, and wait for a complete paint. The [pack notes](../../catalog/README.md) document the camera, supported guarantees and exclusions.

## Native Models review

![High chair · Nursery · native Babylon HD](context.jpg)

**High chair · Nursery** · 5,280 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
