# Rocking chair

[Seating](../README.md) · [Builder](index.ts) · [Construction and verification contract](../../catalog/README.md)

Twin bent runners carry a continuous set of posts, slat seat, bored crest and paired arm rails.

![Gallery: Porch](view.jpg)

![Gallery: Nursery](alternate.jpg)

## Construction and use

This provider owns **`furniture:make.rocking-chair`** and yields `furniture:kind.rocking-chair`. The builder expands dimensioned members in a right-handed metre frame (+Y up, +Z front). The nominal width, height and depth describe the main body; use the measured construction bounds for clearance. Place the base on Y = 0; no wall constraint is implied.

Default visible component families: `rocker`, `post`, `rail`, `crest`, `spindle`, `stile`, `arm`, `plank`. Each repeated occurrence owns a separate surface slot. The interactive model has 116 part nodes, 2 neutral support ports and 1 optional reference datum. All members move together. Models therefore retains no frozen collision boxes. The opt-in World edition owns 73 moving contacts for the default dimensions. See the [workshop](../../catalog/workshop.ts) for assembly, material assignment and contact policy.

### Post-build interactions

`runners / rock` rolls to the rear at 0, rests on the central facet at 0.5, and rolls forward at 1. A full stroke takes 96 fixed ticks. Moving parts stay on the same two ground contacts through every change of direction; no rebuilding or free-body simulation is involved.

The [shared runner profile](../../catalog/rolling.ts) controls both the actual rigid soles and the transverse ground axes. Eight successive edges pivot about Y = 0, separated by the true intervening facet lengths. Outer safety facets are outside the command range; changing depth or rise changes the contact path. [Tests](../../../../tests/unit/furniture-runtime-rocking.test.ts) check the actual vertices on both sides against the ground every tick, including reversal and extreme builds across three LODs. The [isolated World edition](../../world/README.md) also moves native contacts. This is controlled rocking, not automatic oscillation, occupancy or a claim of real-world stability.

### Editable examples

- **Porch**: Gently swept slats and fine spindles.
- **Nursery**: Low back, wide runner stance, shallow sweep.
- **Fireside**: High crest and more pronounced lathe relief.

The images above are original static v1 Gallery renders; they predate the active contact profile. The worker receives numeric assignments, never a preset label. Mix individual dimensions and finish controls; there is no seed-dependent branch.

### Controls

Values below are for **Porch**, not a forced palette. Distances are metres where indicated; unlabelled ratios and strengths are dimensionless. RGB values are packed sRGB8.

| Key        | Meaning                | Gallery default | Domain             | Step |
| ---------- | ---------------------- | --------------- | ------------------ | ---- |
| `lod`      | Geometry detail        | `near`          | near / mid / far   | n/a  |
| `width`    | Width (m)              | `0.61`          | 0.42 to 0.86       | 0.01 |
| `height`   | Height (m)             | `1.08`          | 0.75 to 1.52       | 0.01 |
| `depth`    | Depth (m)              | `1.04`          | 0.72 to 1.46       | 0.01 |
| `rounding` | Edge easing            | `0.48`          | 0 to 1             | 0.01 |
| `wood`     | Frame stain            | `#884a2d`       | #000000 to #ffffff | 1    |
| `inset`    | Secondary stock        | `#bc7950`       | #000000 to #ffffff | 1    |
| `polish`   | Varnish gloss          | `0.43`          | 0 to 1             | 0.01 |
| `wear`     | Surface wear           | `0.1`           | 0 to 1             | 0.01 |
| `texture`  | Grain / weave contrast | `0.5`           | 0 to 1             | 0.01 |
| `turn`     | Lathe bead relief      | `0.48`          | 0 to 1             | 0.01 |
| `taper`    | Foot taper             | `0.38`          | 0 to 1             | 0.01 |
| `gauge`    | Support gauge          | `1`             | 0.65 to 1.35       | 0.01 |
| `rise`     | Runner lift / length   | `0.09`          | 0.04 to 0.16       | 0.01 |
| `slats`    | Seat planks            | `8`             | 4 to 13            | 1    |
| `spindles` | Back spindles          | `7`             | 3 to 12            | 1    |
| `lean`     | Back sweep / rise      | `0.23`          | 0.05 to 0.39       | 0.01 |
| `arm`      | Arm height / height    | `0.62`          | 0.55 to 0.72       | 0.01 |
| `spread`   | Runner spacing / width | `0.84`          | 0.68 to 0.9        | 0.01 |

### Measured geometry

Actual interactive Models SDK buffers. Sweep peak includes all named examples, both endpoints, opposite alternating extremes and four non-preset combinations. Lower detail reuses the same ports and collider inventory. Small fittings may lose their optical hits when omitted.

| Level | Triangles | Vertices | Buffer bytes | Surface ranges | Draws | Sweep peak triangles |
| ----- | --------- | -------- | ------------ | -------------- | ----- | -------------------- |
| Near  | 8520      | 6866     | 215904       | 107            | 2     | 10680                |
| Mid   | 3608      | 3730     | 111168       | 107            | 2     | 4248                 |
| Far   | 984       | 1590     | 44064        | 73             | 2     | 1124                 |

Run `npx vitest run tests/integration/assets/furniture-gallery.test.ts -t "rocking-chair"` from the repository root. For the frame, start `npm run dev` and open `/models.html?model=furniture%2Frocking-chair`. Select the example, Studio at 1.10, grid off, Perspective, and wait for a complete paint. The [pack notes](../../catalog/README.md) document the camera, supported guarantees and exclusions.

## Native Models review

![Rocking chair · Porch · native Babylon HD](context.jpg)

**Rocking chair · Porch, original static v1 capture** · 7,728 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
