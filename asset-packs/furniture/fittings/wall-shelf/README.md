# Bracket wall shelf

[Fittings](../README.md) · [Builder](index.ts) · [Construction and verification contract](../../catalog/README.md)

Open boards on individually braced corbels form a wall-mounted shelving run with an optional back lip.

![Gallery: Kitchen](view.jpg)

![Gallery: Pantry](alternate.jpg)

## Construction and use

This provider owns **`furniture:make.wall-shelf`** and yields `furniture:kind.wall-shelf`. The builder expands dimensioned members in a right-handed metre frame (+Y up, +Z front). The nominal width, height and depth describe the main body; use the measured construction bounds for clearance. Allocate a back-plane wall support, not a floor footprint.

Default visible component families: `batten`, `lip`, `brace`, `bracket`, `shelf`. Each repeated occurrence owns a separate surface slot. The nominal recipe has 33 part nodes, 27 static contact proxies, 3 support ports and 3 optional reference datums. These are not a simulation of articulated use or damage. See the [workshop](../../catalog/workshop.ts) for assembly, material assignment and contact policy.

### Editable examples

- **Kitchen**: Three wall rails and low front retaining strips.
- **Pantry**: Five generous walnut shelves with matching braces.
- **Floating**: One long narrow shelf over a pair of dark supports.

The images above are actual Gallery renders of the first two examples at near detail. The worker receives numeric assignments, never a preset label. Mix individual dimensions and finish controls; there is no seed-dependent branch.

### Controls

Values below are for **Kitchen**, not a forced palette. Distances are metres where indicated; unlabelled ratios and strengths are dimensionless. RGB values are packed sRGB8.

| Key        | Meaning                | Gallery default | Domain             | Step  |
| ---------- | ---------------------- | --------------- | ------------------ | ----- |
| `lod`      | Geometry detail        | `near`          | near / mid / far   | n/a   |
| `width`    | Width (m)              | `1.09`          | 0.76 to 1.53       | 0.01  |
| `height`   | Height (m)             | `0.76`          | 0.53 to 1.07       | 0.01  |
| `depth`    | Depth (m)              | `0.28`          | 0.19 to 0.4        | 0.01  |
| `rounding` | Edge easing            | `0.48`          | 0 to 1             | 0.01  |
| `wood`     | Frame stain            | `#d1ac7c`       | #000000 to #ffffff | 1     |
| `inset`    | Secondary stock        | `#f6deb3`       | #000000 to #ffffff | 1     |
| `polish`   | Varnish gloss          | `0.18`          | 0 to 1             | 0.01  |
| `wear`     | Surface wear           | `0.04`          | 0 to 1             | 0.01  |
| `texture`  | Grain / weave contrast | `0.5`           | 0 to 1             | 0.01  |
| `metal`    | Fittings               | `#ad8549`       | #000000 to #ffffff | 1     |
| `tiers`    | Shelf count            | `3`             | 1 to 5             | 1     |
| `brackets` | Vertical brackets      | `3`             | 2 to 5             | 1     |
| `stock`    | Shelf thickness (m)    | `0.024`         | 0.016 to 0.038     | 0.002 |
| `overhang` | End overhang / width   | `0.12`          | 0.055 to 0.25      | 0.005 |
| `brace`    | Bracket depth / depth  | `0.73`          | 0.34 to 0.92       | 0.01  |
| `lip`      | Edge rise / depth      | `0.075`         | 0 to 0.17          | 0.005 |

### Measured geometry

Actual default SDK buffers. Sweep peak includes all named examples, both endpoints, opposite alternating extremes and four non-preset combinations. Lower detail reuses the same ports and collider inventory. Small fittings may lose their optical hits when omitted.

| Level | Triangles | Vertices | Buffer bytes | Surface ranges | Draws | Sweep peak triangles |
| ----- | --------- | -------- | ------------ | -------------- | ----- | -------------------- |
| Near  | 5184      | 3510     | 115344       | 27             | 3     | 12480                |
| Mid   | 1728      | 1350     | 42768        | 27             | 3     | 4160                 |
| Far   | 324       | 648      | 17496        | 27             | 3     | 780                  |

Run `npx vitest run tests/integration/assets/furniture-gallery.test.ts -t "wall-shelf"` from the repository root. For the frame, start `npm run dev` and open `/models.html?model=furniture%2Fwall-shelf`. Select the example, Studio at 1.10, grid off, Perspective, and wait for a complete paint. The [pack notes](../../catalog/README.md) document the camera, supported guarantees and exclusions.

## Native Models review

![Bracket wall shelf · Kitchen · native Babylon HD](context.jpg)

**Bracket wall shelf · Kitchen** · 5,184 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
