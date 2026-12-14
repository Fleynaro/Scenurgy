# Wall coat rail

[Fittings](../README.md) · [Builder](index.ts) · [Construction and verification contract](../../catalog/README.md)

A wall-fixed plaque carries a row of individually addressable double hooks under an optional hat shelf.

![Gallery: Mudroom](view.jpg)

![Gallery: Railway](alternate.jpg)

## Construction and use

This provider owns **`furniture:make.coat-rail`** and yields `furniture:kind.coat-rail`. The builder expands dimensioned members in a right-handed metre frame (+Y up, +Z front). The nominal width, height and depth describe the main body; use the measured construction bounds for clearance. Allocate a back-plane wall support, not a floor footprint.

Default visible component families: `board`, `moulding`, `shelf`, `boss`, `hook`. Each repeated occurrence owns a separate surface slot. The nominal recipe has 34 part nodes, 28 static contact proxies, 2 support ports and 5 optional reference datums. These are not a simulation of articulated use or damage. See the [workshop](../../catalog/workshop.ts) for assembly, material assignment and contact policy.

### Editable examples

- **Mudroom**: Five paired hooks and a deep ledge.
- **Railway**: Dark seven-hook rail with antique fittings.
- **Entry**: Compact pale plaque with single pegs.

The images above are actual Gallery renders of the first two examples at near detail. The worker receives numeric assignments, never a preset label. Mix individual dimensions and finish controls; there is no seed-dependent branch.

### Controls

Values below are for **Mudroom**, not a forced palette. Distances are metres where indicated; unlabelled ratios and strengths are dimensionless. RGB values are packed sRGB8.

| Key        | Meaning                    | Gallery default | Domain             | Step  |
| ---------- | -------------------------- | --------------- | ------------------ | ----- |
| `lod`      | Geometry detail            | `near`          | near / mid / far   | n/a   |
| `width`    | Width (m)                  | `0.94`          | 0.65 to 1.32       | 0.01  |
| `height`   | Height (m)                 | `0.23`          | 0.16 to 0.33       | 0.01  |
| `depth`    | Depth (m)                  | `0.21`          | 0.14 to 0.3        | 0.01  |
| `rounding` | Edge easing                | `0.48`          | 0 to 1             | 0.01  |
| `wood`     | Frame stain                | `#976640`       | #000000 to #ffffff | 1     |
| `inset`    | Secondary stock            | `#ae804c`       | #000000 to #ffffff | 1     |
| `polish`   | Varnish gloss              | `0.14`          | 0 to 1             | 0.01  |
| `wear`     | Surface wear               | `0.58`          | 0 to 1             | 0.01  |
| `texture`  | Grain / weave contrast     | `0.5`           | 0 to 1             | 0.01  |
| `metal`    | Fittings                   | `#ad8549`       | #000000 to #ffffff | 1     |
| `hooks`    | Hooks                      | `5`             | 2 to 9             | 1     |
| `rise`     | Hook lift / height         | `0.26`          | 0.1 to 0.41        | 0.01  |
| `reach`    | Hook projection / depth    | `0.62`          | 0.34 to 0.81       | 0.01  |
| `second`   | Lower prong length / depth | `0.31`          | 0 to 0.43          | 0.01  |
| `shelf`    | Hat shelf depth / depth    | `0.97`          | 0 to 1             | 0.01  |
| `gauge`    | Wire radius (m)            | `0.009`         | 0.005 to 0.014     | 0.001 |
| `edge`     | End setback / width        | `0.11`          | 0.06 to 0.21       | 0.01  |

### Measured geometry

Actual default SDK buffers. Sweep peak includes all named examples, both endpoints, opposite alternating extremes and four non-preset combinations. Lower detail reuses the same ports and collider inventory. Small fittings may lose their optical hits when omitted.

| Level | Triangles | Vertices | Buffer bytes | Surface ranges | Draws | Sweep peak triangles |
| ----- | --------- | -------- | ------------ | -------------- | ----- | -------------------- |
| Near  | 1776      | 1640     | 50016        | 28             | 3     | 2736                 |
| Mid   | 992       | 1000     | 29952        | 28             | 3     | 1632                 |
| Far   | 436       | 522      | 15144        | 28             | 3     | 756                  |

Run `npx vitest run tests/integration/assets/furniture-gallery.test.ts -t "coat-rail"` from the repository root. For the frame, start `npm run dev` and open `/models.html?model=furniture%2Fcoat-rail`. Select the example, Studio at 1.10, grid off, Perspective, and wait for a complete paint. The [pack notes](../../catalog/README.md) document the camera, supported guarantees and exclusions.

## Native Models review

![Wall coat rail · Mudroom · native Babylon HD](context.jpg)

**Wall coat rail · Mudroom** · 1,776 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
