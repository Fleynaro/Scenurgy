# Palace throne

![Palace throne · Ultra geometry, HD material, Near](ultra.jpg)

Each segment has a convex face with a rolled return. The welt follows the arch, and the fluted posts stop below the medallions.
[Compare geometry tiers and costs](../README.md#close-inspection).

![Palace throne · Council throne · Babylon HD, deck](hd.jpg)

Compare the red upholstery with the curved outer shell. The seat uses a fine procedural weave; the mineral surround receives a separate grain.

![Palace throne · Council throne · Babylon HD, detail](hd-detail.jpg)

At this distance the cushion weave and the smaller, irregular shell grain separate. The incised dark emblem is visible in the foreground.

[Reproduce this view and compare LOD costs](../../README.md#native-gallery-review).

[Palace props](../README.md) · [Builder](index.ts) · `/models.html?model=star-wars%2Ftheed-throne`

The arch spring line and the seat rise are independent. A stone support encloses a recessed roundel. Each upholstered sector is a real closed annular strip with an angular reveal rather than an image printed on the back. Try increasing the sector count while narrowing the seams. The paired front medallions and the gilt borders are separate controls.

![Three Palace throne presets in the Models viewer](examples.jpg)

From left to right: **Council throne**: Warm stone with a seven-part scarlet arch. **Evening audience**: Tall indigo velvet, gilt arm inserts and narrow ribs. **Sandstone seat**: Low broad back, olive upholstery and a single plinth.

## Controls

Lengths under Size are metres. Other geometry coefficients are fractions in the local profile, not metres. Counts are integers. The editor also exposes `lod` (near / mid / far), separate from saved construction.

| Field       | Default    | Range / step       | Purpose              |
| ----------- | ---------- | ------------------ | -------------------- |
| `width`     | `2.08`     | 1.25–3.12 / 0.01   | width (m)            |
| `height`    | `1.82`     | 1.09–2.73 / 0.01   | height (m)           |
| `depth`     | `1.46`     | 0.88–2.19 / 0.01   | depth (m)            |
| `seat`      | `0.312`    | 0.25–0.36 / 0.001  | Seat height fraction |
| `spring`    | `0.537`    | 0.46–0.59 / 0.001  | Arch spring line     |
| `petals`    | `7`        | 5–16 / 1           | Segment count        |
| `ring`      | `0.61`     | 0.46–0.76 / 0.01   | Inner bow radius     |
| `seamWidth` | `0.043`    | 0.015–0.11 / 0.001 | Joint fraction       |
| `reveal`    | `0.042`    | 0.02–0.085 / 0.001 | Outer stone reveal   |
| `armWidth`  | `0.168`    | 0.13–0.21 / 0.001  | Arm width            |
| `disk`      | `true`     | on / off           | Medallions           |
| `steps`     | `3`        | 1–5 / 1            | Plinth courses       |
| `gilding`   | `false`    | on / off           | Gilt springing       |
| `stone`     | `0xc3a875` | sRGB8 integer      | stone colour         |
| `trim`      | `0x91733c` | sRGB8 integer      | trim colour          |
| `dark`      | `0x453a2a` | sRGB8 integer      | dark colour          |
| `cloth`     | `0x9f3c22` | sRGB8 integer      | cloth colour         |
| `seam`      | `0x5b2119` | sRGB8 integer      | seam colour          |
| `polish`    | `0.36`     | 0–1 / 0.01         | Polish               |
| `wear`      | `0.15`     | 0–1 / 0.01         | Patina               |

## Placement and detail

`star-wars:palace.makeThrone` → `star-wars:palace.Throne`. Required floor datum and 1 load-bearing contact (2060 N total nominal load). 28 part records and 6 static collision boxes. The [placement API](../README.md#placement) does not import hall geometry.

![Orthographic comparison and three LODs](views.jpg)

Top: front, rear, left and right. Bottom: plan, then near, mid and far using the same perspective and default controls. These are Models captures, not the source reference.

| LOD | Triangles | Vertices | Buffer bytes | Draws | Visible parts |
| --- | --------: | -------: | -----------: | ----: | ------------: |
| 0   |      1696 |     4002 |       106224 |     5 |            27 |
| 1   |       992 |     2354 |        62448 |     4 |            25 |
| 2   |       640 |     1530 |        40560 |     4 |            22 |

Measured on the first preset. Buffers include indexed positions, normals and indices. See [verification](../README.md#verification) for capture conditions and limitations.
