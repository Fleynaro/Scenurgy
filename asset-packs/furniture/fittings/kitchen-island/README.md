# Kitchen island

[Fittings](../README.md) · [Builder](index.ts) · [Construction and verification contract](../../catalog/README.md)

A breakfast overhang sits above a working cupboard, independent drawers and an exposed end rack.

![Gallery: Prep](view.jpg)

![Gallery: Manor](alternate.jpg)

## Post-build interaction

Operate cupboard leaves and side trays separately. The worktop, rack, dividers and hinge pins stay in place.

The [standalone edition](../../world/README.md) and Models retain the required moving parts. The construction figures and stills on this page document the earlier static stock, not the interactive geometry or its cost.

## Construction and use

This provider owns **`furniture:make.kitchen-island`** and yields `furniture:kind.kitchen-island`. The builder expands dimensioned members in a right-handed metre frame (+Y up, +Z front). The nominal width, height and depth describe the main body; use the measured construction bounds for clearance. Place the base on Y = 0; no wall constraint is implied.

Default visible component families: `top`, `door`, `drawer`, `bottom`, `shelf`, `base`, `back`, `divider`, `stile`, `rail`, `panel`, `liner`, `hinge`, `knob`, `boss`, `handle`. Each repeated occurrence owns a separate surface slot. The static v1 recipe has 62 part nodes, 27 static contact proxies, 1 support ports and 1 optional reference datums. These are not a simulation of articulated use or damage. See the [workshop](../../catalog/workshop.ts) for assembly, material assignment and contact policy.

### Editable examples

- **Prep**: Deep rear overhang and two exposed shelves.
- **Manor**: Large dark-stained island with a projecting slab.
- **Galley**: Shallow return and bank of five drawers.

The images above are actual Gallery renders of the first two examples at near detail. The worker receives numeric assignments, never a preset label. Mix individual dimensions and finish controls; there is no seed-dependent branch.

### Controls

Values below are for **Prep**, not a forced palette. Distances are metres where indicated; unlabelled ratios and strengths are dimensionless. RGB values are packed sRGB8.

| Key         | Meaning                    | Gallery default | Domain             | Step  |
| ----------- | -------------------------- | --------------- | ------------------ | ----- |
| `lod`       | Geometry detail            | `near`          | near / mid / far   | n/a   |
| `width`     | Width (m)                  | `1.88`          | 1.31 to 2.64       | 0.01  |
| `height`    | Height (m)                 | `0.95`          | 0.66 to 1.33       | 0.01  |
| `depth`     | Depth (m)                  | `0.96`          | 0.67 to 1.35       | 0.01  |
| `rounding`  | Edge easing                | `0.48`          | 0 to 1             | 0.01  |
| `wood`      | Frame stain                | `#475a57`       | #000000 to #ffffff | 1     |
| `inset`     | Secondary stock            | `#f6deb3`       | #000000 to #ffffff | 1     |
| `polish`    | Varnish gloss              | `0.18`          | 0 to 1             | 0.01  |
| `wear`      | Surface wear               | `0.04`          | 0 to 1             | 0.01  |
| `texture`   | Grain / weave contrast     | `0.5`           | 0 to 1             | 0.01  |
| `metal`     | Fittings                   | `#ad8549`       | #000000 to #ffffff | 1     |
| `extension` | Breakfast overhang / depth | `0.22`          | 0.08 to 0.35       | 0.01  |
| `rack`      | Open rack / width          | `0.23`          | 0.16 to 0.38       | 0.01  |
| `tiers`     | Open side shelves          | `2`             | 1 to 4             | 1     |
| `doors`     | Cupboard leaves            | `2`             | 1 to 4             | 1     |
| `drawers`   | Side drawers               | `3`             | 2 to 5             | 1     |
| `left`      | First drawer travel        | `0.18`          | 0 to 0.7           | 0.01  |
| `opening`   | First door angle (degrees) | `0`             | 0 to 94            | 1     |
| `thickness` | Worktop depth / height     | `0.065`         | 0.035 to 0.11      | 0.005 |

### Measured geometry

Actual default SDK buffers. Sweep peak includes all named examples, both endpoints, opposite alternating extremes and four non-preset combinations. Lower detail reuses the same ports and collider inventory. Small fittings may lose their optical hits when omitted.

| Level | Triangles | Vertices | Buffer bytes | Surface ranges | Draws | Sweep peak triangles |
| ----- | --------- | -------- | ------------ | -------------- | ----- | -------------------- |
| Near  | 6864      | 4842     | 157392       | 45             | 3     | 10896                |
| Mid   | 2464      | 2042     | 63792        | 45             | 3     | 3936                 |
| Far   | 324       | 648      | 17496        | 27             | 2     | 492                  |

Run `npx vitest run tests/integration/assets/furniture-gallery.test.ts -t "kitchen-island"` from the repository root. For the frame, start `npm run dev` and open `/models.html?model=furniture%2Fkitchen-island`. Select the example, Studio at 1.10, grid off, Perspective, and wait for a complete paint. The [pack notes](../../catalog/README.md) document the camera, supported guarantees and exclusions.

## Native Models review

![Kitchen island · Prep · native Babylon HD](context.jpg)

**Kitchen island · Prep** · 6,864 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
