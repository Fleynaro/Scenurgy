# Chaise longue

[Lounge](../README.md) · [Builder](index.ts) · [Construction and verification contract](../../catalog/README.md)

An inclined upholstered back pivots about an exposed cross-pin above an elongated tapered frame.

![Gallery: Recamier](view.jpg)

![Gallery: Sanatorium](alternate.jpg)

## Construction and use

This provider owns **`furniture:make.chaise`** and yields `furniture:kind.chaise`. The builder expands dimensioned members in a right-handed metre frame (+Y up, +Z front). The nominal width, height and depth describe the main body; use the measured construction bounds for clearance. Place the base on Y = 0; no wall constraint is implied.

Default visible component families: `leg`, `rail`, `brace`, `plank`, `seat`, `back`, `pivot`, `bolster`. Each repeated occurrence owns a separate surface slot. The nominal recipe has 29 part nodes, 20 static contact proxies, 4 support ports and 1 optional reference datums. These are not a simulation of articulated use or damage. See the [workshop](../../catalog/workshop.ts) for assembly, material assignment and contact policy.

### Editable examples

- **Recamier**: Bronze pivots and a contrasting loose bolster.
- **Sanatorium**: Pale low-slope recliner without a head roll.
- **Salon**: Elevated back, fine feet and red damask tones.

The images above are actual Gallery renders of the first two examples at near detail. The worker receives numeric assignments, never a preset label. Mix individual dimensions and finish controls; there is no seed-dependent branch.

### Controls

Values below are for **Recamier**, not a forced palette. Distances are metres where indicated; unlabelled ratios and strengths are dimensionless. RGB values are packed sRGB8.

| Key        | Meaning                | Gallery default | Domain             | Step  |
| ---------- | ---------------------- | --------------- | ------------------ | ----- |
| `lod`      | Geometry detail        | `near`          | near / mid / far   | n/a   |
| `width`    | Width (m)              | `0.78`          | 0.54 to 1.1        | 0.01  |
| `height`   | Height (m)             | `0.91`          | 0.63 to 1.28       | 0.01  |
| `depth`    | Depth (m)              | `1.93`          | 1.35 to 2.71       | 0.01  |
| `rounding` | Edge easing            | `0.48`          | 0 to 1             | 0.01  |
| `wood`     | Frame stain            | `#60342a`       | #000000 to #ffffff | 1     |
| `inset`    | Secondary stock        | `#91503b`       | #000000 to #ffffff | 1     |
| `polish`   | Varnish gloss          | `0.78`          | 0 to 1             | 0.01  |
| `wear`     | Surface wear           | `0.05`          | 0 to 1             | 0.01  |
| `texture`  | Grain / weave contrast | `0.5`           | 0 to 1             | 0.01  |
| `turn`     | Lathe bead relief      | `0.48`          | 0 to 1             | 0.01  |
| `taper`    | Foot taper             | `0.38`          | 0 to 1             | 0.01  |
| `gauge`    | Support gauge          | `1`             | 0.65 to 1.35       | 0.01  |
| `fabric`   | Upholstery             | `#2f546c`       | #000000 to #ffffff | 1     |
| `trim`     | Contrasting textile    | `#e4cdaa`       | #000000 to #ffffff | 1     |
| `metal`    | Fittings               | `#ad8549`       | #000000 to #ffffff | 1     |
| `hinge`    | Back length / depth    | `0.34`          | 0.25 to 0.48       | 0.01  |
| `lift`     | Seat height / height   | `0.42`          | 0.33 to 0.53       | 0.01  |
| `roll`     | Neck roll / width      | `0.12`          | 0 to 0.2           | 0.01  |
| `cushion`  | Cushion depth / height | `0.13`          | 0.09 to 0.18       | 0.01  |
| `slats`    | Underframe slats       | `8`             | 4 to 14            | 1     |
| `splay`    | Leg spread / rise      | `0.095`         | 0 to 0.22          | 0.005 |

### Measured geometry

Actual default SDK buffers. Sweep peak includes all named examples, both endpoints, opposite alternating extremes and four non-preset combinations. Lower detail reuses the same ports and collider inventory. Small fittings may lose their optical hits when omitted.

| Level | Triangles | Vertices | Buffer bytes | Surface ranges | Draws | Sweep peak triangles |
| ----- | --------- | -------- | ------------ | -------------- | ----- | -------------------- |
| Near  | 3920      | 2616     | 86304        | 20             | 5     | 5072                 |
| Mid   | 1248      | 1000     | 31488        | 20             | 5     | 1632                 |
| Far   | 288       | 448      | 12480        | 20             | 5     | 360                  |

Run `npx vitest run tests/integration/assets/furniture-gallery.test.ts -t "chaise"` from the repository root. For the frame, start `npm run dev` and open `/models.html?model=furniture%2Fchaise`. Select the example, Studio at 1.10, grid off, Perspective, and wait for a complete paint. The [pack notes](../../catalog/README.md) document the camera, supported guarantees and exclusions.

## Native Models review

![Chaise longue · Recamier · native Babylon HD](context.jpg)

**Chaise longue · Recamier** · 3,920 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
