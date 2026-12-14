# Folding room divider

[Fittings](../README.md) · [Builder](index.ts) · [Construction and verification contract](../../catalog/README.md)

Alternating hinge axes join a run of individually framed textile screens without splitting adjacent panels.

![Gallery: Screen](view.jpg)

![Gallery: Lattice](alternate.jpg)

## Construction and use

This provider owns **`furniture:make.room-divider`** and yields `furniture:kind.room-divider`. The builder expands dimensioned members in a right-handed metre frame (+Y up, +Z front). The nominal width, height and depth describe the main body; use the measured construction bounds for clearance. Place the base on Y = 0; no wall constraint is implied.

Default visible component families: `screen`, `stile`, `muntin`, `rail`, `hinge`. Each repeated occurrence owns a separate surface slot. The nominal recipe has 44 part nodes, 10 stationary Gallery proxies, 4 fixed support ports and 4 optional reference datums. These are not a simulation of articulated use or damage. See the [workshop](../../catalog/workshop.ts) for assembly, material assignment and contact policy.

### Post-build motion

The `fold` joint belongs to each exposed end leaf. A two-panel divider has a fixed left panel and one right hinge. Longer screens have a fixed centre span and independent end controls. The inner corner is the shared axle: projected panel pitch includes the thickness times the sine of yaw. At fraction zero the selected leaf is coplanar with its neighbour; at one the relative angle is 116°. The initial relative angle is twice the authored leaf yaw. This is not an accordion simulation of the central span.

Models and the [independently installed World](../../world/README.md) share this joint. A World additionally leases moving collision boxes. Original static recipes retain their bind-pose construction. The reference pictures below and above show the initial design, not a live-motion test. See [triangle probes](../../../../tests/unit/furniture-runtime-storage.test.ts) and [native contacts](../../../../tests/integration/world/furniture-interactions.test.ts).

### Editable examples

- **Screen**: Alternating textile panels with brass hinges.
- **Lattice**: Tall five-panel linen screen with fine subdivisions.
- **Boudoir**: Three broad leaves and uninterrupted plain cloth.

The images above are actual Gallery renders of the first two examples at near detail. The worker receives numeric assignments, never a preset label. Mix individual dimensions and finish controls; there is no seed-dependent branch.

### Controls

Values below are for **Screen**, not a forced palette. Distances are metres where indicated; unlabelled ratios and strengths are dimensionless. RGB values are packed sRGB8.

| Key        | Meaning                   | Gallery default | Domain             | Step  |
| ---------- | ------------------------- | --------------- | ------------------ | ----- |
| `lod`      | Geometry detail           | `near`          | near / mid / far   | n/a   |
| `width`    | Width (m)                 | `2.03`          | 1.42 to 2.85       | 0.01  |
| `height`   | Height (m)                | `1.78`          | 1.24 to 2.5        | 0.01  |
| `depth`    | Depth (m)                 | `0.06`          | 0.04 to 0.09       | 0.01  |
| `rounding` | Edge easing               | `0.48`          | 0 to 1             | 0.01  |
| `wood`     | Frame stain               | `#60342a`       | #000000 to #ffffff | 1     |
| `inset`    | Secondary stock           | `#91503b`       | #000000 to #ffffff | 1     |
| `polish`   | Varnish gloss             | `0.78`          | 0 to 1             | 0.01  |
| `wear`     | Surface wear              | `0.05`          | 0 to 1             | 0.01  |
| `texture`  | Grain / weave contrast    | `0.5`           | 0 to 1             | 0.01  |
| `metal`    | Fittings                  | `#ad8549`       | #000000 to #ffffff | 1     |
| `fabric`   | Upholstery                | `#bd7d51`       | #000000 to #ffffff | 1     |
| `trim`     | Contrasting textile       | `#ccae7c`       | #000000 to #ffffff | 1     |
| `panels`   | Leaves                    | `4`             | 2 to 7             | 1     |
| `angle`    | Leaf yaw (degrees)        | `26`            | 3 to 58            | 1     |
| `rail`     | Frame width / leaf        | `0.072`         | 0.04 to 0.14       | 0.002 |
| `bars`     | Cross pieces              | `3`             | 0 to 6             | 1     |
| `bottom`   | Bottom clearance / height | `0.06`          | 0.02 to 0.18       | 0.01  |
| `infill`   | Cloth thickness / depth   | `0.29`          | 0.15 to 0.68       | 0.01  |

### Measured geometry

Actual default SDK buffers. Sweep peak includes all named examples, both endpoints, opposite alternating extremes and four non-preset combinations. Lower detail reuses the same ports and collider inventory. Small fittings may lose their optical hits when omitted.

| Level | Triangles | Vertices | Buffer bytes | Surface ranges | Draws | Sweep peak triangles |
| ----- | --------- | -------- | ------------ | -------------- | ----- | -------------------- |
| Near  | 5712      | 4036     | 131136       | 38             | 5     | 14100                |
| Mid   | 2032      | 1700     | 52992        | 38             | 5     | 4948                 |
| Far   | 240       | 480      | 12960        | 20             | 4     | 420                  |

Run `npx vitest run tests/integration/assets/furniture-gallery.test.ts -t "room-divider"` from the repository root. For the frame, start `npm run dev` and open `/models.html?model=furniture%2Froom-divider`. Select the example, Studio at 1.10, grid off, Perspective, and wait for a complete paint. The [pack notes](../../catalog/README.md) document the camera, supported guarantees and exclusions.

## Native Models review

![Folding room divider · Screen · native Babylon HD](context.jpg)

**Folding room divider · Screen** · 5,712 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
