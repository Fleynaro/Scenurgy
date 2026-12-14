# Console table

[Tables](../README.md) · [Builder](index.ts) · [Construction and verification contract](../../catalog/README.md)

A narrow entry console pairs a bank of small drawers with a shaped lower gallery and slim posts.

![Gallery: Entry](view.jpg)

![Gallery: Rococo](alternate.jpg)

## Post-build interaction

Each front drawer has a separate **Open** target. The initial travel dial sets only the first drawer, not a shared motor.

The [standalone edition](../../world/README.md) and Models retain the required moving parts. The construction figures and stills on this page document the earlier static stock, not the interactive geometry or its cost.

## Construction and use

This provider owns **`furniture:make.console`** and yields `furniture:kind.console`. The builder expands dimensioned members in a right-handed metre frame (+Y up, +Z front). The nominal width, height and depth describe the main body; use the measured construction bounds for clearance. Place the base on Y = 0; no wall constraint is implied.

Default visible component families: `leg`, `shelf`, `rail`, `back`, `cheek`, `panel`, `liner`, `lip`, `top`, `drawer`, `bottom`, `boss`, `handle`. Each repeated occurrence owns a separate surface slot. The static v1 recipe has 39 part nodes, 17 static contact proxies, 4 support ports and 1 optional reference datums. These are not a simulation of articulated use or damage. See the [workshop](../../catalog/workshop.ts) for assembly, material assignment and contact policy.

### Editable examples

- **Entry**: Long slim legs, pale inlay and bronze pulls.
- **Rococo**: Three delicate drawer fronts and gilded knobs.
- **Shaker**: Plain open shelf and a single wide drawer.

The images above are actual Gallery renders of the first two examples at near detail. The worker receives numeric assignments, never a preset label. Mix individual dimensions and finish controls; there is no seed-dependent branch.

### Controls

Values below are for **Entry**, not a forced palette. Distances are metres where indicated; unlabelled ratios and strengths are dimensionless. RGB values are packed sRGB8.

| Key            | Meaning                | Gallery default | Domain             | Step |
| -------------- | ---------------------- | --------------- | ------------------ | ---- |
| `lod`          | Geometry detail        | `near`          | near / mid / far   | n/a  |
| `width`        | Width (m)              | `1.21`          | 0.84 to 1.7        | 0.01 |
| `height`       | Height (m)             | `0.85`          | 0.59 to 1.19       | 0.01 |
| `depth`        | Depth (m)              | `0.36`          | 0.25 to 0.51       | 0.01 |
| `rounding`     | Edge easing            | `0.48`          | 0 to 1             | 0.01 |
| `wood`         | Frame stain            | `#60342a`       | #000000 to #ffffff | 1    |
| `inset`        | Secondary stock        | `#91503b`       | #000000 to #ffffff | 1    |
| `polish`       | Varnish gloss          | `0.78`          | 0 to 1             | 0.01 |
| `wear`         | Surface wear           | `0.05`          | 0 to 1             | 0.01 |
| `texture`      | Grain / weave contrast | `0.5`           | 0 to 1             | 0.01 |
| `turn`         | Lathe bead relief      | `0.48`          | 0 to 1             | 0.01 |
| `taper`        | Foot taper             | `0.38`          | 0 to 1             | 0.01 |
| `gauge`        | Support gauge          | `1`             | 0.65 to 1.35       | 0.01 |
| `metal`        | Fittings               | `#ad8549`       | #000000 to #ffffff | 1    |
| `drawers`      | Front drawers          | `2`             | 1 to 5             | 1    |
| `open`         | First drawer travel    | `0.16`          | 0 to 0.72          | 0.01 |
| `lip`          | Back lip / height      | `0.07`          | 0 to 0.16          | 0.01 |
| `lift`         | Lower tier / height    | `0.24`          | 0.13 to 0.42       | 0.01 |
| `drawerHeight` | Drawer bank / height   | `0.19`          | 0.12 to 0.29       | 0.01 |
| `handle`       | Handle length / front  | `0.26`          | 0 to 0.51          | 0.01 |

### Measured geometry

Actual default SDK buffers. Sweep peak includes all named examples, both endpoints, opposite alternating extremes and four non-preset combinations. Lower detail reuses the same ports and collider inventory. Small fittings may lose their optical hits when omitted.

| Level | Triangles | Vertices | Buffer bytes | Surface ranges | Draws | Sweep peak triangles |
| ----- | --------- | -------- | ------------ | -------------- | ----- | -------------------- |
| Near  | 4128      | 2834     | 92784        | 25             | 3     | 5712                 |
| Mid   | 1408      | 1154     | 36144        | 25             | 3     | 2080                 |
| Far   | 220       | 384      | 10536        | 17             | 2     | 256                  |

Run `npx vitest run tests/integration/assets/furniture-gallery.test.ts -t "console"` from the repository root. For the frame, start `npm run dev` and open `/models.html?model=furniture%2Fconsole`. Select the example, Studio at 1.10, grid off, Perspective, and wait for a complete paint. The [pack notes](../../catalog/README.md) document the camera, supported guarantees and exclusions.

## Native Models review

![Console table · Entry · native Babylon HD](context.jpg)

**Console table · Entry** · 4,128 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
