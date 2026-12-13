# Rolled-arm sofa

[Lounge](../README.md) · [Builder](index.ts) · [Construction and verification contract](../../catalog/README.md)

Individually piped seat bays meet cylindrical scroll arms and a low turned underframe.

![Gallery: Club](view.jpg)

![Gallery: Empire](alternate.jpg)

## Construction and use

This provider owns **`furniture:make.sofa`** and yields `furniture:kind.sofa`. The builder expands dimensioned members in a right-handed metre frame (+Y up, +Z front). The nominal width, height and depth describe the main body; use the measured construction bounds for clearance. Place the base on Y = 0; no wall constraint is implied.

Default visible component families: `leg`, `rail`, `base`, `seat`, `back`, `arm`, `bolster`, `button`, `welt`. Each repeated occurrence owns a separate surface slot. The nominal recipe has 42 part nodes, 16 static contact proxies, 4 support ports and 3 optional reference datums. These are not a simulation of articulated use or damage. See the [workshop](../../catalog/workshop.ts) for assembly, material assignment and contact policy.

### Editable examples

- **Club**: Deep teal, contrasting welts and rolled arms.
- **Empire**: High-backed two-seat settee with dense tacks.
- **Linen**: Wide low profile with narrow arms, no buttons.

The images above are actual Gallery renders of the first two examples at near detail. The worker receives numeric assignments, never a preset label. Mix individual dimensions and finish controls; there is no seed-dependent branch.

### Controls

Values below are for **Club**, not a forced palette. Distances are metres where indicated; unlabelled ratios and strengths are dimensionless. RGB values are packed sRGB8.

| Key        | Meaning                   | Gallery default | Domain             | Step  |
| ---------- | ------------------------- | --------------- | ------------------ | ----- |
| `lod`      | Geometry detail           | `near`          | near / mid / far   | n/a   |
| `width`    | Width (m)                 | `2.14`          | 1.49 to 3          | 0.01  |
| `height`   | Height (m)                | `0.93`          | 0.65 to 1.31       | 0.01  |
| `depth`    | Depth (m)                 | `0.9`           | 0.63 to 1.26       | 0.01  |
| `rounding` | Edge easing               | `0.48`          | 0 to 1             | 0.01  |
| `wood`     | Frame stain               | `#60342a`       | #000000 to #ffffff | 1     |
| `inset`    | Secondary stock           | `#91503b`       | #000000 to #ffffff | 1     |
| `polish`   | Varnish gloss             | `0.78`          | 0 to 1             | 0.01  |
| `wear`     | Surface wear              | `0.05`          | 0 to 1             | 0.01  |
| `texture`  | Grain / weave contrast    | `0.5`           | 0 to 1             | 0.01  |
| `fabric`   | Upholstery                | `#2c5452`       | #000000 to #ffffff | 1     |
| `trim`     | Contrasting textile       | `#c69e65`       | #000000 to #ffffff | 1     |
| `turn`     | Lathe bead relief         | `0.48`          | 0 to 1             | 0.01  |
| `taper`    | Foot taper                | `0.38`          | 0 to 1             | 0.01  |
| `gauge`    | Support gauge             | `1`             | 0.65 to 1.35       | 0.01  |
| `seats`    | Seat bays                 | `3`             | 2 to 5             | 1     |
| `widthArm` | Arm fraction per side     | `0.096`         | 0.055 to 0.14      | 0.001 |
| `roll`     | Arm scroll diameter / arm | `1.21`          | 0.82 to 1.55       | 0.01  |
| `rise`     | Seat height / height      | `0.5`           | 0.43 to 0.56       | 0.01  |
| `back`     | Back thickness / depth    | `0.24`          | 0.15 to 0.31       | 0.01  |
| `buttons`  | Tacks per back cushion    | `3`             | 0 to 6             | 1     |
| `loft`     | Seat corner roll-off      | `0.23`          | 0.09 to 0.37       | 0.01  |
| `seam`     | Seam / seat width         | `0.012`         | 0.005 to 0.05      | 0.001 |

### Measured geometry

Actual default SDK buffers. Sweep peak includes all named examples, both endpoints, opposite alternating extremes and four non-preset combinations. Lower detail reuses the same ports and collider inventory. Small fittings may lose their optical hits when omitted.

| Level | Triangles | Vertices | Buffer bytes | Surface ranges | Draws | Sweep peak triangles |
| ----- | --------- | -------- | ------------ | -------------- | ----- | -------------------- |
| Near  | 4656      | 3504     | 112032       | 32             | 4     | 6816                 |
| Mid   | 1472      | 1246     | 38736        | 23             | 4     | 1856                 |
| Far   | 248       | 380      | 10608        | 16             | 3     | 296                  |

Run `npx vitest run tests/integration/assets/furniture-gallery.test.ts -t "sofa"` from the repository root. For the frame, start `npm run dev` and open `/models.html?model=furniture%2Fsofa`. Select the example, Studio at 1.10, grid off, Perspective, and wait for a complete paint. The [pack notes](../../catalog/README.md) document the camera, supported guarantees and exclusions.

### Optional native Site rest supplier

[`furnish-lounge:Sofa`](../../site-lounge.ts) is an independently enrolled
supplier of the ordinary `site:Rest` role. A fitted Building or Level can
offer its real floor through `site:servedBy`. The pack projects separate
period, richness and hue inputs into the same dimensions, cushion count,
arm section, scroll size, tufting, turn relief and material controls
described above. It never matches an example name. The optional namespace
does not replace the native Gallery recipe, existing Furniture readers or
the active catalog.

For the measured fitted-home combination, register the explicit package
through the usual host installation:
`installSiteProviders([fitDwelling(partitions), tabletopFurniture, loungeSite])`,
where `loungeSite` is exported by `@scenurgy/furniture-pack/site-lounge`.
The checked lock is
`f0cd440db08abdc0d22d69b859e7d9d90eafd8b75a275513550fbb5a328d6bb7`.
The exact optional link also admits the
[editable lounge example](../../../../apps/client/player/examples/native-lounge.json)
through Custom presets. It does not change Standard, the default provider
roster, or the available authoring tools.

The [focused generation test](../../../../tests/integration/generation/site-native-lounge.test.ts)
recovers a two-bay and a four-bay sofa over separate retained fitted
floors, checks their actual feet, both Site detail tiers, and independent
Havok and optical cushion hits. A smaller occupied room zone accepts an
abstract rest supplier, but will not substitute it for a hard sofa pin.
This checks static rest furniture, not animation or sitting simulation.

Reproduce locally with
`npx vitest run tests/integration/generation/site-native-lounge.test.ts --minWorkers=1 --maxWorkers=1 --no-file-parallelism`.

## Native Models review

![Rolled-arm sofa · Club · native Babylon HD](context.jpg)

**Rolled-arm sofa · Club** · 4,656 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
