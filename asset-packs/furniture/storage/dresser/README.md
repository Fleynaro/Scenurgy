# Chest of drawers

[Storage](../README.md) · [Builder](index.ts) · [Construction and verification contract](../../catalog/README.md)

Independently split top and lower drawers fit a stepped carcass with adjustable cup pulls.

![Gallery: Chest](view.jpg)

![Gallery: Apothecary](alternate.jpg)

## Construction and use

This provider owns **`furniture:make.dresser`** and yields `furniture:kind.dresser`. The builder expands dimensioned members in a right-handed metre frame (+Y up, +Z front). The nominal width, height and depth describe the main body; use the measured construction bounds for clearance. Place the base on Y = 0; no wall constraint is implied.

Default visible component families: `cheek`, `back`, `base`, `plinth`, `panel`, `liner`, `rail`, `top`, `drawer`, `bottom`, `boss`, `handle`. Each repeated occurrence owns a separate surface slot. The nominal recipe has 51 part nodes, 15 static contact proxies, 1 support ports and 1 optional reference datums. These are not a simulation of articulated use or damage. See the [workshop](../../catalog/workshop.ts) for assembly, material assignment and contact policy.

### Editable examples

- **Chest**: Two small upper drawers over broad lower ones.
- **Apothecary**: High case with rows of small brass knobs.
- **Nursery**: Low pale chest with a generous open drawer.

The images above are actual Gallery renders of the first two examples at near detail. The worker receives numeric assignments, never a preset label. Mix individual dimensions and finish controls; there is no seed-dependent branch.

### Controls

Values below are for **Chest**, not a forced palette. Distances are metres where indicated; unlabelled ratios and strengths are dimensionless. RGB values are packed sRGB8.

| Key        | Meaning                  | Gallery default | Domain             | Step  |
| ---------- | ------------------------ | --------------- | ------------------ | ----- |
| `lod`      | Geometry detail          | `near`          | near / mid / far   | n/a   |
| `width`    | Width (m)                | `1.12`          | 0.78 to 1.57       | 0.01  |
| `height`   | Height (m)               | `1.02`          | 0.71 to 1.43       | 0.01  |
| `depth`    | Depth (m)                | `0.52`          | 0.36 to 0.73       | 0.01  |
| `rounding` | Edge easing              | `0.48`          | 0 to 1             | 0.01  |
| `wood`     | Frame stain              | `#60342a`       | #000000 to #ffffff | 1     |
| `inset`    | Secondary stock          | `#91503b`       | #000000 to #ffffff | 1     |
| `polish`   | Varnish gloss            | `0.78`          | 0 to 1             | 0.01  |
| `wear`     | Surface wear             | `0.05`          | 0 to 1             | 0.01  |
| `texture`  | Grain / weave contrast   | `0.5`           | 0 to 1             | 0.01  |
| `metal`    | Fittings                 | `#ad8549`       | #000000 to #ffffff | 1     |
| `rows`     | Drawer tiers             | `4`             | 2 to 7             | 1     |
| `split`    | Small top drawers        | `2`             | 1 to 4             | 1     |
| `columns`  | Lower columns            | `1`             | 1 to 2             | 1     |
| `open`     | Upper-left drawer travel | `0.23`          | 0 to 0.7           | 0.01  |
| `bar`      | Pull span / width        | `0.21`          | 0 to 0.48          | 0.01  |
| `plinth`   | Base / height            | `0.1`           | 0.06 to 0.19       | 0.01  |
| `stock`    | Board thickness (m)      | `0.028`         | 0.018 to 0.046     | 0.002 |

### Measured geometry

Actual default SDK buffers. Sweep peak includes all named examples, both endpoints, opposite alternating extremes and four non-preset combinations. Lower detail reuses the same ports and collider inventory. Small fittings may lose their optical hits when omitted.

| Level | Triangles | Vertices | Buffer bytes | Surface ranges | Draws | Sweep peak triangles |
| ----- | --------- | -------- | ------------ | -------------- | ----- | -------------------- |
| Near  | 5136      | 3740     | 120576       | 38             | 3     | 12288                |
| Mid   | 1952      | 1660     | 51552        | 38             | 3     | 4608                 |
| Far   | 180       | 360      | 9720         | 15             | 2     | 312                  |

Run `npx vitest run tests/integration/assets/furniture-gallery.test.ts -t "dresser"` from the repository root. For the frame, start `npm run dev` and open `/models.html?model=furniture%2Fdresser`. Select the example, Studio at 1.10, grid off, Perspective, and wait for a complete paint. The [pack notes](../../catalog/README.md) document the camera, supported guarantees and exclusions.

## Native Models review

![Chest of drawers · Chest · native Babylon HD](context.jpg)

**Chest of drawers · Chest** · 5,136 triangles.

[HD settings and reproduction](../../README.md#native-models-review)

## Runtime drawer review

![Actual Babylon capture before and after opening only the upper-right drawer](runtime-drawers.jpg)

The **Chest** preset starts with the upper-left drawer partway out. In Models
select **Interactions → drawer / tier / 0 / 1**, then open the upper-right drawer.
Its pull and the empty wood tray move together; the other drawers and carcass
stay put. The unchanged camera sees an actual interior, not a face translated
over an empty opening. See [the joinery and runtime budgets](../README.md#runtime-controls-in-models).
