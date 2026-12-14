# Bunk bed

[Lounge](../README.md) · [Builder](index.ts) · [Construction and verification contract](../../catalog/README.md)

Two separately supported sleeping decks share a ladder with asymmetric safety rails and an open climbing bay.

![Gallery: Cabin](view.jpg)

![Gallery: Dormitory](alternate.jpg)

## Construction and use

This provider owns **`furniture:make.bunk-bed`** and yields `furniture:kind.bunk-bed`. The builder expands dimensioned members in a right-handed metre frame (+Y up, +Z front). The nominal width, height and depth describe the main body; use the measured construction bounds for clearance. Place the base on Y = 0; no wall constraint is implied.

Default visible component families: `post`, `rail`, `ladder`, `apron`, `slat`, `guard`, `mattress`, `fold`, `pillow`, `welt`, `blanket`, `rung`. Each repeated occurrence owns a separate surface slot. The nominal recipe has 64 part nodes, 31 static contact proxies, 6 support ports and 2 optional reference datums. These are not a simulation of articulated use or damage. See the [workshop](../../catalog/workshop.ts) for assembly, material assignment and contact policy.

### Editable examples

- **Cabin**: Twin timber bunks with removable-look rails.
- **Dormitory**: Metal rungs and tall dark safety rails.
- **Hostel**: Low overhang with a broad climbing bay.

The images above are actual Gallery renders of the first two examples at near detail. The worker receives numeric assignments, never a preset label. Mix individual dimensions and finish controls; there is no seed-dependent branch.

### Controls

Values below are for **Cabin**, not a forced palette. Distances are metres where indicated; unlabelled ratios and strengths are dimensionless. RGB values are packed sRGB8.

| Key           | Meaning                      | Gallery default | Domain             | Step  |
| ------------- | ---------------------------- | --------------- | ------------------ | ----- |
| `lod`         | Geometry detail              | `near`          | near / mid / far   | n/a   |
| `width`       | Width (m)                    | `1.06`          | 0.74 to 1.49       | 0.01  |
| `height`      | Height (m)                   | `1.92`          | 1.34 to 2.69       | 0.01  |
| `depth`       | Depth (m)                    | `2.08`          | 1.45 to 2.92       | 0.01  |
| `rounding`    | Edge easing                  | `0.48`          | 0 to 1             | 0.01  |
| `wood`        | Frame stain                  | `#d1ac7c`       | #000000 to #ffffff | 1     |
| `inset`       | Secondary stock              | `#f6deb3`       | #000000 to #ffffff | 1     |
| `polish`      | Varnish gloss                | `0.18`          | 0 to 1             | 0.01  |
| `wear`        | Surface wear                 | `0.04`          | 0 to 1             | 0.01  |
| `texture`     | Grain / weave contrast       | `0.5`           | 0 to 1             | 0.01  |
| `metal`       | Fittings                     | `#ad8549`       | #000000 to #ffffff | 1     |
| `fabric`      | Upholstery                   | `#e4e1d5`       | #000000 to #ffffff | 1     |
| `trim`        | Contrasting textile          | `#425b76`       | #000000 to #ffffff | 1     |
| `steps`       | Ladder rungs                 | `5`             | 3 to 9             | 1     |
| `rails`       | Guard rails                  | `2`             | 1 to 4             | 1     |
| `lower`       | Lower deck / height          | `0.17`          | 0.12 to 0.25       | 0.01  |
| `upper`       | Upper deck / height          | `0.74`          | 0.63 to 0.8        | 0.01  |
| `widthLadder` | Ladder width / depth         | `0.19`          | 0.13 to 0.26       | 0.01  |
| `end`         | Ladder side: left 0, right 1 | `1`             | 0 to 1             | 1     |
| `blanket`     | Bed cover length / depth     | `0.51`          | 0 to 0.68          | 0.01  |
| `gauge`       | Post width / bed width       | `0.067`         | 0.05 to 0.084      | 0.001 |

### Measured geometry

Actual default SDK buffers. Sweep peak includes all named examples, both endpoints, opposite alternating extremes and four non-preset combinations. Lower detail reuses the same ports and collider inventory. Small fittings may lose their optical hits when omitted.

| Level | Triangles | Vertices | Buffer bytes | Surface ranges | Draws | Sweep peak triangles |
| ----- | --------- | -------- | ------------ | -------------- | ----- | -------------------- |
| Near  | 9072      | 6230     | 203952       | 51             | 5     | 10032                |
| Mid   | 3104      | 2470     | 77904        | 51             | 5     | 3488                 |
| Far   | 392       | 714      | 19488        | 31             | 5     | 504                  |

Run `npx vitest run tests/integration/assets/furniture-gallery.test.ts -t "bunk-bed"` from the repository root. For the frame, start `npm run dev` and open `/models.html?model=furniture%2Fbunk-bed`. Select the example, Studio at 1.10, grid off, Perspective, and wait for a complete paint. The [pack notes](../../catalog/README.md) document the camera, supported guarantees and exclusions.

## Native Models review

![Bunk bed · Cabin · native Babylon HD](context.jpg)

**Bunk bed · Cabin** · 9,072 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
