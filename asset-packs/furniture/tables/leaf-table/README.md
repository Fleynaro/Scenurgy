# Extension dining table

[Tables](../README.md) · [Builder](index.ts) · [Construction and verification contract](../../catalog/README.md)

Two sliding end leaves bracket a removable centre section over a paired set of extension rails.

![Gallery: Banquet](view.jpg)

![Gallery: Compact](alternate.jpg)

## Construction and use

This provider owns **`furniture:make.leaf-table`** and yields `furniture:kind.leaf-table`. The builder expands dimensioned members in a right-handed metre frame (+Y up, +Z front). The nominal width, height and depth describe the main body; use the measured construction bounds for clearance. Place the base on Y = 0; no wall constraint is implied.

Default visible component families: `leg`, `apron`, `moulding`, `leaf`, `insert`, `slide`. Each repeated occurrence owns a separate surface slot. The interactive Banquet model has 41 part nodes, 4 support ports and 1 optional bind pose datum. Models retains 12 fixed contact proxies. The isolated World installation adds 16 moving boxes for the load-bearing members. See the [workshop](../../catalog/workshop.ts) for assembly, material assignment and contact policy.

### Post-build interaction

`table / leaves / extend` moves both end assemblies together, then brings the centre bank up to the table plane. The first 72 ticks separate the two halves on parallel metal rails. The remaining 28 lift the inserts, attached trim, posts and tray. Reverse anywhere: the centre bank must clear both lower edge mouldings before the end assemblies can slide in. The feet and frame stay in place.

A non-zero `extension` sets the added length as a ratio of width and starts at the extended stop. A zero value starts folded, with the standard 0.29-width kit already stowed underneath. Changing `leaves` divides the same span into one to four physical panels. No part is spawned during travel. The [telescoping workshop](extension.ts) is used by Models and the [isolated World installation](../../world/README.md), not earlier signed v1 tables. [Geometry tests](../../../../tests/unit/furniture-runtime-storage.test.ts) compare both authored poses and check overlap throughout the shortest and longest extension range.

### Editable examples

- **Banquet**: Two centre leaves on sculpted mahogany feet.
- **Compact**: Square apron and plain legs with both halves closed.
- **Great hall**: Long oak board with three added leaves.

The images above are original static v1 Gallery renders, before the retracting kit was installed. The worker receives numeric assignments, never a preset label. Mix individual dimensions and finish controls; there is no seed-dependent branch.

### Controls

Values below are for **Banquet**, not a forced palette. Distances are metres where indicated; unlabelled ratios and strengths are dimensionless. RGB values are packed sRGB8.

| Key         | Meaning                    | Gallery default | Domain             | Step  |
| ----------- | -------------------------- | --------------- | ------------------ | ----- |
| `lod`       | Geometry detail            | `near`          | near / mid / far   | n/a   |
| `width`     | Width (m)                  | `1.6`           | 1.12 to 2.24       | 0.01  |
| `height`    | Height (m)                 | `0.77`          | 0.53 to 1.08       | 0.01  |
| `depth`     | Depth (m)                  | `0.92`          | 0.64 to 1.29       | 0.01  |
| `rounding`  | Edge easing                | `0.48`          | 0 to 1             | 0.01  |
| `wood`      | Frame stain                | `#60342a`       | #000000 to #ffffff | 1     |
| `inset`     | Secondary stock            | `#91503b`       | #000000 to #ffffff | 1     |
| `polish`    | Varnish gloss              | `0.78`          | 0 to 1             | 0.01  |
| `wear`      | Surface wear               | `0.05`          | 0 to 1             | 0.01  |
| `texture`   | Grain / weave contrast     | `0.5`           | 0 to 1             | 0.01  |
| `turn`      | Lathe bead relief          | `0.86`          | 0 to 1             | 0.01  |
| `taper`     | Foot taper                 | `0.38`          | 0 to 1             | 0.01  |
| `gauge`     | Support gauge              | `1`             | 0.65 to 1.35       | 0.01  |
| `metal`     | Fittings                   | `#ad8549`       | #000000 to #ffffff | 1     |
| `extension` | Extra length / width       | `0.29`          | 0 to 0.65          | 0.01  |
| `leaves`    | Inserted leaves            | `2`             | 1 to 4             | 1     |
| `slab`      | Slab depth / height        | `0.058`         | 0.04 to 0.1        | 0.002 |
| `overhang`  | End setback / width        | `0.11`          | 0.06 to 0.2        | 0.01  |
| `rail`      | Apron depth / height       | `0.14`          | 0.08 to 0.24       | 0.01  |
| `lip`       | Lower edge moulding / slab | `0.26`          | 0 to 0.45          | 0.01  |

### Measured geometry

Actual interactive Models SDK buffers. Sweep peak includes all named examples, both endpoints, opposite alternating extremes and four non-preset combinations. Lower detail reuses the same ports and collider inventory. Small fittings may lose their optical hits when omitted.

| Level | Triangles | Vertices | Buffer bytes | Surface ranges | Draws | Sweep peak triangles |
| ----- | --------- | -------- | ------------ | -------------- | ----- | -------------------- |
| Near  | 6720      | 4484     | 147936       | 34             | 3     | 7104                 |
| Mid   | 2176      | 1700     | 53856        | 34             | 3     | 2304                 |
| Far   | 352       | 648      | 17664        | 28             | 3     | 376                  |

Run `npx vitest run tests/integration/assets/furniture-gallery.test.ts -t "leaf-table"` from the repository root. For the frame, start `npm run dev` and open `/models.html?model=furniture%2Fleaf-table`. Select the example, Studio at 1.10, grid off, Perspective, and wait for a complete paint. The [pack notes](../../catalog/README.md) document the camera, supported guarantees and exclusions.

## Native Models review

![Extension dining table · Banquet · native Babylon HD](context.jpg)

**Extension dining table · Banquet, original static v1 capture** · 3,264 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
