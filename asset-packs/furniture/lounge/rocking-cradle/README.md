# Rocking cradle

[Lounge](../README.md) · [Builder](index.ts) · [Construction and verification contract](../../catalog/README.md)

Curved runners support a raised rocking basket with flared rails, slatted sides and a fitted pad.

![Gallery: Maple](view.jpg)

![Gallery: Heirloom](alternate.jpg)

## Construction and use

This provider owns **`furniture:make.rocking-cradle`** and yields `furniture:kind.rocking-cradle`. The builder expands dimensioned members in a right-handed metre frame (+Y up, +Z front). The nominal width, height and depth describe the main body; use the measured construction bounds for clearance. Place the base on Y = 0; no wall constraint is implied.

Default visible component families: `rocker`, `strut`, `rail`, `panel`, `deck`, `slat`, `band`, `mattress`, `blanket`. Each repeated occurrence owns a separate surface slot. The nominal recipe has 67 part nodes, 55 static contact proxies, 2 support ports and 1 optional reference datums. These are not a simulation of articulated use or damage. See the [workshop](../../catalog/workshop.ts) for assembly, material assignment and contact policy.

### Editable examples

- **Maple**: Flared side slats and gold edge strips.
- **Heirloom**: Tall dark basket with a bright end inlay.
- **Compact**: Small painted basket, sparse side planks.

The images above are actual Gallery renders of the first two examples at near detail. The worker receives numeric assignments, never a preset label. Mix individual dimensions and finish controls; there is no seed-dependent branch.

### Controls

Values below are for **Maple**, not a forced palette. Distances are metres where indicated; unlabelled ratios and strengths are dimensionless. RGB values are packed sRGB8.

| Key        | Meaning                 | Gallery default | Domain             | Step  |
| ---------- | ----------------------- | --------------- | ------------------ | ----- |
| `lod`      | Geometry detail         | `near`          | near / mid / far   | n/a   |
| `width`    | Width (m)               | `0.66`          | 0.46 to 0.93       | 0.01  |
| `height`   | Height (m)              | `0.78`          | 0.54 to 1.1        | 0.01  |
| `depth`    | Depth (m)               | `1.1`           | 0.77 to 1.54       | 0.01  |
| `rounding` | Edge easing             | `0.48`          | 0 to 1             | 0.01  |
| `wood`     | Frame stain             | `#d1ac7c`       | #000000 to #ffffff | 1     |
| `inset`    | Secondary stock         | `#f6deb3`       | #000000 to #ffffff | 1     |
| `polish`   | Varnish gloss           | `0.18`          | 0 to 1             | 0.01  |
| `wear`     | Surface wear            | `0.04`          | 0 to 1             | 0.01  |
| `texture`  | Grain / weave contrast  | `0.5`           | 0 to 1             | 0.01  |
| `fabric`   | Upholstery              | `#e5dccb`       | #000000 to #ffffff | 1     |
| `trim`     | Contrasting textile     | `#d38365`       | #000000 to #ffffff | 1     |
| `metal`    | Fittings                | `#ad8549`       | #000000 to #ffffff | 1     |
| `spread`   | Basket flare / width    | `0.09`          | 0.02 to 0.16       | 0.01  |
| `rise`     | Runner curve / depth    | `0.09`          | 0.04 to 0.17       | 0.01  |
| `deck`     | Basket base / height    | `0.42`          | 0.35 to 0.52       | 0.01  |
| `bars`     | Side slats              | `9`             | 5 to 16            | 1     |
| `gauge`    | Runner radius / width   | `0.044`         | 0.03 to 0.06       | 0.002 |
| `pad`      | Mattress depth / height | `0.095`         | 0.05 to 0.14       | 0.005 |
| `band`     | End band / height       | `0.055`         | 0.02 to 0.09       | 0.005 |

### Measured geometry

Actual default SDK buffers. Sweep peak includes all named examples, both endpoints, opposite alternating extremes and four non-preset combinations. Lower detail reuses the same ports and collider inventory. Small fittings may lose their optical hits when omitted.

| Level | Triangles | Vertices | Buffer bytes | Surface ranges | Draws | Sweep peak triangles |
| ----- | --------- | -------- | ------------ | -------------- | ----- | -------------------- |
| Near  | 7392      | 5394     | 173808       | 57             | 5     | 10080                |
| Mid   | 2816      | 2434     | 75312        | 57             | 5     | 3712                 |
| Far   | 780       | 1140     | 32040        | 55             | 4     | 948                  |

Run `npx vitest run tests/integration/assets/furniture-gallery.test.ts -t "rocking-cradle"` from the repository root. For the frame, start `npm run dev` and open `/models.html?model=furniture%2Frocking-cradle`. Select the example, Studio at 1.10, grid off, Perspective, and wait for a complete paint. The [pack notes](../../catalog/README.md) document the camera, supported guarantees and exclusions.

## Native Models review

![Rocking cradle · Maple · native Babylon HD](context.jpg)

**Rocking cradle · Maple** · 7,392 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
