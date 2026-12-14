# Daybed

[Lounge](../README.md) · [Builder](index.ts) · [Construction and verification contract](../../catalog/README.md)

Two raised ends, tied bolster rolls and a spindle side turn a full-width mattress into a window seat.

![Gallery: Sun room](view.jpg)

![Gallery: Regency](alternate.jpg)

## Construction and use

This provider owns **`furniture:make.daybed`** and yields `furniture:kind.daybed`. The builder expands dimensioned members in a right-handed metre frame (+Y up, +Z front). The nominal width, height and depth describe the main body; use the measured construction bounds for clearance. Place the base on Y = 0; no wall constraint is implied.

Default visible component families: `leg`, `crest`, `spindle`, `rail`, `mattress`, `band`, `bolster`. Each repeated occurrence owns a separate surface slot. The nominal recipe has 38 part nodes, 26 static contact proxies, 4 support ports and 1 optional reference datums. These are not a simulation of articulated use or damage. See the [workshop](../../catalog/workshop.ts) for assembly, material assignment and contact policy.

### Editable examples

- **Sun room**: Symmetric throw rolls and spindle back.
- **Regency**: Three turned rails and a deep blue seat.
- **Guest**: Low unturned frame with one side rail.

The images above are actual Gallery renders of the first two examples at near detail. The worker receives numeric assignments, never a preset label. Mix individual dimensions and finish controls; there is no seed-dependent branch.

### Controls

Values below are for **Sun room**, not a forced palette. Distances are metres where indicated; unlabelled ratios and strengths are dimensionless. RGB values are packed sRGB8.

| Key        | Meaning                   | Gallery default | Domain             | Step  |
| ---------- | ------------------------- | --------------- | ------------------ | ----- |
| `lod`      | Geometry detail           | `near`          | near / mid / far   | n/a   |
| `width`    | Width (m)                 | `2`             | 1.4 to 2.8         | 0.01  |
| `height`   | Height (m)                | `0.87`          | 0.6 to 1.22        | 0.01  |
| `depth`    | Depth (m)                 | `0.85`          | 0.59 to 1.19       | 0.01  |
| `rounding` | Edge easing               | `0.48`          | 0 to 1             | 0.01  |
| `wood`     | Frame stain               | `#d1ac7c`       | #000000 to #ffffff | 1     |
| `inset`    | Secondary stock           | `#f6deb3`       | #000000 to #ffffff | 1     |
| `polish`   | Varnish gloss             | `0.18`          | 0 to 1             | 0.01  |
| `wear`     | Surface wear              | `0.04`          | 0 to 1             | 0.01  |
| `texture`  | Grain / weave contrast    | `0.5`           | 0 to 1             | 0.01  |
| `turn`     | Lathe bead relief         | `0.48`          | 0 to 1             | 0.01  |
| `taper`    | Foot taper                | `0.38`          | 0 to 1             | 0.01  |
| `gauge`    | Support gauge             | `1`             | 0.65 to 1.35       | 0.01  |
| `fabric`   | Upholstery                | `#e9dfcd`       | #000000 to #ffffff | 1     |
| `trim`     | Contrasting textile       | `#d6b979`       | #000000 to #ffffff | 1     |
| `spindles` | Rear spindles             | `11`            | 4 to 20            | 1     |
| `posts`    | End post diameter / depth | `0.075`         | 0.05 to 0.12       | 0.005 |
| `mattress` | Mattress height / height  | `0.19`          | 0.12 to 0.25       | 0.01  |
| `rise`     | Sleep plane / height      | `0.55`          | 0.45 to 0.64       | 0.01  |
| `roll`     | Bolster radius / height   | `0.1`           | 0.05 to 0.14       | 0.01  |
| `ends`     | End rails per side        | `3`             | 1 to 5             | 1     |

### Measured geometry

Actual default SDK buffers. Sweep peak includes all named examples, both endpoints, opposite alternating extremes and four non-preset combinations. Lower detail reuses the same ports and collider inventory. Small fittings may lose their optical hits when omitted.

| Level | Triangles | Vertices | Buffer bytes | Surface ranges | Draws | Sweep peak triangles |
| ----- | --------- | -------- | ------------ | -------------- | ----- | -------------------- |
| Near  | 5088      | 3580     | 116448       | 30             | 4     | 7440                 |
| Mid   | 1696      | 1484     | 45792        | 30             | 4     | 2400                 |
| Far   | 440       | 512      | 14928        | 26             | 4     | 648                  |

Run `npx vitest run tests/integration/assets/furniture-gallery.test.ts -t "daybed"` from the repository root. For the frame, start `npm run dev` and open `/models.html?model=furniture%2Fdaybed`. Select the example, Studio at 1.10, grid off, Perspective, and wait for a complete paint. The [pack notes](../../catalog/README.md) document the camera, supported guarantees and exclusions.

## Native Models review

![Daybed · Sun room · native Babylon HD](context.jpg)

**Daybed · Sun room** · 5,088 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
