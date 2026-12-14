# Wardrobe

[Storage](../README.md) · [Builder](index.ts) · [Construction and verification contract](../../catalog/README.md)

A hanging rail, deep hat shelf, framed hinged doors and turned crest form a free-standing wardrobe.

![Gallery: Armoire](view.jpg)

![Gallery: Gothic](alternate.jpg)

## Construction and use

This provider owns **`furniture:make.wardrobe`** and yields `furniture:kind.wardrobe`. The builder expands dimensioned members in a right-handed metre frame (+Y up, +Z front). The nominal width, height and depth describe the main body; use the measured construction bounds for clearance. Place the base on Y = 0; no wall constraint is implied.

Default visible component families: `cheek`, `back`, `base`, `plinth`, `stile`, `rail`, `muntin`, `finial`, `top`, `cornice`, `shelf`, `door`, `hinge`, `knob`. Each repeated occurrence owns a separate surface slot. The nominal recipe has 44 part nodes, 19 static contact proxies, 1 support ports and 1 optional reference datums. These are not a simulation of articulated use or damage. See the [workshop](../../catalog/workshop.ts) for assembly, material assignment and contact policy.

### Editable examples

- **Armoire**: Raised panels, hat shelf and exposed rail.
- **Gothic**: Tall narrow fronts with dark stepped cornice.
- **Linen room**: Pale single wide door, tall shelf and simple trim.

The images above are actual Gallery renders of the first two examples at near detail. The worker receives numeric assignments, never a preset label. Mix individual dimensions and finish controls; there is no seed-dependent branch.

### Controls

Values below are for **Armoire**, not a forced palette. Distances are metres where indicated; unlabelled ratios and strengths are dimensionless. RGB values are packed sRGB8.

| Key         | Meaning                   | Gallery default | Domain             | Step  |
| ----------- | ------------------------- | --------------- | ------------------ | ----- |
| `lod`       | Geometry detail           | `near`          | near / mid / far   | n/a   |
| `width`     | Width (m)                 | `1.48`          | 1.03 to 2.08       | 0.01  |
| `height`    | Height (m)                | `2.17`          | 1.51 to 3.04       | 0.01  |
| `depth`     | Depth (m)                 | `0.64`          | 0.44 to 0.9        | 0.01  |
| `rounding`  | Edge easing               | `0.48`          | 0 to 1             | 0.01  |
| `wood`      | Frame stain               | `#60342a`       | #000000 to #ffffff | 1     |
| `inset`     | Secondary stock           | `#91503b`       | #000000 to #ffffff | 1     |
| `polish`    | Varnish gloss             | `0.78`          | 0 to 1             | 0.01  |
| `wear`      | Surface wear              | `0.05`          | 0 to 1             | 0.01  |
| `texture`   | Grain / weave contrast    | `0.5`           | 0 to 1             | 0.01  |
| `metal`     | Fittings                  | `#ad8549`       | #000000 to #ffffff | 1     |
| `leaves`    | Door leaves               | `2`             | 1 to 4             | 1     |
| `opening`   | Left leaf angle (degrees) | `31`            | 0 to 110           | 1     |
| `hat`       | Hat shelf / height        | `0.79`          | 0.68 to 0.9        | 0.01  |
| `rails`     | Door cross-rails          | `1`             | 0 to 4             | 1     |
| `foot`      | Plinth / height           | `0.065`         | 0.04 to 0.115      | 0.005 |
| `cornice`   | Cornice depth / height    | `0.046`         | 0.02 to 0.085      | 0.001 |
| `thickness` | Stock thickness (m)       | `0.034`         | 0.022 to 0.05      | 0.002 |

### Measured geometry

Actual default SDK buffers. Sweep peak includes all named examples, both endpoints, opposite alternating extremes and four non-preset combinations. Lower detail reuses the same ports and collider inventory. Small fittings may lose their optical hits when omitted.

| Level | Triangles | Vertices | Buffer bytes | Surface ranges | Draws | Sweep peak triangles |
| ----- | --------- | -------- | ------------ | -------------- | ----- | -------------------- |
| Near  | 5040      | 3434     | 112656       | 29             | 3     | 10320                |
| Mid   | 1696      | 1370     | 43056        | 29             | 3     | 3488                 |
| Far   | 232       | 450      | 12192        | 19             | 3     | 352                  |

Run `npx vitest run tests/integration/assets/furniture-gallery.test.ts -t "wardrobe"` from the repository root. For the frame, start `npm run dev` and open `/models.html?model=furniture%2Fwardrobe`. Select the example, Studio at 1.10, grid off, Perspective, and wait for a complete paint. The [pack notes](../../catalog/README.md) document the camera, supported guarantees and exclusions.

## Native Models review

![Wardrobe · Armoire · native Babylon HD](context.jpg)

**Wardrobe · Armoire** · 5,040 triangles.

[HD settings and reproduction](../../README.md#native-models-review)

## Runtime door review

![Actual Babylon captures: only the right leaf opens in the same live wardrobe](runtime-doors.jpg)

In Models, load **Armoire** and use **Interactions → door / hanging / 1**. While
the left door remains at its authored partial angle, the right opens on its
own jamb. The pull moves with its panel, with no change to the shelf, rail or
carcass. See [the joinery and runtime budgets](../README.md#runtime-controls-in-models).
