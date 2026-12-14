# Filing cabinet

[Storage](../README.md) · [Builder](index.ts) · [Construction and verification contract](../../catalog/README.md)

Stacked steel drawers carry card-holder frames, individual pulls and a top-edge lock boss.

![Gallery: Records](view.jpg)

![Gallery: Archive](alternate.jpg)

## Construction and use

This provider owns **`furniture:make.filing-cabinet`** and yields `furniture:kind.filing-cabinet`. The builder expands dimensioned members in a right-handed metre frame (+Y up, +Z front). The nominal width, height and depth describe the main body; use the measured construction bounds for clearance. Place the base on Y = 0; no wall constraint is implied.

Default visible component families: `cheek`, `back`, `base`, `plinth`, `drawer`, `liner`, `bottom`, `boss`, `handle`, `lock`, `top`, `label`, `holder`. Each repeated occurrence owns a separate surface slot. The nominal recipe has 49 part nodes, 14 static contact proxies, 1 support ports and 4 optional reference datums. These are not a simulation of articulated use or damage. See the [workshop](../../catalog/workshop.ts) for assembly, material assignment and contact policy.

### Editable examples

- **Records**: Four brushed-steel drawers and small card slots.
- **Archive**: Green lacquer and a wide central drawer pulled out.
- **Compact**: Short two-drawer office pedestal.

The images above are actual Gallery renders of the first two examples at near detail. The worker receives numeric assignments, never a preset label. Mix individual dimensions and finish controls; there is no seed-dependent branch.

### Controls

Values below are for **Records**, not a forced palette. Distances are metres where indicated; unlabelled ratios and strengths are dimensionless. RGB values are packed sRGB8.

| Key         | Meaning                    | Gallery default | Domain             | Step  |
| ----------- | -------------------------- | --------------- | ------------------ | ----- |
| `lod`       | Geometry detail            | `near`          | near / mid / far   | n/a   |
| `width`     | Width (m)                  | `0.49`          | 0.34 to 0.69       | 0.01  |
| `height`    | Height (m)                 | `1.32`          | 0.92 to 1.85       | 0.01  |
| `depth`     | Depth (m)                  | `0.63`          | 0.44 to 0.89       | 0.01  |
| `rounding`  | Edge easing                | `0.48`          | 0 to 1             | 0.01  |
| `wood`      | Frame stain                | `#46433c`       | #000000 to #ffffff | 1     |
| `inset`     | Secondary stock            | `#80817a`       | #000000 to #ffffff | 1     |
| `polish`    | Varnish gloss              | `0.43`          | 0 to 1             | 0.01  |
| `wear`      | Surface wear               | `0.1`           | 0 to 1             | 0.01  |
| `texture`   | Grain / weave contrast     | `0.5`           | 0 to 1             | 0.01  |
| `metal`     | Fittings                   | `#656a6a`       | #000000 to #ffffff | 1     |
| `rows`      | File drawers               | `4`             | 2 to 6             | 1     |
| `travel`    | Selected drawer travel     | `0.17`          | 0 to 0.72          | 0.01  |
| `target`    | Drawer from top (fraction) | `0`             | 0 to 1             | 0.01  |
| `holder`    | Label frame / width        | `0.33`          | 0.16 to 0.55       | 0.01  |
| `pullWidth` | Handle / width             | `0.32`          | 0.16 to 0.58       | 0.01  |
| `base`      | Plinth / height            | `0.06`          | 0.04 to 0.13       | 0.01  |
| `stock`     | Case gauge (m)             | `0.019`         | 0.012 to 0.028     | 0.001 |

### Measured geometry

Actual default SDK buffers. Sweep peak includes all named examples, both endpoints, opposite alternating extremes and four non-preset combinations. Lower detail reuses the same ports and collider inventory. Small fittings may lose their optical hits when omitted.

| Level | Triangles | Vertices | Buffer bytes | Surface ranges | Draws | Sweep peak triangles |
| ----- | --------- | -------- | ------------ | -------------- | ----- | -------------------- |
| Near  | 4128      | 3086     | 98832        | 35             | 3     | 5208                 |
| Mid   | 1568      | 1342     | 41616        | 31             | 3     | 2016                 |
| Far   | 168       | 336      | 9072         | 14             | 2     | 192                  |

Run `npx vitest run tests/integration/assets/furniture-gallery.test.ts -t "filing-cabinet"` from the repository root. For the frame, start `npm run dev` and open `/models.html?model=furniture%2Ffiling-cabinet`. Select the example, Studio at 1.10, grid off, Perspective, and wait for a complete paint. The [pack notes](../../catalog/README.md) document the camera, supported guarantees and exclusions.

## Native Models review

![Filing cabinet · Records · native Babylon HD](context.jpg)

**Filing cabinet · Records** · 4,128 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
