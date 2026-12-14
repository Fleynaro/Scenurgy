# Dressing table

[Tables](../README.md) · [Builder](index.ts) · [Construction and verification contract](../../catalog/README.md)

A raised silvered mirror with side columns stands over a make-up ledge and an independently opening drawer bank.

![Gallery: Vanity](view.jpg)

![Gallery: Salon](alternate.jpg)

## Post-build interaction

Only the middle tray takes the initial travel. Operate any tray separately; the silvered glass, frame and posts stay stationary.

The [standalone edition](../../world/README.md) and Models retain the required moving parts. The construction figures and stills on this page document the earlier static stock, not the interactive geometry or its cost.

## Construction and use

This provider owns **`furniture:make.dressing-table`** and yields `furniture:kind.dressing-table`. The builder expands dimensioned members in a right-handed metre frame (+Y up, +Z front). The nominal width, height and depth describe the main body; use the measured construction bounds for clearance. Place the base on Y = 0; no wall constraint is implied.

Default visible component families: `leg`, `rail`, `back`, `cheek`, `panel`, `liner`, `shelf`, `stile`, `top`, `drawer`, `bottom`, `column`, `knob`, `boss`, `mirror`. Each repeated occurrence owns a separate surface slot. The static v1 recipe has 48 part nodes, 24 static contact proxies, 4 support ports and 1 optional reference datums. These are not a simulation of articulated use or damage. See the [workshop](../../catalog/workshop.ts) for assembly, material assignment and contact policy.

### Editable examples

- **Vanity**: Three pulls and a high lacquered frame.
- **Salon**: Gilt knobs, turned legs and a broad silvered panel.
- **Boudoir**: Narrow dressing shelf and single drawer.

The images above are actual Gallery renders of the first two examples at near detail. The worker receives numeric assignments, never a preset label. Mix individual dimensions and finish controls; there is no seed-dependent branch.

### Controls

Values below are for **Vanity**, not a forced palette. Distances are metres where indicated; unlabelled ratios and strengths are dimensionless. RGB values are packed sRGB8.

| Key           | Meaning                | Gallery default | Domain             | Step  |
| ------------- | ---------------------- | --------------- | ------------------ | ----- |
| `lod`         | Geometry detail        | `near`          | near / mid / far   | n/a   |
| `width`       | Width (m)              | `1.13`          | 0.79 to 1.59       | 0.01  |
| `height`      | Height (m)             | `1.57`          | 1.09 to 2.2        | 0.01  |
| `depth`       | Depth (m)              | `0.52`          | 0.36 to 0.73       | 0.01  |
| `rounding`    | Edge easing            | `0.48`          | 0 to 1             | 0.01  |
| `wood`        | Frame stain            | `#60342a`       | #000000 to #ffffff | 1     |
| `inset`       | Secondary stock        | `#91503b`       | #000000 to #ffffff | 1     |
| `polish`      | Varnish gloss          | `0.78`          | 0 to 1             | 0.01  |
| `wear`        | Surface wear           | `0.05`          | 0 to 1             | 0.01  |
| `texture`     | Grain / weave contrast | `0.5`           | 0 to 1             | 0.01  |
| `metal`       | Fittings               | `#ad8549`       | #000000 to #ffffff | 1     |
| `turn`        | Lathe bead relief      | `0.48`          | 0 to 1             | 0.01  |
| `taper`       | Foot taper             | `0.38`          | 0 to 1             | 0.01  |
| `gauge`       | Support gauge          | `1`             | 0.65 to 1.35       | 0.01  |
| `glass`       | Silvered mirror        | `#b9d3dc`       | #000000 to #ffffff | 1     |
| `mirrorWidth` | Mirror / width         | `0.66`          | 0.43 to 0.86       | 0.01  |
| `lift`        | Desktop / height       | `0.49`          | 0.39 to 0.57       | 0.01  |
| `drawers`     | Drawers                | `3`             | 1 to 6             | 1     |
| `open`        | Centre drawer travel   | `0.18`          | 0 to 0.7           | 0.01  |
| `frame`       | Mirror frame / width   | `0.038`         | 0.02 to 0.055      | 0.001 |
| `ledge`       | Mirror ledge / depth   | `0.3`           | 0.12 to 0.44       | 0.01  |

### Measured geometry

Actual default SDK buffers. Sweep peak includes all named examples, both endpoints, opposite alternating extremes and four non-preset combinations. Lower detail reuses the same ports and collider inventory. Small fittings may lose their optical hits when omitted.

| Level | Triangles | Vertices | Buffer bytes | Surface ranges | Draws | Sweep peak triangles |
| ----- | --------- | -------- | ------------ | -------------- | ----- | -------------------- |
| Near  | 6672      | 4336     | 144096       | 32             | 4     | 8544                 |
| Mid   | 2048      | 1600     | 50688        | 32             | 4     | 2624                 |
| Far   | 312       | 540      | 14832        | 24             | 3     | 348                  |

Run `npx vitest run tests/integration/assets/furniture-gallery.test.ts -t "dressing-table"` from the repository root. For the frame, start `npm run dev` and open `/models.html?model=furniture%2Fdressing-table`. Select the example, Studio at 1.10, grid off, Perspective, and wait for a complete paint. The [pack notes](../../catalog/README.md) document the camera, supported guarantees and exclusions.

## Native Models review

![Dressing table · Vanity · native Babylon HD](context.jpg)

**Dressing table · Vanity** · 6,672 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
