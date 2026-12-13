# Wine rack

[Storage](../README.md) · [Builder](index.ts) · [Construction and verification contract](../../catalog/README.md)

Paired combs with raised bottle cradles connect front and rear rails in a freestanding cellar rack.

![Gallery: Cellar](view.jpg)

![Gallery: Dining](alternate.jpg)

## Construction and use

This provider owns **`furniture:make.wine-rack`** and yields `furniture:kind.wine-rack`. The builder expands dimensioned members in a right-handed metre frame (+Y up, +Z front). The nominal width, height and depth describe the main body; use the measured construction bounds for clearance. Place the base on Y = 0; no wall constraint is implied.

Default visible component families: `cheek`, `top`, `rail`, `separator`. Each repeated occurrence owns a separate surface slot. The nominal recipe has 58 part nodes, 13 static contact proxies, 2 support ports and 5 optional reference datums. These are not a simulation of articulated use or damage. See the [workshop](../../catalog/workshop.ts) for assembly, material assignment and contact policy.

### Editable examples

- **Cellar**: Five by five open comb rack with brass pegs.
- **Dining**: Small walnut twelve-bottle display.
- **Wall unit**: Tall blackened stock with dense raised slots.

The images above are actual Gallery renders of the first two examples at near detail. The worker receives numeric assignments, never a preset label. Mix individual dimensions and finish controls; there is no seed-dependent branch.

### Controls

Values below are for **Cellar**, not a forced palette. Distances are metres where indicated; unlabelled ratios and strengths are dimensionless. RGB values are packed sRGB8.

| Key          | Meaning                | Gallery default | Domain             | Step  |
| ------------ | ---------------------- | --------------- | ------------------ | ----- |
| `lod`        | Geometry detail        | `near`          | near / mid / far   | n/a   |
| `width`      | Width (m)              | `0.82`          | 0.57 to 1.15       | 0.01  |
| `height`     | Height (m)             | `0.87`          | 0.6 to 1.22        | 0.01  |
| `depth`      | Depth (m)              | `0.35`          | 0.24 to 0.49       | 0.01  |
| `rounding`   | Edge easing            | `0.48`          | 0 to 1             | 0.01  |
| `wood`       | Frame stain            | `#976640`       | #000000 to #ffffff | 1     |
| `inset`      | Secondary stock        | `#ae804c`       | #000000 to #ffffff | 1     |
| `polish`     | Varnish gloss          | `0.14`          | 0 to 1             | 0.01  |
| `wear`       | Surface wear           | `0.58`          | 0 to 1             | 0.01  |
| `texture`    | Grain / weave contrast | `0.5`           | 0 to 1             | 0.01  |
| `metal`      | Fittings               | `#ad8549`       | #000000 to #ffffff | 1     |
| `rows`       | Bottle levels          | `5`             | 2 to 7             | 1     |
| `columns`    | Bays per level         | `5`             | 2 to 8             | 1     |
| `heightStop` | Separator rise / pitch | `0.24`          | 0.12 to 0.4        | 0.01  |
| `diameter`   | Peg diameter / pitch   | `0.17`          | 0.1 to 0.24        | 0.01  |
| `stock`      | Frame stock (m)        | `0.034`         | 0.02 to 0.05       | 0.002 |
| `lift`       | Bottom rail / height   | `0.12`          | 0.09 to 0.23       | 0.01  |
| `insetRail`  | Rail setback / depth   | `0.19`          | 0.12 to 0.3        | 0.01  |

### Measured geometry

Actual default SDK buffers. Sweep peak includes all named examples, both endpoints, opposite alternating extremes and four non-preset combinations. Lower detail reuses the same ports and collider inventory. Small fittings may lose their optical hits when omitted.

| Level | Triangles | Vertices | Buffer bytes | Surface ranges | Draws | Sweep peak triangles |
| ----- | --------- | -------- | ------------ | -------------- | ----- | -------------------- |
| Near  | 4416      | 3690     | 115056       | 53             | 3     | 7968                 |
| Mid   | 2112      | 2010     | 60912        | 53             | 3     | 4224                 |
| Far   | 156       | 312      | 8424         | 13             | 2     | 204                  |

Run `npx vitest run tests/integration/assets/furniture-gallery.test.ts -t "wine-rack"` from the repository root. For the frame, start `npm run dev` and open `/models.html?model=furniture%2Fwine-rack`. Select the example, Studio at 1.10, grid off, Perspective, and wait for a complete paint. The [pack notes](../../catalog/README.md) document the camera, supported guarantees and exclusions.

## Native Models review

![Wine rack · Cellar · native Babylon HD](context.jpg)

**Wine rack · Cellar** · 4,416 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
