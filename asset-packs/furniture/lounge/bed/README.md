# Panel bed

[Lounge](../README.md) · [Builder](index.ts) · [Construction and verification contract](../../catalog/README.md)

Recessed headboard panels, a visible rail frame and rolled bedding scale from a narrow cot to a king bed.

![Gallery: Oak double](view.jpg)

![Gallery: Monastic](alternate.jpg)

## Construction and use

This provider owns **`furniture:make.bed`** and yields `furniture:kind.bed`. The builder expands dimensioned members in a right-handed metre frame (+Y up, +Z front). The nominal width, height and depth describe the main body; use the measured construction bounds for clearance. Place the base on Y = 0; no wall constraint is implied.

Default visible component families: `leg`, `rail`, `headboard`, `footboard`, `apron`, `slat`, `panel`, `crest`, `mattress`, `fold`, `pillow`, `welt`, `blanket`. Each repeated occurrence owns a separate surface slot. The nominal recipe has 45 part nodes, 16 static contact proxies, 4 support ports and 1 optional reference datums. These are not a simulation of articulated use or damage. See the [workshop](../../catalog/workshop.ts) for assembly, material assignment and contact policy.

### Editable examples

- **Oak double**: Raised panels, two pillows and a linen turnback.
- **Monastic**: Single mattress and plain head rail.
- **Estate**: Wide bed with tall sculpted head and foot.

The images above are actual Gallery renders of the first two examples at near detail. The worker receives numeric assignments, never a preset label. Mix individual dimensions and finish controls; there is no seed-dependent branch.

### Controls

Values below are for **Oak double**, not a forced palette. Distances are metres where indicated; unlabelled ratios and strengths are dimensionless. RGB values are packed sRGB8.

| Key         | Meaning                 | Gallery default | Domain             | Step |
| ----------- | ----------------------- | --------------- | ------------------ | ---- |
| `lod`       | Geometry detail         | `near`          | near / mid / far   | n/a  |
| `width`     | Width (m)               | `1.55`          | 1.08 to 2.17       | 0.01 |
| `height`    | Height (m)              | `1.09`          | 0.76 to 1.53       | 0.01 |
| `depth`     | Depth (m)               | `2.12`          | 1.48 to 2.97       | 0.01 |
| `rounding`  | Edge easing             | `0.48`          | 0 to 1             | 0.01 |
| `wood`      | Frame stain             | `#976640`       | #000000 to #ffffff | 1    |
| `inset`     | Secondary stock         | `#ae804c`       | #000000 to #ffffff | 1    |
| `polish`    | Varnish gloss           | `0.14`          | 0 to 1             | 0.01 |
| `wear`      | Surface wear            | `0.58`          | 0 to 1             | 0.01 |
| `texture`   | Grain / weave contrast  | `0.5`           | 0 to 1             | 0.01 |
| `turn`      | Lathe bead relief       | `0.48`          | 0 to 1             | 0.01 |
| `taper`     | Foot taper              | `0.38`          | 0 to 1             | 0.01 |
| `gauge`     | Support gauge           | `1`             | 0.65 to 1.35       | 0.01 |
| `fabric`    | Upholstery              | `#e4ded2`       | #000000 to #ffffff | 1    |
| `trim`      | Contrasting textile     | `#4c6b78`       | #000000 to #ffffff | 1    |
| `panels`    | Headboard panels        | `3`             | 1 to 8             | 1    |
| `deck`      | Deck elevation / height | `0.32`          | 0.23 to 0.46       | 0.01 |
| `mattress`  | Mattress depth / height | `0.19`          | 0.11 to 0.26       | 0.01 |
| `pillows`   | Pillows                 | `2`             | 0 to 4             | 1    |
| `blanket`   | Cover length / depth    | `0.54`          | 0 to 0.7           | 0.01 |
| `footboard` | Footboard rise / height | `0.17`          | 0 to 0.39          | 0.01 |
| `loft`      | Pillow edge roll-off    | `0.44`          | 0.19 to 0.68       | 0.01 |
| `slats`     | Foundation slats        | `11`            | 6 to 18            | 1    |

### Measured geometry

Actual default SDK buffers. Sweep peak includes all named examples, both endpoints, opposite alternating extremes and four non-preset combinations. Lower detail reuses the same ports and collider inventory. Small fittings may lose their optical hits when omitted.

| Level | Triangles | Vertices | Buffer bytes | Surface ranges | Draws | Sweep peak triangles |
| ----- | --------- | -------- | ------------ | -------------- | ----- | -------------------- |
| Near  | 6144      | 4094     | 135120       | 31             | 4     | 8832                 |
| Mid   | 1984      | 1550     | 49104        | 31             | 4     | 2880                 |
| Far   | 208       | 360      | 9888         | 16             | 4     | 232                  |

Run `npx vitest run tests/integration/assets/furniture-gallery.test.ts -t "bed"` from the repository root. For the frame, start `npm run dev` and open `/models.html?model=furniture%2Fbed`. Select the example, Studio at 1.10, grid off, Perspective, and wait for a complete paint. The [pack notes](../../catalog/README.md) document the camera, supported guarantees and exclusions.

## Native Models review

![Panel bed · Oak double · native Babylon HD](context.jpg)

**Panel bed · Oak double** · 6,144 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
