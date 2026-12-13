# Backless stool

[Seating](../README.md) · [Builder](index.ts) · [Construction and verification contract](../../catalog/README.md)

Short angled round legs mortise into a chunky shaped milking seat with a stretcher polygon.

![Gallery: Milking](view.jpg)

![Gallery: Monastery](alternate.jpg)

## Construction and use

This provider owns **`furniture:make.milking-stool`** and yields `furniture:kind.milking-stool`. The builder expands dimensioned members in a right-handed metre frame (+Y up, +Z front). The nominal width, height and depth describe the main body; use the measured construction bounds for clearance. Place the base on Y = 0; no wall constraint is implied.

Default visible component families: `seat`, `leg`, `stretcher`. Each repeated occurrence owns a separate surface slot. The nominal recipe has 11 part nodes, 7 static contact proxies, 3 support ports and 1 optional reference datums. These are not a simulation of articulated use or damage. See the [workshop](../../catalog/workshop.ts) for assembly, material assignment and contact policy.

### Editable examples

- **Milking**: Three stout tapered ash legs.
- **Monastery**: Four pegs and a heavy dark slab.
- **Workshop**: Round-edged five-foot stand.

The images above are actual Gallery renders of the first two examples at near detail. The worker receives numeric assignments, never a preset label. Mix individual dimensions and finish controls; there is no seed-dependent branch.

### Controls

Values below are for **Milking**, not a forced palette. Distances are metres where indicated; unlabelled ratios and strengths are dimensionless. RGB values are packed sRGB8.

| Key         | Meaning                | Gallery default | Domain             | Step |
| ----------- | ---------------------- | --------------- | ------------------ | ---- |
| `lod`       | Geometry detail        | `near`          | near / mid / far   | n/a  |
| `width`     | Width (m)              | `0.43`          | 0.3 to 0.61        | 0.01 |
| `height`    | Height (m)             | `0.43`          | 0.3 to 0.61        | 0.01 |
| `depth`     | Depth (m)              | `0.35`          | 0.24 to 0.49       | 0.01 |
| `rounding`  | Edge easing            | `0.48`          | 0 to 1             | 0.01 |
| `wood`      | Frame stain            | `#d1ac7c`       | #000000 to #ffffff | 1    |
| `inset`     | Secondary stock        | `#f6deb3`       | #000000 to #ffffff | 1    |
| `polish`    | Varnish gloss          | `0.18`          | 0 to 1             | 0.01 |
| `wear`      | Surface wear           | `0.04`          | 0 to 1             | 0.01 |
| `texture`   | Grain / weave contrast | `0.5`           | 0 to 1             | 0.01 |
| `turn`      | Lathe bead relief      | `0.48`          | 0 to 1             | 0.01 |
| `taper`     | Foot taper             | `0.38`          | 0 to 1             | 0.01 |
| `gauge`     | Support gauge          | `1`             | 0.65 to 1.35       | 0.01 |
| `feet`      | Foot count             | `3`             | 3 to 6             | 1    |
| `splay`     | Leg spread / rise      | `0.14`          | 0.03 to 0.22       | 0.01 |
| `thickness` | Seat depth / height    | `0.14`          | 0.08 to 0.22       | 0.01 |
| `stretcher` | Stretcher / leg height | `0.31`          | 0 to 0.57          | 0.01 |
| `radius`    | Seat corner fraction   | `0.71`          | 0.08 to 0.86       | 0.01 |

### Measured geometry

Actual default SDK buffers. Sweep peak includes all named examples, both endpoints, opposite alternating extremes and four non-preset combinations. Lower detail reuses the same ports and collider inventory. Small fittings may lose their optical hits when omitted.

| Level | Triangles | Vertices | Buffer bytes | Surface ranges | Draws | Sweep peak triangles |
| ----- | --------- | -------- | ------------ | -------------- | ----- | -------------------- |
| Near  | 1056      | 718      | 23568        | 7              | 2     | 1920                 |
| Mid   | 352       | 302      | 9360         | 7              | 2     | 640                  |
| Far   | 108       | 132      | 3816         | 7              | 2     | 204                  |

Run `npx vitest run tests/integration/assets/furniture-gallery.test.ts -t "milking-stool"` from the repository root. For the frame, start `npm run dev` and open `/models.html?model=furniture%2Fmilking-stool`. Select the example, Studio at 1.10, grid off, Perspective, and wait for a complete paint. The [pack notes](../../catalog/README.md) document the camera, supported guarantees and exclusions.

## Native Models review

![Backless stool · Milking · native Babylon HD](context.jpg)

**Backless stool · Milking** · 1,056 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
