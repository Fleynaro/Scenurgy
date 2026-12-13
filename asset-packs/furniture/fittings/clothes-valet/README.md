# Clothes valet

[Fittings](../README.md) · [Builder](index.ts) · [Construction and verification contract](../../catalog/README.md)

A shaped shoulder yoke, elevated trouser bar and shallow accessory tray rise above an open shoe base.

![Gallery: Tailor](view.jpg)

![Gallery: Oak valet](alternate.jpg)

## Construction and use

This provider owns **`furniture:make.clothes-valet`** and yields `furniture:kind.clothes-valet`. The builder expands dimensioned members in a right-handed metre frame (+Y up, +Z front). The nominal width, height and depth describe the main body; use the measured construction bounds for clearance. Place the base on Y = 0; no wall constraint is implied.

Default visible component families: `foot`, `post`, `lip`, `yoke`, `brace`, `rail`, `neck`, `plank`, `tray`. Each repeated occurrence owns a separate surface slot. The nominal recipe has 35 part nodes, 25 static contact proxies, 2 support ports and 1 optional reference datums. These are not a simulation of articulated use or damage. See the [workshop](../../catalog/workshop.ts) for assembly, material assignment and contact policy.

### Editable examples

- **Tailor**: Bent shoulders, brass bar and varnished accessory tray.
- **Oak valet**: Heavy stock with deeply sloping shoulders.
- **Hotel**: Brushed trim and straight dark support posts.

The images above are actual Gallery renders of the first two examples at near detail. The worker receives numeric assignments, never a preset label. Mix individual dimensions and finish controls; there is no seed-dependent branch.

### Controls

Values below are for **Tailor**, not a forced palette. Distances are metres where indicated; unlabelled ratios and strengths are dimensionless. RGB values are packed sRGB8.

| Key        | Meaning                 | Gallery default | Domain             | Step  |
| ---------- | ----------------------- | --------------- | ------------------ | ----- |
| `lod`      | Geometry detail         | `near`          | near / mid / far   | n/a   |
| `width`    | Width (m)               | `0.55`          | 0.38 to 0.77       | 0.01  |
| `height`   | Height (m)              | `1.19`          | 0.83 to 1.67       | 0.01  |
| `depth`    | Depth (m)               | `0.44`          | 0.3 to 0.62        | 0.01  |
| `rounding` | Edge easing             | `0.48`          | 0 to 1             | 0.01  |
| `wood`     | Frame stain             | `#60342a`       | #000000 to #ffffff | 1     |
| `inset`    | Secondary stock         | `#91503b`       | #000000 to #ffffff | 1     |
| `polish`   | Varnish gloss           | `0.78`          | 0 to 1             | 0.01  |
| `wear`     | Surface wear            | `0.05`          | 0 to 1             | 0.01  |
| `texture`  | Grain / weave contrast  | `0.5`           | 0 to 1             | 0.01  |
| `metal`    | Fittings                | `#ad8549`       | #000000 to #ffffff | 1     |
| `turn`     | Lathe bead relief       | `0.48`          | 0 to 1             | 0.01  |
| `taper`    | Foot taper              | `0.38`          | 0 to 1             | 0.01  |
| `gauge`    | Support gauge           | `1`             | 0.65 to 1.35       | 0.01  |
| `slope`    | Shoulder drop / width   | `0.13`          | 0.03 to 0.26       | 0.01  |
| `rise`     | Trouser bar / height    | `0.76`          | 0.61 to 0.86       | 0.01  |
| `tray`     | Tray depth / depth      | `0.48`          | 0.28 to 0.61       | 0.01  |
| `brims`    | Tray lip (m)            | `0.021`         | 0.012 to 0.042     | 0.001 |
| `slats`    | Base slats              | `4`             | 2 to 8             | 1     |
| `spread`   | Post separation / width | `0.57`          | 0.38 to 0.76       | 0.01  |

### Measured geometry

Actual default SDK buffers. Sweep peak includes all named examples, both endpoints, opposite alternating extremes and four non-preset combinations. Lower detail reuses the same ports and collider inventory. Small fittings may lose their optical hits when omitted.

| Level | Triangles | Vertices | Buffer bytes | Surface ranges | Draws | Sweep peak triangles |
| ----- | --------- | -------- | ------------ | -------------- | ----- | -------------------- |
| Near  | 2880      | 2162     | 69168        | 25             | 3     | 3648                 |
| Mid   | 1152      | 1026     | 31536        | 25             | 3     | 1408                 |
| Far   | 364       | 504      | 14280        | 25             | 3     | 412                  |

Run `npx vitest run tests/integration/assets/furniture-gallery.test.ts -t "clothes-valet"` from the repository root. For the frame, start `npm run dev` and open `/models.html?model=furniture%2Fclothes-valet`. Select the example, Studio at 1.10, grid off, Perspective, and wait for a complete paint. The [pack notes](../../catalog/README.md) document the camera, supported guarantees and exclusions.

## Native Models review

![Clothes valet · Tailor · native Babylon HD](context.jpg)

**Clothes valet · Tailor** · 2,880 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
