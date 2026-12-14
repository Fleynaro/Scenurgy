# Hall bench

[Seating](../README.md) · [Builder](index.ts) · [Construction and verification contract](../../catalog/README.md)

Long slatted seat on two braced trestles with an adjustable lower shoe shelf.

![Gallery: Hall](view.jpg)

![Gallery: Farm](alternate.jpg)

## Construction and use

This provider owns **`furniture:make.hall-bench`** and yields `furniture:kind.hall-bench`. The builder expands dimensioned members in a right-handed metre frame (+Y up, +Z front). The nominal width, height and depth describe the main body; use the measured construction bounds for clearance. Place the base on Y = 0; no wall constraint is implied.

Default visible component families: `plank`, `rail`, `leg`, `brace`, `bolt`. Each repeated occurrence owns a separate surface slot. The nominal recipe has 29 part nodes, 19 static contact proxies, 4 support ports and 1 optional reference datums. These are not a simulation of articulated use or damage. See the [workshop](../../catalog/workshop.ts) for assembly, material assignment and contact policy.

### Editable examples

- **Hall**: Five planks above open shoe storage.
- **Farm**: Wide weathered planks on a deep splayed frame.
- **Changing room**: Narrow slats on dark square trestles.

The images above are actual Gallery renders of the first two examples at near detail. The worker receives numeric assignments, never a preset label. Mix individual dimensions and finish controls; there is no seed-dependent branch.

### Controls

Values below are for **Hall**, not a forced palette. Distances are metres where indicated; unlabelled ratios and strengths are dimensionless. RGB values are packed sRGB8.

| Key         | Meaning                 | Gallery default | Domain             | Step  |
| ----------- | ----------------------- | --------------- | ------------------ | ----- |
| `lod`       | Geometry detail         | `near`          | near / mid / far   | n/a   |
| `width`     | Width (m)               | `1.46`          | 1.02 to 2.05       | 0.01  |
| `height`    | Height (m)              | `0.46`          | 0.32 to 0.65       | 0.01  |
| `depth`     | Depth (m)               | `0.43`          | 0.3 to 0.61        | 0.01  |
| `rounding`  | Edge easing             | `0.48`          | 0 to 1             | 0.01  |
| `wood`      | Frame stain             | `#884a2d`       | #000000 to #ffffff | 1     |
| `inset`     | Secondary stock         | `#bc7950`       | #000000 to #ffffff | 1     |
| `polish`    | Varnish gloss           | `0.43`          | 0 to 1             | 0.01  |
| `wear`      | Surface wear            | `0.1`           | 0 to 1             | 0.01  |
| `texture`   | Grain / weave contrast  | `0.5`           | 0 to 1             | 0.01  |
| `metal`     | Fittings                | `#ad8549`       | #000000 to #ffffff | 1     |
| `slats`     | Seat boards             | `5`             | 2 to 10            | 1     |
| `shelf`     | Lower shelf slats       | `4`             | 0 to 7             | 1     |
| `lift`      | Shelf lift / height     | `0.27`          | 0.17 to 0.48       | 0.01  |
| `splay`     | Trestle spread / height | `0.1`           | 0 to 0.19          | 0.01  |
| `insetLeg`  | End overhang / width    | `0.13`          | 0.08 to 0.28       | 0.01  |
| `thickness` | Board stock / height    | `0.078`         | 0.044 to 0.12      | 0.002 |

### Measured geometry

Actual default SDK buffers. Sweep peak includes all named examples, both endpoints, opposite alternating extremes and four non-preset combinations. Lower detail reuses the same ports and collider inventory. Small fittings may lose their optical hits when omitted.

| Level | Triangles | Vertices | Buffer bytes | Surface ranges | Draws | Sweep peak triangles |
| ----- | --------- | -------- | ------------ | -------------- | ----- | -------------------- |
| Near  | 3264      | 2350     | 75984        | 23             | 3     | 4800                 |
| Mid   | 1088      | 886      | 27792        | 19             | 2     | 1600                 |
| Far   | 244       | 432      | 11832        | 19             | 2     | 340                  |

Run `npx vitest run tests/integration/assets/furniture-gallery.test.ts -t "hall-bench"` from the repository root. For the frame, start `npm run dev` and open `/models.html?model=furniture%2Fhall-bench`. Select the example, Studio at 1.10, grid off, Perspective, and wait for a complete paint. The [pack notes](../../catalog/README.md) document the camera, supported guarantees and exclusions.

## Native Models review

![Hall bench · Hall · native Babylon HD](context.jpg)

**Hall bench · Hall** · 3,264 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
