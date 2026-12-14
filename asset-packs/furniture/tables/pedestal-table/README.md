# Pedestal table

[Tables](../README.md) · [Builder](index.ts) · [Construction and verification contract](../../catalog/README.md)

An oval two-tier tabletop rises on a sculpted baluster above a radial set of slipper feet.

![Gallery: Salon](view.jpg)

![Gallery: Bistro](alternate.jpg)

## Construction and use

This provider owns **`furniture:make.pedestal-table`** and yields `furniture:kind.pedestal-table`. The builder expands dimensioned members in a right-handed metre frame (+Y up, +Z front). The nominal width, height and depth describe the main body; use the measured construction bounds for clearance. Place the base on Y = 0; no wall constraint is implied.

Default visible component families: `top`, `band`, `capital`, `column`, `spoke`, `foot`. Each repeated occurrence owns a separate surface slot. The nominal recipe has 19 part nodes, 11 static contact proxies, 4 support ports and 1 optional reference datums. These are not a simulation of articulated use or damage. See the [workshop](../../catalog/workshop.ts) for assembly, material assignment and contact policy.

### Editable examples

- **Salon**: Decorative column with turned shoes and edge ring.
- **Bistro**: Three feet with a plain black central stem.
- **Reading room**: Low pedestal and oval, seven-foot base.

The images above are actual Gallery renders of the first two examples at near detail. The worker receives numeric assignments, never a preset label. Mix individual dimensions and finish controls; there is no seed-dependent branch.

### Controls

Values below are for **Salon**, not a forced palette. Distances are metres where indicated; unlabelled ratios and strengths are dimensionless. RGB values are packed sRGB8.

| Key        | Meaning                       | Gallery default | Domain             | Step  |
| ---------- | ----------------------------- | --------------- | ------------------ | ----- |
| `lod`      | Geometry detail               | `near`          | near / mid / far   | n/a   |
| `width`    | Width (m)                     | `1.06`          | 0.74 to 1.49       | 0.01  |
| `height`   | Height (m)                    | `0.76`          | 0.53 to 1.07       | 0.01  |
| `depth`    | Depth (m)                     | `1.06`          | 0.74 to 1.49       | 0.01  |
| `rounding` | Edge easing                   | `0.48`          | 0 to 1             | 0.01  |
| `wood`     | Frame stain                   | `#60342a`       | #000000 to #ffffff | 1     |
| `inset`    | Secondary stock               | `#91503b`       | #000000 to #ffffff | 1     |
| `polish`   | Varnish gloss                 | `0.78`          | 0 to 1             | 0.01  |
| `wear`     | Surface wear                  | `0.05`          | 0 to 1             | 0.01  |
| `texture`  | Grain / weave contrast        | `0.5`           | 0 to 1             | 0.01  |
| `turn`     | Lathe bead relief             | `0.91`          | 0 to 1             | 0.01  |
| `taper`    | Foot taper                    | `0.38`          | 0 to 1             | 0.01  |
| `gauge`    | Support gauge                 | `1`             | 0.65 to 1.35       | 0.01  |
| `metal`    | Fittings                      | `#ad8549`       | #000000 to #ffffff | 1     |
| `feet`     | Radial feet                   | `4`             | 3 to 7             | 1     |
| `spread`   | Foot circle / diameter        | `0.75`          | 0.5 to 0.94        | 0.01  |
| `step`     | Base height / height          | `0.16`          | 0.09 to 0.24       | 0.01  |
| `slab`     | Slab thickness / height       | `0.065`         | 0.04 to 0.11       | 0.005 |
| `band`     | Metal band height / thickness | `0.16`          | 0 to 0.4           | 0.01  |
| `cap`      | Capital diameter / top        | `0.41`          | 0.22 to 0.65       | 0.01  |

### Measured geometry

Actual default SDK buffers. Sweep peak includes all named examples, both endpoints, opposite alternating extremes and four non-preset combinations. Lower detail reuses the same ports and collider inventory. Small fittings may lose their optical hits when omitted.

| Level | Triangles | Vertices | Buffer bytes | Surface ranges | Draws | Sweep peak triangles |
| ----- | --------- | -------- | ------------ | -------------- | ----- | -------------------- |
| Near  | 2752      | 1880     | 61632        | 12             | 3     | 4048                 |
| Mid   | 832       | 696      | 21696        | 12             | 3     | 1216                 |
| Far   | 208       | 270      | 7728         | 11             | 2     | 292                  |

Run `npx vitest run tests/integration/assets/furniture-gallery.test.ts -t "pedestal-table"` from the repository root. For the frame, start `npm run dev` and open `/models.html?model=furniture%2Fpedestal-table`. Select the example, Studio at 1.10, grid off, Perspective, and wait for a complete paint. The [pack notes](../../catalog/README.md) document the camera, supported guarantees and exclusions.

## Native Models review

![Pedestal table · Salon · native Babylon HD](context.jpg)

**Pedestal table · Salon** · 2,752 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
