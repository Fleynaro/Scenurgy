# Wingback armchair

[Seating](../README.md) · [Builder](index.ts) · [Construction and verification contract](../../catalog/README.md)

Sloping ear wings enclose a high quilted back above padded arms and turned feet.

![Gallery: Library velvet](view.jpg)

![Gallery: Palace](alternate.jpg)

## Construction and use

This provider owns **`furniture:make.armchair`** and yields `furniture:kind.armchair`. The builder expands dimensioned members in a right-handed metre frame (+Y up, +Z front). The nominal width, height and depth describe the main body; use the measured construction bounds for clearance. Place the base on Y = 0; no wall constraint is implied.

Default visible component families: `leg`, `rail`, `base`, `back`, `arm`, `wing`, `seat`, `button`. Each repeated occurrence owns a separate surface slot. The nominal recipe has 35 part nodes, 12 static contact proxies, 4 support ports and 1 optional reference datums. These are not a simulation of articulated use or damage. See the [workshop](../../catalog/workshop.ts) for assembly, material assignment and contact policy.

### Editable examples

- **Library velvet**: Tall ears, warm brass and a contrast seat.
- **Palace**: Deep red velvet, lifted wings and gilded tack.
- **Reading nook**: Low soft linen and plain pale legs.

The images above are actual Gallery renders of the first two examples at near detail. The worker receives numeric assignments, never a preset label. Mix individual dimensions and finish controls; there is no seed-dependent branch.

### Controls

Values below are for **Library velvet**, not a forced palette. Distances are metres where indicated; unlabelled ratios and strengths are dimensionless. RGB values are packed sRGB8.

| Key        | Meaning                | Gallery default | Domain             | Step |
| ---------- | ---------------------- | --------------- | ------------------ | ---- |
| `lod`      | Geometry detail        | `near`          | near / mid / far   | n/a  |
| `width`    | Width (m)              | `0.84`          | 0.58 to 1.18       | 0.01 |
| `height`   | Height (m)             | `1.12`          | 0.78 to 1.57       | 0.01 |
| `depth`    | Depth (m)              | `0.8`           | 0.56 to 1.12       | 0.01 |
| `rounding` | Edge easing            | `0.48`          | 0 to 1             | 0.01 |
| `wood`     | Frame stain            | `#884a2d`       | #000000 to #ffffff | 1    |
| `inset`    | Secondary stock        | `#bc7950`       | #000000 to #ffffff | 1    |
| `polish`   | Varnish gloss          | `0.43`          | 0 to 1             | 0.01 |
| `wear`     | Surface wear           | `0.1`           | 0 to 1             | 0.01 |
| `texture`  | Grain / weave contrast | `0.5`           | 0 to 1             | 0.01 |
| `turn`     | Lathe bead relief      | `0.48`          | 0 to 1             | 0.01 |
| `taper`    | Foot taper             | `0.38`          | 0 to 1             | 0.01 |
| `gauge`    | Support gauge          | `1`             | 0.65 to 1.35       | 0.01 |
| `fabric`   | Upholstery             | `#396165`       | #000000 to #ffffff | 1    |
| `trim`     | Contrasting textile    | `#e4cdaa`       | #000000 to #ffffff | 1    |
| `metal`    | Fittings               | `#ad8549`       | #000000 to #ffffff | 1    |
| `wing`     | Ear projection / depth | `0.32`          | 0.08 to 0.48       | 0.01 |
| `buttons`  | Buttons per row        | `5`             | 0 to 8             | 1    |
| `arms`     | Arm width / width      | `0.15`          | 0.08 to 0.21       | 0.01 |
| `loft`     | Cushion roll-off       | `0.29`          | 0.08 to 0.62       | 0.01 |
| `rear`     | Back thickness / depth | `0.18`          | 0.12 to 0.28       | 0.01 |
| `foot`     | Foot height / height   | `0.17`          | 0.08 to 0.27       | 0.01 |

### Measured geometry

Actual default SDK buffers. Sweep peak includes all named examples, both endpoints, opposite alternating extremes and four non-preset combinations. Lower detail reuses the same ports and collider inventory. Small fittings may lose their optical hits when omitted.

| Level | Triangles | Vertices | Buffer bytes | Surface ranges | Draws | Sweep peak triangles |
| ----- | --------- | -------- | ------------ | -------------- | ----- | -------------------- |
| Near  | 3168      | 2324     | 74784        | 26             | 5     | 3600                 |
| Mid   | 768       | 600      | 19008        | 12             | 4     | 768                  |
| Far   | 160       | 264      | 7296         | 12             | 4     | 160                  |

Run `npx vitest run tests/integration/assets/furniture-gallery.test.ts -t "armchair"` from the repository root. For the frame, start `npm run dev` and open `/models.html?model=furniture%2Farmchair`. Select the example, Studio at 1.10, grid off, Perspective, and wait for a complete paint. The [pack notes](../../catalog/README.md) document the camera, supported guarantees and exclusions.

## Native Models review

![Wingback armchair · Library velvet · native Babylon HD](context.jpg)

**Wingback armchair · Library velvet** · 3,168 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
