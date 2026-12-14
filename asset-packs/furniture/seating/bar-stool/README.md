# Bar stool

[Seating](../README.md) · [Builder](index.ts) · [Construction and verification contract](../../catalog/README.md)

A raised round seat, turned central pedestal, continuous foot hoop and dished plinth.

![Gallery: Cafe](view.jpg)

![Gallery: Counter](alternate.jpg)

## Construction and use

This provider owns **`furniture:make.bar-stool`** and yields `furniture:kind.bar-stool`. The builder expands dimensioned members in a right-handed metre frame (+Y up, +Z front). The nominal width, height and depth describe the main body; use the measured construction bounds for clearance. Place the base on Y = 0; no wall constraint is implied.

Default visible component families: `plinth`, `rail`, `spoke`, `column`, `plate`, `seat`, `welt`. Each repeated occurrence owns a separate surface slot. The nominal recipe has 34 part nodes, 25 static contact proxies, 1 support ports and 1 optional reference datums. These are not a simulation of articulated use or damage. See the [workshop](../../catalog/workshop.ts) for assembly, material assignment and contact policy.

### Editable examples

- **Cafe**: Upholstered perch and brass footrest.
- **Counter**: Short polished stem and massive base.
- **Saloon**: High leather-coloured saddle on turned timber.

The images above are actual Gallery renders of the first two examples at near detail. The worker receives numeric assignments, never a preset label. Mix individual dimensions and finish controls; there is no seed-dependent branch.

### Controls

Values below are for **Cafe**, not a forced palette. Distances are metres where indicated; unlabelled ratios and strengths are dimensionless. RGB values are packed sRGB8.

| Key         | Meaning                 | Gallery default | Domain             | Step  |
| ----------- | ----------------------- | --------------- | ------------------ | ----- |
| `lod`       | Geometry detail         | `near`          | near / mid / far   | n/a   |
| `width`     | Width (m)               | `0.44`          | 0.3 to 0.62        | 0.01  |
| `height`    | Height (m)              | `0.8`           | 0.56 to 1.12       | 0.01  |
| `depth`     | Depth (m)               | `0.44`          | 0.3 to 0.62        | 0.01  |
| `rounding`  | Edge easing             | `0.48`          | 0 to 1             | 0.01  |
| `wood`      | Frame stain             | `#402322`       | #000000 to #ffffff | 1     |
| `inset`     | Secondary stock         | `#bc7950`       | #000000 to #ffffff | 1     |
| `polish`    | Varnish gloss           | `0.43`          | 0 to 1             | 0.01  |
| `wear`      | Surface wear            | `0.1`           | 0 to 1             | 0.01  |
| `texture`   | Grain / weave contrast  | `0.5`           | 0 to 1             | 0.01  |
| `fabric`    | Upholstery              | `#772e31`       | #000000 to #ffffff | 1     |
| `trim`      | Contrasting textile     | `#e4cdaa`       | #000000 to #ffffff | 1     |
| `metal`     | Fittings                | `#ad8549`       | #000000 to #ffffff | 1     |
| `turn`      | Lathe bead relief       | `0.77`          | 0 to 1             | 0.01  |
| `taper`     | Foot taper              | `0.38`          | 0 to 1             | 0.01  |
| `gauge`     | Support gauge           | `1`             | 0.65 to 1.35       | 0.01  |
| `base`      | Plinth diameter / width | `0.9`           | 0.6 to 1.18        | 0.01  |
| `hoop`      | Hoop diameter / width   | `0.82`          | 0.64 to 1.05       | 0.01  |
| `step`      | Hoop height / height    | `0.32`          | 0.2 to 0.58        | 0.01  |
| `thickness` | Cushion height / height | `0.085`         | 0.04 to 0.16       | 0.005 |
| `braces`    | Spokes                  | `3`             | 2 to 6             | 1     |

### Measured geometry

Actual default SDK buffers. Sweep peak includes all named examples, both endpoints, opposite alternating extremes and four non-preset combinations. Lower detail reuses the same ports and collider inventory. Small fittings may lose their optical hits when omitted.

| Level | Triangles | Vertices | Buffer bytes | Surface ranges | Draws | Sweep peak triangles |
| ----- | --------- | -------- | ------------ | -------------- | ----- | -------------------- |
| Near  | 1984      | 1876     | 56928        | 26             | 5     | 2128                 |
| Mid   | 1056      | 1076     | 32160        | 26             | 5     | 1152                 |
| Far   | 460       | 520      | 15240        | 25             | 4     | 508                  |

Run `npx vitest run tests/integration/assets/furniture-gallery.test.ts -t "bar-stool"` from the repository root. For the frame, start `npm run dev` and open `/models.html?model=furniture%2Fbar-stool`. Select the example, Studio at 1.10, grid off, Perspective, and wait for a complete paint. The [pack notes](../../catalog/README.md) document the camera, supported guarantees and exclusions.

## Native Models review

![Bar stool · Cafe · native Babylon HD](context.jpg)

**Bar stool · Cafe** · 1,984 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
