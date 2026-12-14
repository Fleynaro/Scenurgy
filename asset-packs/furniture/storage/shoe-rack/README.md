# Shoe rack

[Storage](../README.md) · [Builder](index.ts) · [Construction and verification contract](../../catalog/README.md)

Tiered inclined open slats run between paired stiles with toe stops and a separate raised top shelf.

![Gallery: Entry](view.jpg)

![Gallery: Boot room](alternate.jpg)

## Construction and use

This provider owns **`furniture:make.shoe-rack`** and yields `furniture:kind.shoe-rack`. The builder expands dimensioned members in a right-handed metre frame (+Y up, +Z front). The nominal width, height and depth describe the main body; use the measured construction bounds for clearance. Place the base on Y = 0; no wall constraint is implied.

Default visible component families: `post`, `top`, `slat`, `rail`, `lip`. Each repeated occurrence owns a separate surface slot. The nominal recipe has 32 part nodes, 26 static contact proxies, 4 support ports and 3 optional reference datums. These are not a simulation of articulated use or damage. See the [workshop](../../catalog/workshop.ts) for assembly, material assignment and contact policy.

### Editable examples

- **Entry**: Three sloped open racks with brass toe stops.
- **Boot room**: Two deep tiers with raised toe rails.
- **Locker**: Compact dark stand with flat shelving.

The images above are actual Gallery renders of the first two examples at near detail. The worker receives numeric assignments, never a preset label. Mix individual dimensions and finish controls; there is no seed-dependent branch.

### Controls

Values below are for **Entry**, not a forced palette. Distances are metres where indicated; unlabelled ratios and strengths are dimensionless. RGB values are packed sRGB8.

| Key        | Meaning                         | Gallery default | Domain             | Step  |
| ---------- | ------------------------------- | --------------- | ------------------ | ----- |
| `lod`      | Geometry detail                 | `near`          | near / mid / far   | n/a   |
| `width`    | Width (m)                       | `0.92`          | 0.64 to 1.29       | 0.01  |
| `height`   | Height (m)                      | `0.84`          | 0.58 to 1.18       | 0.01  |
| `depth`    | Depth (m)                       | `0.34`          | 0.23 to 0.48       | 0.01  |
| `rounding` | Edge easing                     | `0.48`          | 0 to 1             | 0.01  |
| `wood`     | Frame stain                     | `#d1ac7c`       | #000000 to #ffffff | 1     |
| `inset`    | Secondary stock                 | `#f6deb3`       | #000000 to #ffffff | 1     |
| `polish`   | Varnish gloss                   | `0.18`          | 0 to 1             | 0.01  |
| `wear`     | Surface wear                    | `0.04`          | 0 to 1             | 0.01  |
| `texture`  | Grain / weave contrast          | `0.5`           | 0 to 1             | 0.01  |
| `metal`    | Fittings                        | `#ad8549`       | #000000 to #ffffff | 1     |
| `tiers`    | Inclined tiers                  | `3`             | 1 to 6             | 1     |
| `bars`     | Slats per tier                  | `4`             | 2 to 8             | 1     |
| `angle`    | Requested shelf angle (degrees) | `11`            | 0 to 22            | 1     |
| `stop`     | Toe lip / depth                 | `0.08`          | 0 to 0.13          | 0.01  |
| `stock`    | Post thickness (m)              | `0.034`         | 0.02 to 0.05       | 0.002 |
| `clear`    | Lowest tier / height            | `0.16`          | 0.1 to 0.26        | 0.01  |

### Measured geometry

Actual default SDK buffers. Sweep peak includes all named examples, both endpoints, opposite alternating extremes and four non-preset combinations. Lower detail reuses the same ports and collider inventory. Small fittings may lose their optical hits when omitted.

| Level | Triangles | Vertices | Buffer bytes | Surface ranges | Draws | Sweep peak triangles |
| ----- | --------- | -------- | ------------ | -------------- | ----- | -------------------- |
| Near  | 4992      | 3380     | 111072       | 26             | 3     | 13632                |
| Mid   | 1664      | 1300     | 41184        | 26             | 3     | 4544                 |
| Far   | 312       | 624      | 16848        | 26             | 3     | 852                  |

Run `npx vitest run tests/integration/assets/furniture-gallery.test.ts -t "shoe-rack"` from the repository root. For the frame, start `npm run dev` and open `/models.html?model=furniture%2Fshoe-rack`. Select the example, Studio at 1.10, grid off, Perspective, and wait for a complete paint. The [pack notes](../../catalog/README.md) document the camera, supported guarantees and exclusions.

## Native Models review

![Shoe rack · Entry · native Babylon HD](context.jpg)

**Shoe rack · Entry** · 4,992 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
