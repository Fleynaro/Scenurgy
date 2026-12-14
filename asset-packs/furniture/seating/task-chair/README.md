# Task chair

[Seating](../README.md) · [Builder](index.ts) · [Construction and verification contract](../../catalog/README.md)

A telescoping column on a radial caster base supports a split lumbar pad and adjustable T arms.

![Gallery: Studio](view.jpg)

![Gallery: Clerk](alternate.jpg)

## Construction and use

This provider owns **`furniture:make.task-chair`** and yields `furniture:kind.task-chair`. The builder expands dimensioned members in a right-handed metre frame (+Y up, +Z front). The nominal width, height and depth describe the main body; use the measured construction bounds for clearance. Place the base on Y = 0; no wall constraint is implied.

Default visible component families: `wheel`, `piston`, `spine`, `arm`, `fork`, `spoke`, `headrest`, `plate`, `seat`, `back`, `lumbar`. Each repeated occurrence owns a separate surface slot. The nominal recipe has 40 part nodes, 17 stationary Gallery proxies, 5 support ports and 1 optional reference datums. These are not a simulation of articulated use or damage. See the [workshop](../../catalog/workshop.ts) for assembly, material assignment and contact policy.

### Post-build motion

The `seat/bearing` swivel turns the mounted plate, cushion, back, lumbar support and installed arms and headrest by up to 90° to either side. The neutral position is 0.5. The wheel forks, spokes and piston stay put. On the lowest, widest combinations the plate clears the caster hub by reserving two wheel radii above the spoke origin, plus the plate thickness and 2 mm. Seat occupancy and rolling are not provided by this control.

Models and the [independently installed World](../../world/README.md) share this joint. A World additionally leases moving collision boxes. Original static recipes retain their bind-pose construction. The reference pictures below and above show the initial design, not a live-motion test. See [triangle probes](../../../../tests/unit/furniture-runtime-storage.test.ts) and [native contacts](../../../../tests/integration/world/furniture-interactions.test.ts).

### Editable examples

- **Studio**: Five mobile feet, lumbar pad and headrest.
- **Clerk**: Armless, four-spoke and compact.
- **Operator**: Wide base, tall lift and bright trim.

The images above are actual Gallery renders of the first two examples at near detail. The worker receives numeric assignments, never a preset label. Mix individual dimensions and finish controls; there is no seed-dependent branch.

### Controls

Values below are for **Studio**, not a forced palette. Distances are metres where indicated; unlabelled ratios and strengths are dimensionless. RGB values are packed sRGB8.

| Key        | Meaning                   | Gallery default | Domain             | Step  |
| ---------- | ------------------------- | --------------- | ------------------ | ----- |
| `lod`      | Geometry detail           | `near`          | near / mid / far   | n/a   |
| `width`    | Width (m)                 | `0.64`          | 0.44 to 0.9        | 0.01  |
| `height`   | Height (m)                | `1.16`          | 0.81 to 1.63       | 0.01  |
| `depth`    | Depth (m)                 | `0.65`          | 0.45 to 0.91       | 0.01  |
| `rounding` | Edge easing               | `0.48`          | 0 to 1             | 0.01  |
| `wood`     | Frame stain               | `#28262b`       | #000000 to #ffffff | 1     |
| `inset`    | Secondary stock           | `#4f4241`       | #000000 to #ffffff | 1     |
| `polish`   | Varnish gloss             | `0.64`          | 0 to 1             | 0.01  |
| `wear`     | Surface wear              | `0.07`          | 0 to 1             | 0.01  |
| `texture`  | Grain / weave contrast    | `0.5`           | 0 to 1             | 0.01  |
| `metal`    | Fittings                  | `#65717d`       | #000000 to #ffffff | 1     |
| `fabric`   | Upholstery                | `#314555`       | #000000 to #ffffff | 1     |
| `trim`     | Contrasting textile       | `#587181`       | #000000 to #ffffff | 1     |
| `spokes`   | Caster spokes             | `5`             | 4 to 7             | 1     |
| `radius`   | Base radius / width       | `0.49`          | 0.37 to 0.62       | 0.01  |
| `lift`     | Seat centre / height      | `0.42`          | 0.34 to 0.49       | 0.01  |
| `wheel`    | Caster radius (m)         | `0.034`         | 0.022 to 0.046     | 0.002 |
| `arms`     | Arm rise / height         | `0.17`          | 0 to 0.26          | 0.01  |
| `lumbar`   | Lumbar projection / depth | `0.08`          | 0.03 to 0.13       | 0.01  |
| `head`     | Head pad width / width    | `0.52`          | 0 to 0.8           | 0.01  |

### Measured geometry

Actual default SDK buffers. Sweep peak includes all named examples, both endpoints, opposite alternating extremes and four non-preset combinations. Lower detail reuses the same ports and collider inventory. Small fittings may lose their optical hits when omitted.

| Level | Triangles | Vertices | Buffer bytes | Surface ranges | Draws | Sweep peak triangles |
| ----- | --------- | -------- | ------------ | -------------- | ----- | -------------------- |
| Near  | 2896      | 2440     | 75936        | 28             | 5     | 3344                 |
| Mid   | 1312      | 1240     | 37632        | 28             | 5     | 1568                 |
| Far   | 496       | 632      | 18144        | 28             | 5     | 624                  |

Run `npx vitest run tests/integration/assets/furniture-gallery.test.ts -t "task-chair"` from the repository root. For the frame, start `npm run dev` and open `/models.html?model=furniture%2Ftask-chair`. Select the example, Studio at 1.10, grid off, Perspective, and wait for a complete paint. The [pack notes](../../catalog/README.md) document the camera, supported guarantees and exclusions.

## Native Models review

![Task chair · Studio · native Babylon HD](context.jpg)

**Task chair · Studio** · 2,896 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
