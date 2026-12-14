# Crib

[Lounge](../README.md) · [Builder](index.ts) · [Construction and verification contract](../../catalog/README.md)

Two dense ranks of individual spindles surround a lowered mattress between broad panel ends.

![Gallery: Nursery](view.jpg)

![Gallery: Victorian](alternate.jpg)

## Construction and use

This provider owns **`furniture:make.crib`** and yields `furniture:kind.crib`. The builder expands dimensioned members in a right-handed metre frame (+Y up, +Z front). The nominal width, height and depth describe the main body; use the measured construction bounds for clearance. Place the base on Y = 0; no wall constraint is implied.

Default visible component families: `leg`, `rail`, `spindle`, `crest`, `stile`, `apron`, `slat`, `panel`, `mattress`, `fold`, `welt`, `blanket`. Each repeated occurrence owns a separate surface slot. The nominal recipe has 68 part nodes, 47 static contact proxies, 4 support ports and 1 optional reference datums. These are not a simulation of articulated use or damage. See the [workshop](../../catalog/workshop.ts) for assembly, material assignment and contact policy.

### Editable examples

- **Nursery**: Raised panel ends and dropped side.
- **Victorian**: Tightly spaced turned walnut spindles.
- **Painted**: Simple painted rails and exposed mattress.

The images above are actual Gallery renders of the first two examples at near detail. The worker receives numeric assignments, never a preset label. Mix individual dimensions and finish controls; there is no seed-dependent branch.

### Controls

Values below are for **Nursery**, not a forced palette. Distances are metres where indicated; unlabelled ratios and strengths are dimensionless. RGB values are packed sRGB8.

| Key          | Meaning                  | Gallery default | Domain             | Step  |
| ------------ | ------------------------ | --------------- | ------------------ | ----- |
| `lod`        | Geometry detail          | `near`          | near / mid / far   | n/a   |
| `width`      | Width (m)                | `0.79`          | 0.55 to 1.11       | 0.01  |
| `height`     | Height (m)               | `1.02`          | 0.71 to 1.43       | 0.01  |
| `depth`      | Depth (m)                | `1.39`          | 0.97 to 1.95       | 0.01  |
| `rounding`   | Edge easing              | `0.48`          | 0 to 1             | 0.01  |
| `wood`       | Frame stain              | `#d1ac7c`       | #000000 to #ffffff | 1     |
| `inset`      | Secondary stock          | `#f6deb3`       | #000000 to #ffffff | 1     |
| `polish`     | Varnish gloss            | `0.18`          | 0 to 1             | 0.01  |
| `wear`       | Surface wear             | `0.04`          | 0 to 1             | 0.01  |
| `texture`    | Grain / weave contrast   | `0.5`           | 0 to 1             | 0.01  |
| `turn`       | Lathe bead relief        | `0.48`          | 0 to 1             | 0.01  |
| `taper`      | Foot taper               | `0.38`          | 0 to 1             | 0.01  |
| `gauge`      | Support gauge            | `1`             | 0.65 to 1.35       | 0.01  |
| `fabric`     | Upholstery               | `#d7d8c9`       | #000000 to #ffffff | 1     |
| `trim`       | Contrasting textile      | `#c8997d`       | #000000 to #ffffff | 1     |
| `bars`       | Side spindles            | `12`            | 6 to 22            | 1     |
| `cross`      | End openings             | `3`             | 1 to 7             | 1     |
| `heightDeck` | Mattress base / height   | `0.31`          | 0.19 to 0.45       | 0.01  |
| `lowering`   | Front rail drop / height | `0.11`          | 0 to 0.23          | 0.01  |
| `thickness`  | Mattress depth / height  | `0.09`          | 0.055 to 0.15      | 0.005 |
| `fold`       | Cover length / depth     | `0.4`           | 0 to 0.6           | 0.01  |

### Measured geometry

Actual default SDK buffers. Sweep peak includes all named examples, both endpoints, opposite alternating extremes and four non-preset combinations. Lower detail reuses the same ports and collider inventory. Small fittings may lose their optical hits when omitted.

| Level | Triangles | Vertices | Buffer bytes | Surface ranges | Draws | Sweep peak triangles |
| ----- | --------- | -------- | ------------ | -------------- | ----- | -------------------- |
| Near  | 12192     | 7694     | 257808       | 55             | 4     | 18912                |
| Mid   | 3520      | 2750     | 87120        | 55             | 4     | 5312                 |
| Far   | 700       | 924      | 26376        | 47             | 4     | 1148                 |

Run `npx vitest run tests/integration/assets/furniture-gallery.test.ts -t "crib"` from the repository root. For the frame, start `npm run dev` and open `/models.html?model=furniture%2Fcrib`. Select the example, Studio at 1.10, grid off, Perspective, and wait for a complete paint. The [pack notes](../../catalog/README.md) document the camera, supported guarantees and exclusions.

## Native Models review

![Crib · Nursery · native Babylon HD](context.jpg)

**Crib · Nursery** · 12,192 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
