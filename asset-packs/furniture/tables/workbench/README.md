# Joiner's workbench

[Tables](../README.md) · [Builder](index.ts) · [Construction and verification contract](../../catalog/README.md)

Dog pegs, a front vise with a sliding crossbar, massive posts and under-rails define a carpenter's bench.

![Gallery: Carpenter](view.jpg)

![Gallery: Cabinetmaker](alternate.jpg)

## Construction and use

This provider owns **`furniture:make.workbench`** and yields `furniture:kind.workbench`. The builder expands dimensioned members in a right-handed metre frame (+Y up, +Z front). The nominal width, height and depth describe the main body; use the measured construction bounds for clearance. Place the base on Y = 0; no wall constraint is implied.

Default visible component families: `top`, `plank`, `handle`, `rail`, `post`, `stretcher`, `jaw`, `dog`, `guide`, `screw`. Each repeated occurrence owns a separate surface slot. The nominal recipe has 33 part nodes, 17 static contact proxies, 4 support ports and 1 optional reference datums. These are not a simulation of articulated use or damage. See the [workshop](../../catalog/workshop.ts) for assembly, material assignment and contact policy.

### Editable examples

- **Carpenter**: Five dogs and a sliding front vise.
- **Cabinetmaker**: Broad maple jaw, exposed screw and long rack.
- **Cooper**: Tall weathered slab and open floor clearance.

The images above are actual Gallery renders of the first two examples at near detail. The worker receives numeric assignments, never a preset label. Mix individual dimensions and finish controls; there is no seed-dependent branch.

### Controls

Values below are for **Carpenter**, not a forced palette. Distances are metres where indicated; unlabelled ratios and strengths are dimensionless. RGB values are packed sRGB8.

| Key          | Meaning                 | Gallery default | Domain             | Step |
| ------------ | ----------------------- | --------------- | ------------------ | ---- |
| `lod`        | Geometry detail         | `near`          | near / mid / far   | n/a  |
| `width`      | Width (m)               | `1.86`          | 1.3 to 2.61        | 0.01 |
| `height`     | Height (m)              | `0.91`          | 0.63 to 1.28       | 0.01 |
| `depth`      | Depth (m)               | `0.78`          | 0.54 to 1.1        | 0.01 |
| `rounding`   | Edge easing             | `0.48`          | 0 to 1             | 0.01 |
| `wood`       | Frame stain             | `#976640`       | #000000 to #ffffff | 1    |
| `inset`      | Secondary stock         | `#ae804c`       | #000000 to #ffffff | 1    |
| `polish`     | Varnish gloss           | `0.14`          | 0 to 1             | 0.01 |
| `wear`       | Surface wear            | `0.58`          | 0 to 1             | 0.01 |
| `texture`    | Grain / weave contrast  | `0.5`           | 0 to 1             | 0.01 |
| `metal`      | Fittings                | `#4b5056`       | #000000 to #ffffff | 1    |
| `vice`       | Vise gap / depth        | `0.1`           | 0 to 0.32          | 0.01 |
| `widthJaw`   | Jaw length / width      | `0.21`          | 0.15 to 0.39       | 0.01 |
| `pegs`       | Bench dogs              | `5`             | 0 to 10            | 1    |
| `stock`      | Post thickness / depth  | `0.14`          | 0.09 to 0.18       | 0.01 |
| `slab`       | Slab thickness / height | `0.11`          | 0.07 to 0.17       | 0.01 |
| `rack`       | Lower shelf planks      | `4`             | 0 to 7             | 1    |
| `heightRack` | Stretcher / height      | `0.24`          | 0.16 to 0.33       | 0.01 |

### Measured geometry

Actual default SDK buffers. Sweep peak includes all named examples, both endpoints, opposite alternating extremes and four non-preset combinations. Lower detail reuses the same ports and collider inventory. Small fittings may lose their optical hits when omitted.

| Level | Triangles | Vertices | Buffer bytes | Surface ranges | Draws | Sweep peak triangles |
| ----- | --------- | -------- | ------------ | -------------- | ----- | -------------------- |
| Near  | 3120      | 2236     | 72384        | 22             | 3     | 3936                 |
| Mid   | 1152      | 972      | 30240        | 22             | 3     | 1504                 |
| Far   | 220       | 384      | 10536        | 17             | 3     | 256                  |

Run `npx vitest run tests/integration/assets/furniture-gallery.test.ts -t "workbench"` from the repository root. For the frame, start `npm run dev` and open `/models.html?model=furniture%2Fworkbench`. Select the example, Studio at 1.10, grid off, Perspective, and wait for a complete paint. The [pack notes](../../catalog/README.md) document the camera, supported guarantees and exclusions.

## Native Models review

![Joiner's workbench · Carpenter · native Babylon HD](context.jpg)

**Joiner's workbench · Carpenter** · 3,120 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
