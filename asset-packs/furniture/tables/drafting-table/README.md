# Drafting table

[Tables](../README.md) · [Builder](index.ts) · [Construction and verification contract](../../catalog/README.md)

A pair of triangular standards, central axle and stay bars carry an inclined drawing board with a tracing lip.

![Gallery: Architect](view.jpg)

![Gallery: Atelier](alternate.jpg)

## Post-build interaction

Incline the board from 5° to 52° about a stationary axle. The paper lip, guides and underside shoes rotate with the board. The floor supports do not.

The [standalone edition](../../world/README.md) and Models retain the required moving parts. The construction figures and stills on this page document the earlier static stock, not the interactive geometry or its cost.

## Construction and use

This provider owns **`furniture:make.drafting-table`** and yields `furniture:kind.drafting-table`. The builder expands dimensioned members in a right-handed metre frame (+Y up, +Z front). The nominal width, height and depth describe the main body; use the measured construction bounds for clearance. Place the base on Y = 0; no wall constraint is implied.

Default visible component families: `top`, `lip`, `foot`, `brace`, `guide`, `stay`, `axle`. Each repeated occurrence owns a separate surface slot. The static v1 recipe has 23 part nodes, 11 static contact proxies, 2 support ports and 1 optional reference datums. These are not a simulation of articulated use or damage. See the [workshop](../../catalog/workshop.ts) for assembly, material assignment and contact policy.

### Editable examples

- **Architect**: Inclined ash board and dark pivot axle.
- **Atelier**: Near-upright drafting board with brass stop pins.
- **Plan table**: Broad shallow tilt and low stop.

The images above are actual Gallery renders of the first two examples at near detail. The worker receives numeric assignments, never a preset label. Mix individual dimensions and finish controls; there is no seed-dependent branch.

### Controls

Values below are for **Architect**, not a forced palette. Distances are metres where indicated; unlabelled ratios and strengths are dimensionless. RGB values are packed sRGB8.

| Key         | Meaning                     | Gallery default | Domain             | Step  |
| ----------- | --------------------------- | --------------- | ------------------ | ----- |
| `lod`       | Geometry detail             | `near`          | near / mid / far   | n/a   |
| `width`     | Width (m)                   | `1.32`          | 0.92 to 1.85       | 0.01  |
| `height`    | Height (m)                  | `1`             | 0.7 to 1.4         | 0.01  |
| `depth`     | Depth (m)                   | `0.85`          | 0.59 to 1.19       | 0.01  |
| `rounding`  | Edge easing                 | `0.48`          | 0 to 1             | 0.01  |
| `wood`      | Frame stain                 | `#d1ac7c`       | #000000 to #ffffff | 1     |
| `inset`     | Secondary stock             | `#f6deb3`       | #000000 to #ffffff | 1     |
| `polish`    | Varnish gloss               | `0.18`          | 0 to 1             | 0.01  |
| `wear`      | Surface wear                | `0.04`          | 0 to 1             | 0.01  |
| `texture`   | Grain / weave contrast      | `0.5`           | 0 to 1             | 0.01  |
| `metal`     | Fittings                    | `#494951`       | #000000 to #ffffff | 1     |
| `tilt`      | Board inclination (degrees) | `26`            | 5 to 52            | 1     |
| `spread`    | Foot span / depth           | `0.86`          | 0.62 to 1.15       | 0.01  |
| `setback`   | End inset / width           | `0.13`          | 0.07 to 0.24       | 0.01  |
| `sill`      | Paper stop / height         | `0.047`         | 0.025 to 0.075     | 0.001 |
| `thickness` | Board stock / height        | `0.036`         | 0.024 to 0.058     | 0.002 |
| `guides`    | Edge guide pins             | `4`             | 0 to 9             | 1     |

### Measured geometry

Actual default SDK buffers. Sweep peak includes all named examples, both endpoints, opposite alternating extremes and four non-preset combinations. Lower detail reuses the same ports and collider inventory. Small fittings may lose their optical hits when omitted.

| Level | Triangles | Vertices | Buffer bytes | Surface ranges | Draws | Sweep peak triangles |
| ----- | --------- | -------- | ------------ | -------------- | ----- | -------------------- |
| Near  | 1872      | 1390     | 44592        | 15             | 3     | 2112                 |
| Mid   | 736       | 638      | 19728        | 15             | 3     | 896                  |
| Far   | 144       | 246      | 6768         | 11             | 3     | 144                  |

Run `npx vitest run tests/integration/assets/furniture-gallery.test.ts -t "drafting-table"` from the repository root. For the frame, start `npm run dev` and open `/models.html?model=furniture%2Fdrafting-table`. Select the example, Studio at 1.10, grid off, Perspective, and wait for a complete paint. The [pack notes](../../catalog/README.md) document the camera, supported guarantees and exclusions.

## Native Models review

![Drafting table · Architect · native Babylon HD](context.jpg)

**Drafting table · Architect** · 1,872 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
