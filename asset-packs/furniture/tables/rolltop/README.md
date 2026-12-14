# Roll-top secretary

[Tables](../README.md) · [Builder](index.ts) · [Construction and verification contract](../../catalog/README.md)

A sliding tambour wraps around a quarter-circle return over pigeonholes and a pull-out writing shelf.

![Gallery: Clerk](view.jpg)

![Gallery: Merchant](alternate.jpg)

## Construction and use

This provider owns **`furniture:make.rolltop`** and yields `furniture:kind.rolltop`. The builder expands dimensioned members in a right-handed metre frame (+Y up, +Z front). The nominal width, height and depth describe the main body; use the measured construction bounds for clearance. Place the base on Y = 0; no wall constraint is implied.

Default visible component families: `leg`, `apron`, `top`, `back`, `divider`, `track`, `cheek`, `shelf`, `shutter`, `handle`. Each repeated occurrence owns a separate surface slot. The nominal interactive recipe has 90 part nodes, 4 support ports and 1 optional bind-pose datum. Models retains 59 fixed contact proxies; the separately installed World edition also leases the 20 real moving boxes for all 18 slats, the pull, and the shelf. See the [workshop](../../catalog/workshop.ts) for assembly, material assignment and contact policy.

### Post-build interactions

[Models and the isolated World edition](../../world/README.md) expose two independent controls:

- `tambour / close` moves the entire roll and its grip, from retracted (0) to shut (1), over 100 full-stroke ticks. The original `closure` construction dial sets its start: 0.18 is fully retracted and 1 is shut.
- `writing / shelf / extend` projects the writing board up to 45% of cabinet depth in 48 full-stroke ticks. `pullout` sets its initial projection. The shutter closes above the board even at maximum extension.

[The guide](tambour.ts) clips each slat's travel against two bends and three straight sections. The full curtain remains resident through both returns, including its hidden end in the rear slot. The handle rides the last slat. There is no retessellation, changing count or per-frame mesh sampling. The [runtime checks](../../../../tests/unit/furniture-runtime-storage.test.ts) compare these actual transformed triangles with independently built poses across all three LODs. This does not animate an actor, simulate flexible material, or change the signed static v1 recipe.

### Editable examples

- **Clerk**: Partly open shutter with six paper slots.
- **Merchant**: Dense closed roll with brass fittings.
- **Secretary**: Short painted shutter, open office and extended writing shelf.

The images above are original static v1 Gallery renders of the first two examples; they predate the hidden return and moving controls. The worker receives numeric assignments, never a preset label. Mix individual dimensions and finish controls; there is no seed-dependent branch.

### Controls

Values below are for **Clerk**, not a forced palette. Distances are metres where indicated; unlabelled ratios and strengths are dimensionless. RGB values are packed sRGB8.

| Key        | Meaning                          | Gallery default | Domain             | Step |
| ---------- | -------------------------------- | --------------- | ------------------ | ---- |
| `lod`      | Geometry detail                  | `near`          | near / mid / far   | n/a  |
| `width`    | Width (m)                        | `1.26`          | 0.88 to 1.77       | 0.01 |
| `height`   | Height (m)                       | `1.3`           | 0.91 to 1.82       | 0.01 |
| `depth`    | Depth (m)                        | `0.76`          | 0.53 to 1.07       | 0.01 |
| `rounding` | Edge easing                      | `0.48`          | 0 to 1             | 0.01 |
| `wood`     | Frame stain                      | `#60342a`       | #000000 to #ffffff | 1    |
| `inset`    | Secondary stock                  | `#91503b`       | #000000 to #ffffff | 1    |
| `polish`   | Varnish gloss                    | `0.78`          | 0 to 1             | 0.01 |
| `wear`     | Surface wear                     | `0.05`          | 0 to 1             | 0.01 |
| `texture`  | Grain / weave contrast           | `0.5`           | 0 to 1             | 0.01 |
| `turn`     | Lathe bead relief                | `0.48`          | 0 to 1             | 0.01 |
| `taper`    | Foot taper                       | `0.38`          | 0 to 1             | 0.01 |
| `gauge`    | Support gauge                    | `1`             | 0.65 to 1.35       | 0.01 |
| `metal`    | Fittings                         | `#ad8549`       | #000000 to #ffffff | 1    |
| `deck`     | Desk plane / height              | `0.58`          | 0.49 to 0.67       | 0.01 |
| `radius`   | Tambour radius / available span  | `0.66`          | 0.28 to 0.9        | 0.01 |
| `closure`  | Visible shutter length           | `0.69`          | 0.18 to 1          | 0.01 |
| `bars`     | Tambour strips                   | `18`            | 10 to 28           | 1    |
| `cells`    | Correspondence bays              | `6`             | 3 to 10            | 1    |
| `pullout`  | Writing shelf projection / depth | `0.19`          | 0 to 0.45          | 0.01 |

### Measured geometry

Actual interactive Models SDK buffers. Sweep peak includes all named examples, both endpoints, opposite alternating extremes and four non-preset combinations. Lower detail reuses the same ports and collider inventory. Small fittings may lose their optical hits when omitted.

| Level | Triangles | Vertices | Buffer bytes | Surface ranges | Draws | Sweep peak triangles |
| ----- | --------- | -------- | ------------ | -------------- | ----- | -------------------- |
| Near  | 9888      | 7294     | 234384       | 79             | 3     | 12576                |
| Mid   | 3840      | 3342     | 103248       | 79             | 3     | 4736                 |
| Far   | 1116      | 1644     | 46152        | 79             | 3     | 1284                 |

Run `npx vitest run tests/integration/assets/furniture-gallery.test.ts -t "rolltop"` from the repository root. For the frame, start `npm run dev` and open `/models.html?model=furniture%2Frolltop`. Select the example, Studio at 1.10, grid off, Perspective, and wait for a complete paint. The [pack notes](../../catalog/README.md) document the camera, supported guarantees and exclusions.

## Native Models review

![Roll-top secretary · Clerk · native Babylon HD](context.jpg)

**Roll-top secretary · Clerk, original static v1 capture** · 8,304 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
