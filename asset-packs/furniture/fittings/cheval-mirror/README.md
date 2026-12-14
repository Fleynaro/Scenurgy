# Cheval mirror

[Fittings](../README.md) · [Builder](index.ts) · [Construction and verification contract](../../catalog/README.md)

A freestanding full-length mirror sits between turned pivot posts carried on long transverse shoes.

![Gallery: Dressing room](view.jpg)

![Gallery: Minimal](alternate.jpg)

## Post-build interaction

Tilt the framed glass through −18° to +18°. The midpoint is vertical. The shaft and posts stay fixed; the lower rail clears the stretcher.

The [standalone edition](../../world/README.md) and Models retain the required moving parts. The construction figures and stills on this page document the earlier static stock, not the interactive geometry or its cost.

## Construction and use

This provider owns **`furniture:make.cheval-mirror`** and yields `furniture:kind.cheval-mirror`. The builder expands dimensioned members in a right-handed metre frame (+Y up, +Z front). The nominal width, height and depth describe the main body; use the measured construction bounds for clearance. Place the base on Y = 0; no wall constraint is implied.

Default visible component families: `mirror`, `stile`, `rail`, `column`, `foot`, `stretcher`, `pivot`, `finial`. Each repeated occurrence owns a separate surface slot. The static v1 recipe has 23 part nodes, 14 static contact proxies, 2 support ports and 1 optional reference datums. These are not a simulation of articulated use or damage. See the [workshop](../../catalog/workshop.ts) for assembly, material assignment and contact policy.

### Editable examples

- **Dressing room**: Rich bronze pivots and tall spindle terminals.
- **Minimal**: Frosted ash frame without finials.
- **Grand**: High dark mirror and gilt capitals.

The images above are actual Gallery renders of the first two examples at near detail. The worker receives numeric assignments, never a preset label. Mix individual dimensions and finish controls; there is no seed-dependent branch.

### Controls

Values below are for **Dressing room**, not a forced palette. Distances are metres where indicated; unlabelled ratios and strengths are dimensionless. RGB values are packed sRGB8.

| Key          | Meaning                   | Gallery default | Domain             | Step  |
| ------------ | ------------------------- | --------------- | ------------------ | ----- |
| `lod`        | Geometry detail           | `near`          | near / mid / far   | n/a   |
| `width`      | Width (m)                 | `0.68`          | 0.47 to 0.96       | 0.01  |
| `height`     | Height (m)                | `1.75`          | 1.22 to 2.45       | 0.01  |
| `depth`      | Depth (m)                 | `0.52`          | 0.36 to 0.73       | 0.01  |
| `rounding`   | Edge easing               | `0.48`          | 0 to 1             | 0.01  |
| `wood`       | Frame stain               | `#60342a`       | #000000 to #ffffff | 1     |
| `inset`      | Secondary stock           | `#91503b`       | #000000 to #ffffff | 1     |
| `polish`     | Varnish gloss             | `0.78`          | 0 to 1             | 0.01  |
| `wear`       | Surface wear              | `0.05`          | 0 to 1             | 0.01  |
| `texture`    | Grain / weave contrast    | `0.5`           | 0 to 1             | 0.01  |
| `metal`      | Fittings                  | `#ad8549`       | #000000 to #ffffff | 1     |
| `turn`       | Lathe bead relief         | `0.48`          | 0 to 1             | 0.01  |
| `taper`      | Foot taper                | `0.38`          | 0 to 1             | 0.01  |
| `gauge`      | Support gauge             | `1`             | 0.65 to 1.35       | 0.01  |
| `glass`      | Silvered glass            | `#bad3d8`       | #000000 to #ffffff | 1     |
| `widthFrame` | Frame stock / width       | `0.056`         | 0.03 to 0.11       | 0.002 |
| `bottom`     | Mirror clearance / height | `0.16`          | 0.1 to 0.28        | 0.01  |
| `shaft`      | Pivot elevation / height  | `0.62`          | 0.4 to 0.79        | 0.01  |
| `finial`     | Finial height / height    | `0.062`         | 0 to 0.11          | 0.002 |
| `bar`        | Stretcher / height        | `0.09`          | 0.06 to 0.14       | 0.01  |

### Measured geometry

Actual default SDK buffers. Sweep peak includes all named examples, both endpoints, opposite alternating extremes and four non-preset combinations. Lower detail reuses the same ports and collider inventory. Small fittings may lose their optical hits when omitted.

| Level | Triangles | Vertices | Buffer bytes | Surface ranges | Draws | Sweep peak triangles |
| ----- | --------- | -------- | ------------ | -------------- | ----- | -------------------- |
| Near  | 2640      | 1740     | 57600        | 14             | 4     | 2640                 |
| Mid   | 832       | 668      | 21024        | 14             | 4     | 832                  |
| Far   | 196       | 294      | 8232         | 14             | 4     | 196                  |

Run `npx vitest run tests/integration/assets/furniture-gallery.test.ts -t "cheval-mirror"` from the repository root. For the frame, start `npm run dev` and open `/models.html?model=furniture%2Fcheval-mirror`. Select the example, Studio at 1.10, grid off, Perspective, and wait for a complete paint. The [pack notes](../../catalog/README.md) document the camera, supported guarantees and exclusions.

## Native Models review

![Cheval mirror · Dressing room · native Babylon HD](context.jpg)

**Cheval mirror · Dressing room** · 2,640 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
