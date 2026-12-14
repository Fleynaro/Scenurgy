# High-back chair

![High-back chair · Ultra geometry, HD material, Near](ultra.jpg)

Rounded seat courses, individually quilted back channels and upholstery buttons follow the seat and piping controls.
[Compare geometry tiers and costs](../README.md#close-inspection).

![High-back chair · Throne room · Babylon HD, deck](hd.jpg)

The tall cushion and the dark curved arms use different surface responses. The cloth detail applies to the upholstery, not to the wooden supports.

[Reproduce this view and compare LOD costs](../../README.md#native-gallery-review).

[Palace props](../README.md) · [Builder](index.ts) · `/models.html?model=star-wars%2Ftheed-high-back-chair`

A shallow peaked timber frame holds the tall fabric insert. Each arm scroll bends in the side plane, returning to the cushion rather than ending at the back. Four tiny turned feet carry the load. Switch off both arms and the rear insert to see the uncovered frame; the cushion courses are not part of the feet.

![Three High-back chair presets in the Models viewer](examples.jpg)

From left to right: **Throne room**: Ochre seat and dark curved arms. **Queen's gallery**: Slim high crest, wine velvet and brass feet. **Waiting room**: Low, broad and armless with an exposed rear frame.

## Controls

Lengths under Size are metres. Other geometry coefficients are fractions in the local profile, not metres. Counts are integers. The editor also exposes `lod` (near / mid / far), separate from saved construction.

| Field       | Default    | Range / step      | Purpose              |
| ----------- | ---------- | ----------------- | -------------------- |
| `width`     | `0.74`     | 0.44–1.11 / 0.01  | width (m)            |
| `height`    | `1.78`     | 1.07–2.67 / 0.01  | height (m)           |
| `depth`     | `0.76`     | 0.46–1.14 / 0.01  | depth (m)            |
| `seat`      | `0.31`     | 0.25–0.4 / 0.01   | Seat height fraction |
| `crest`     | `0.026`    | 0.01–0.08 / 0.001 | Back crown rise      |
| `border`    | `0.039`    | 0.025–0.1 / 0.001 | Frame reveal         |
| `foot`      | `0.201`    | 0.14–0.26 / 0.001 | Foot diameter        |
| `piping`    | `4`        | 1–7 / 1           | Cushion courses      |
| `arms`      | `true`     | on / off          | Curled armrests      |
| `armHeight` | `0.113`    | 0.08–0.16 / 0.001 | Arm rise             |
| `brass`     | `false`    | on / off          | Foot ferrules        |
| `pad`       | `true`     | on / off          | Rear padded insert   |
| `dark`      | `0x39261a` | sRGB8 integer     | dark colour          |
| `cloth`     | `0xc99a47` | sRGB8 integer     | cloth colour         |
| `seam`      | `0xab7832` | sRGB8 integer     | seam colour          |
| `trim`      | `0xac854f` | sRGB8 integer     | trim colour          |
| `polish`    | `0.36`     | 0–1 / 0.01        | Polish               |
| `wear`      | `0.15`     | 0–1 / 0.01        | Patina               |

## Placement and detail

`star-wars:palace.makeHighBackChair` → `star-wars:palace.HighBackChair`. Required floor datum and 4 load-bearing contacts (235 N total nominal load). 21 part records and 8 static collision boxes. The [placement API](../README.md#placement) does not import hall geometry.

![Orthographic comparison and three LODs](views.jpg)

Top: front, rear, left and right. Bottom: plan, then near, mid and far using the same perspective and default controls. These are Models captures, not the source reference.

| LOD | Triangles | Vertices | Buffer bytes | Draws | Visible parts |
| --- | --------: | -------: | -----------: | ----: | ------------: |
| 0   |       956 |     2158 |        57528 |     4 |            20 |
| 1   |       612 |     1406 |        37416 |     3 |            18 |
| 2   |       308 |      670 |        17928 |     2 |            14 |

Measured on the first preset. Buffers include indexed positions, normals and indices. See [verification](../README.md#verification) for capture conditions and limitations.
