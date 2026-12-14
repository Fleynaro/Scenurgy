# Lectern

[Tables](../README.md) · [Builder](index.ts) · [Construction and verification contract](../../catalog/README.md)

An inclined book cradle with raised stops crowns a fluted column, solid plinth and projecting cornice.

![Gallery: Pulpit](view.jpg)

![Gallery: Chapel](alternate.jpg)

## Construction and use

This provider owns **`furniture:make.lectern`** and yields `furniture:kind.lectern`. The builder expands dimensioned members in a right-handed metre frame (+Y up, +Z front). The nominal width, height and depth describe the main body; use the measured construction bounds for clearance. Place the base on Y = 0; no wall constraint is implied.

Default visible component families: `plinth`, `column`, `support`, `tray`, `flute`, `capital`, `lip`, `band`. Each repeated occurrence owns a separate surface slot. The nominal recipe has 28 part nodes, 7 static contact proxies, 1 support ports and 1 optional reference datums. These are not a simulation of articulated use or damage. See the [workshop](../../catalog/workshop.ts) for assembly, material assignment and contact policy.

### Editable examples

- **Pulpit**: Reeded shaft and stepped walnut pedestal.
- **Chapel**: Broad book rest and carved bare oak stem.
- **Conference**: Plain dark lectern and silver collar.

The images above are actual Gallery renders of the first two examples at near detail. The worker receives numeric assignments, never a preset label. Mix individual dimensions and finish controls; there is no seed-dependent branch.

### Controls

Values below are for **Pulpit**, not a forced palette. Distances are metres where indicated; unlabelled ratios and strengths are dimensionless. RGB values are packed sRGB8.

| Key        | Meaning                  | Gallery default | Domain             | Step  |
| ---------- | ------------------------ | --------------- | ------------------ | ----- |
| `lod`      | Geometry detail          | `near`          | near / mid / far   | n/a   |
| `width`    | Width (m)                | `0.66`          | 0.46 to 0.93       | 0.01  |
| `height`   | Height (m)               | `1.17`          | 0.81 to 1.64       | 0.01  |
| `depth`    | Depth (m)                | `0.52`          | 0.36 to 0.73       | 0.01  |
| `rounding` | Edge easing              | `0.48`          | 0 to 1             | 0.01  |
| `wood`     | Frame stain              | `#60342a`       | #000000 to #ffffff | 1     |
| `inset`    | Secondary stock          | `#91503b`       | #000000 to #ffffff | 1     |
| `polish`   | Varnish gloss            | `0.78`          | 0 to 1             | 0.01  |
| `wear`     | Surface wear             | `0.05`          | 0 to 1             | 0.01  |
| `texture`  | Grain / weave contrast   | `0.5`           | 0 to 1             | 0.01  |
| `metal`    | Fittings                 | `#ad8549`       | #000000 to #ffffff | 1     |
| `turn`     | Lathe bead relief        | `0.12`          | 0 to 1             | 0.01  |
| `taper`    | Foot taper               | `0.38`          | 0 to 1             | 0.01  |
| `gauge`    | Support gauge            | `1`             | 0.65 to 1.35       | 0.01  |
| `angle`    | Reading slope (degrees)  | `22`            | 8 to 43            | 1     |
| `base`     | Footprint / width        | `0.74`          | 0.53 to 1          | 0.01  |
| `flutes`   | Vertical reeds           | `10`            | 0 to 16            | 1     |
| `sill`     | Page stop height / depth | `0.073`         | 0.03 to 0.11       | 0.001 |
| `lip`      | Tray thickness / depth   | `0.054`         | 0.034 to 0.086     | 0.002 |
| `ring`     | Metal collar / height    | `0.034`         | 0 to 0.08          | 0.002 |

### Measured geometry

Actual default SDK buffers. Sweep peak includes all named examples, both endpoints, opposite alternating extremes and four non-preset combinations. Lower detail reuses the same ports and collider inventory. Small fittings may lose their optical hits when omitted.

| Level | Triangles | Vertices | Buffer bytes | Surface ranges | Draws | Sweep peak triangles |
| ----- | --------- | -------- | ------------ | -------------- | ----- | -------------------- |
| Near  | 2528      | 1926     | 61392        | 19             | 3     | 2816                 |
| Mid   | 960       | 870      | 26640        | 19             | 3     | 1152                 |
| Far   | 104       | 178      | 4896         | 7              | 2     | 104                  |

Run `npx vitest run tests/integration/assets/furniture-gallery.test.ts -t "lectern"` from the repository root. For the frame, start `npm run dev` and open `/models.html?model=furniture%2Flectern`. Select the example, Studio at 1.10, grid off, Perspective, and wait for a complete paint. The [pack notes](../../catalog/README.md) document the camera, supported guarantees and exclusions.

## Native Models review

![Lectern · Pulpit · native Babylon HD](context.jpg)

**Lectern · Pulpit** · 2,528 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
