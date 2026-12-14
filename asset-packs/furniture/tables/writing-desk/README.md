# Writing desk

[Tables](../README.md) · [Builder](index.ts) · [Construction and verification contract](../../catalog/README.md)

A kneehole pedestal fixes an independently fitted drawer bank beneath a leather-tone writing insert.

![Gallery: Study](view.jpg)

![Gallery: Bureau](alternate.jpg)

## Post-build interaction

Slide a pedestal drawer independently on the selected bank. Closed trays retain their sides and bottom under the desktop.

The [standalone edition](../../world/README.md) and Models retain the required moving parts. The construction figures and stills on this page document the earlier static stock, not the interactive geometry or its cost.

## Construction and use

This provider owns **`furniture:make.writing-desk`** and yields `furniture:kind.writing-desk`. The builder expands dimensioned members in a right-handed metre frame (+Y up, +Z front). The nominal width, height and depth describe the main body; use the measured construction bounds for clearance. Place the base on Y = 0; no wall constraint is implied.

Default visible component families: `top`, `leg`, `cheek`, `plinth`, `panel`, `liner`, `back`, `drawer`, `bottom`, `boss`, `handle`, `inlay`, `blotter`. Each repeated occurrence owns a separate surface slot. The static v1 recipe has 42 part nodes, 16 static contact proxies, 4 support ports and 1 optional reference datums. These are not a simulation of articulated use or damage. See the [workshop](../../catalog/workshop.ts) for assembly, material assignment and contact policy.

### Editable examples

- **Study**: Walnut with a stitched green writing panel.
- **Bureau**: Wide burgundy inset, four drawers on the left.
- **Office**: Simple two-drawer desk with a short return.

The images above are actual Gallery renders of the first two examples at near detail. The worker receives numeric assignments, never a preset label. Mix individual dimensions and finish controls; there is no seed-dependent branch.

### Controls

Values below are for **Study**, not a forced palette. Distances are metres where indicated; unlabelled ratios and strengths are dimensionless. RGB values are packed sRGB8.

| Key        | Meaning                      | Gallery default | Domain             | Step |
| ---------- | ---------------------------- | --------------- | ------------------ | ---- |
| `lod`      | Geometry detail              | `near`          | near / mid / far   | n/a  |
| `width`    | Width (m)                    | `1.43`          | 1 to 2.01          | 0.01 |
| `height`   | Height (m)                   | `0.76`          | 0.53 to 1.07       | 0.01 |
| `depth`    | Depth (m)                    | `0.69`          | 0.48 to 0.97       | 0.01 |
| `rounding` | Edge easing                  | `0.48`          | 0 to 1             | 0.01 |
| `wood`     | Frame stain                  | `#60342a`       | #000000 to #ffffff | 1    |
| `inset`    | Secondary stock              | `#91503b`       | #000000 to #ffffff | 1    |
| `polish`   | Varnish gloss                | `0.78`          | 0 to 1             | 0.01 |
| `wear`     | Surface wear                 | `0.05`          | 0 to 1             | 0.01 |
| `texture`  | Grain / weave contrast       | `0.5`           | 0 to 1             | 0.01 |
| `turn`     | Lathe bead relief            | `0.48`          | 0 to 1             | 0.01 |
| `taper`    | Foot taper                   | `0.38`          | 0 to 1             | 0.01 |
| `gauge`    | Support gauge                | `1`             | 0.65 to 1.35       | 0.01 |
| `fabric`   | Upholstery                   | `#234f40`       | #000000 to #ffffff | 1    |
| `trim`     | Contrasting textile          | `#b49b55`       | #000000 to #ffffff | 1    |
| `metal`    | Fittings                     | `#ad8549`       | #000000 to #ffffff | 1    |
| `bank`     | Drawer width / width         | `0.3`           | 0.21 to 0.4        | 0.01 |
| `sideBank` | Bank side: left 0, right 1   | `1`             | 0 to 1             | 1    |
| `drawers`  | Drawers                      | `3`             | 2 to 6             | 1    |
| `open`     | Top drawer travel            | `0.18`          | 0 to 0.74          | 0.01 |
| `pad`      | Blotter width / writing area | `0.8`           | 0.42 to 0.93       | 0.01 |
| `modesty`  | Back panel / height          | `0.42`          | 0.15 to 0.7        | 0.01 |

### Measured geometry

Actual default SDK buffers. Sweep peak includes all named examples, both endpoints, opposite alternating extremes and four non-preset combinations. Lower detail reuses the same ports and collider inventory. Small fittings may lose their optical hits when omitted.

| Level | Triangles | Vertices | Buffer bytes | Surface ranges | Draws | Sweep peak triangles |
| ----- | --------- | -------- | ------------ | -------------- | ----- | -------------------- |
| Near  | 4176      | 2952     | 95904        | 28             | 5     | 5760                 |
| Mid   | 1504      | 1256     | 39168        | 28             | 5     | 2176                 |
| Far   | 200       | 372      | 10128        | 16             | 4     | 236                  |

Run `npx vitest run tests/integration/assets/furniture-gallery.test.ts -t "writing-desk"` from the repository root. For the frame, start `npm run dev` and open `/models.html?model=furniture%2Fwriting-desk`. Select the example, Studio at 1.10, grid off, Perspective, and wait for a complete paint. The [pack notes](../../catalog/README.md) document the camera, supported guarantees and exclusions.

## Native Models review

![Writing desk · Study · native Babylon HD](context.jpg)

**Writing desk · Study** · 4,176 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
