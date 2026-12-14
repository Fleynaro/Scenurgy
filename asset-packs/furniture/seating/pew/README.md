# Pew

[Seating](../README.md) · [Builder](index.ts) · [Construction and verification contract](../../catalog/README.md)

A long communal bench with enclosed end standards, panelled back, head rail and kneeling board.

![Gallery: Choir](view.jpg)

![Gallery: Abbey](alternate.jpg)

## Construction and use

This provider owns **`furniture:make.pew`** and yields `furniture:kind.pew`. The builder expands dimensioned members in a right-handed metre frame (+Y up, +Z front). The nominal width, height and depth describe the main body; use the measured construction bounds for clearance. Place the base on Y = 0; no wall constraint is implied.

Default visible component families: `standard`, `back`, `bracket`, `arm`, `seat`, `crest`, `panel`, `badge`, `kneeler`. Each repeated occurrence owns a separate surface slot. The nominal recipe has 28 part nodes, 11 static contact proxies, 2 support ports and 1 optional reference datums. These are not a simulation of articulated use or damage. See the [workshop](../../catalog/workshop.ts) for assembly, material assignment and contact policy.

### Editable examples

- **Choir**: Panelled oak back and kneeler.
- **Abbey**: Bare wide seat and tall dark crest.
- **Chapel**: Light timber with closely spaced bays.

The images above are actual Gallery renders of the first two examples at near detail. The worker receives numeric assignments, never a preset label. Mix individual dimensions and finish controls; there is no seed-dependent branch.

### Controls

Values below are for **Choir**, not a forced palette. Distances are metres where indicated; unlabelled ratios and strengths are dimensionless. RGB values are packed sRGB8.

| Key        | Meaning                    | Gallery default | Domain             | Step  |
| ---------- | -------------------------- | --------------- | ------------------ | ----- |
| `lod`      | Geometry detail            | `near`          | near / mid / far   | n/a   |
| `width`    | Width (m)                  | `1.95`          | 1.36 to 2.73       | 0.01  |
| `height`   | Height (m)                 | `1.04`          | 0.72 to 1.46       | 0.01  |
| `depth`    | Depth (m)                  | `0.54`          | 0.37 to 0.76       | 0.01  |
| `rounding` | Edge easing                | `0.48`          | 0 to 1             | 0.01  |
| `wood`     | Frame stain                | `#976640`       | #000000 to #ffffff | 1     |
| `inset`    | Secondary stock            | `#ae804c`       | #000000 to #ffffff | 1     |
| `polish`   | Varnish gloss              | `0.14`          | 0 to 1             | 0.01  |
| `wear`     | Surface wear               | `0.58`          | 0 to 1             | 0.01  |
| `texture`  | Grain / weave contrast     | `0.5`           | 0 to 1             | 0.01  |
| `fabric`   | Upholstery                 | `#863437`       | #000000 to #ffffff | 1     |
| `trim`     | Contrasting textile        | `#7a2835`       | #000000 to #ffffff | 1     |
| `metal`    | Fittings                   | `#ad8549`       | #000000 to #ffffff | 1     |
| `panels`   | Back panels                | `5`             | 2 to 9             | 1     |
| `seat`     | Seat / height              | `0.45`          | 0.36 to 0.55       | 0.01  |
| `post`     | End thickness / depth      | `0.1`           | 0.06 to 0.16       | 0.01  |
| `kneel`    | Kneeler projection / depth | `0.35`          | 0 to 0.65          | 0.01  |
| `crest`    | Crest thickness / height   | `0.065`         | 0.03 to 0.11       | 0.005 |
| `cushion`  | Pad height / height        | `0.035`         | 0 to 0.09          | 0.005 |

### Measured geometry

Actual default SDK buffers. Sweep peak includes all named examples, both endpoints, opposite alternating extremes and four non-preset combinations. Lower detail reuses the same ports and collider inventory. Small fittings may lose their optical hits when omitted.

| Level | Triangles | Vertices | Buffer bytes | Surface ranges | Draws | Sweep peak triangles |
| ----- | --------- | -------- | ------------ | -------------- | ----- | -------------------- |
| Near  | 3168      | 2180     | 71328        | 18             | 5     | 3936                 |
| Mid   | 1024      | 800      | 25344        | 16             | 4     | 1280                 |
| Far   | 132       | 264      | 7128         | 11             | 4     | 132                  |

Run `npx vitest run tests/integration/assets/furniture-gallery.test.ts -t "pew"` from the repository root. For the frame, start `npm run dev` and open `/models.html?model=furniture%2Fpew`. Select the example, Studio at 1.10, grid off, Perspective, and wait for a complete paint. The [pack notes](../../catalog/README.md) document the camera, supported guarantees and exclusions.

## Native Models review

![Pew · Choir · native Babylon HD](context.jpg)

**Pew · Choir** · 3,168 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
