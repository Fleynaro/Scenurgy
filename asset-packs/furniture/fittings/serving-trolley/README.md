# Serving trolley

[Fittings](../README.md) · [Builder](index.ts) · [Construction and verification contract](../../catalog/README.md)

Corner casters, guard rails and a raised push handle support a stack of individually edged service trays.

![Gallery: Tea](view.jpg)

![Gallery: Hotel](alternate.jpg)

## Construction and use

This provider owns **`furniture:make.serving-trolley`** and yields `furniture:kind.serving-trolley`. The builder expands dimensioned members in a right-handed metre frame (+Y up, +Z front). The nominal width, height and depth describe the main body; use the measured construction bounds for clearance. Place the base on Y = 0; no wall constraint is implied.

Default visible component families: `wheel`, `grip`, `hub`, `post`, `guard`, `handle`, `tray`. Each repeated occurrence owns a separate surface slot. The nominal recipe has 33 part nodes, 21 static contact proxies, 4 support ports and 2 optional reference datums. These are not a simulation of articulated use or damage. See the [workshop](../../catalog/workshop.ts) for assembly, material assignment and contact policy.

### Editable examples

- **Tea**: Two wood trays with brass rails.
- **Hotel**: Silver rack and three dark shelves.
- **Workshop**: Plain wood trays on extra-wide dark casters.

The images above are actual Gallery renders of the first two examples at near detail. The worker receives numeric assignments, never a preset label. Mix individual dimensions and finish controls; there is no seed-dependent branch.

### Controls

Values below are for **Tea**, not a forced palette. Distances are metres where indicated; unlabelled ratios and strengths are dimensionless. RGB values are packed sRGB8.

| Key        | Meaning                  | Gallery default | Domain             | Step  |
| ---------- | ------------------------ | --------------- | ------------------ | ----- |
| `lod`      | Geometry detail          | `near`          | near / mid / far   | n/a   |
| `width`    | Width (m)                | `0.79`          | 0.55 to 1.11       | 0.01  |
| `height`   | Height (m)               | `0.84`          | 0.58 to 1.18       | 0.01  |
| `depth`    | Depth (m)                | `0.46`          | 0.32 to 0.65       | 0.01  |
| `rounding` | Edge easing              | `0.48`          | 0 to 1             | 0.01  |
| `wood`     | Frame stain              | `#60342a`       | #000000 to #ffffff | 1     |
| `inset`    | Secondary stock          | `#91503b`       | #000000 to #ffffff | 1     |
| `polish`   | Varnish gloss            | `0.78`          | 0 to 1             | 0.01  |
| `wear`     | Surface wear             | `0.05`          | 0 to 1             | 0.01  |
| `texture`  | Grain / weave contrast   | `0.5`           | 0 to 1             | 0.01  |
| `metal`    | Fittings                 | `#ad8549`       | #000000 to #ffffff | 1     |
| `tiers`    | Trays                    | `2`             | 2 to 4             | 1     |
| `wheel`    | Caster radius (m)        | `0.049`         | 0.03 to 0.067      | 0.001 |
| `tube`     | Upright radius (m)       | `0.016`         | 0.01 to 0.024      | 0.001 |
| `rail`     | Guard height / height    | `0.062`         | 0.035 to 0.09      | 0.001 |
| `grip`     | Handle extension / width | `0.16`          | 0.07 to 0.28       | 0.01  |
| `plank`    | Tray thickness / height  | `0.032`         | 0.02 to 0.056      | 0.002 |

### Measured geometry

Actual default SDK buffers. Sweep peak includes all named examples, both endpoints, opposite alternating extremes and four non-preset combinations. Lower detail reuses the same ports and collider inventory. Small fittings may lose their optical hits when omitted.

| Level | Triangles | Vertices | Buffer bytes | Surface ranges | Draws | Sweep peak triangles |
| ----- | --------- | -------- | ------------ | -------------- | ----- | -------------------- |
| Near  | 1808      | 1730     | 52368        | 25             | 3     | 2576                 |
| Mid   | 992       | 1010     | 30192        | 25             | 3     | 1376                 |
| Far   | 392       | 454      | 13248        | 21             | 3     | 544                  |

Run `npx vitest run tests/integration/assets/furniture-gallery.test.ts -t "serving-trolley"` from the repository root. For the frame, start `npm run dev` and open `/models.html?model=furniture%2Fserving-trolley`. Select the example, Studio at 1.10, grid off, Perspective, and wait for a complete paint. The [pack notes](../../catalog/README.md) document the camera, supported guarantees and exclusions.

## Native Models review

![Serving trolley · Tea · native Babylon HD](context.jpg)

**Serving trolley · Tea** · 1,808 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
