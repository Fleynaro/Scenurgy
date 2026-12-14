# Palace sconce

![Palace sconce · Ultra geometry, HD material, Near](ultra.jpg)

Look at the ribbed stone cuff between the annular mouldings. The two opal diffusers still share their original emission setting.
[Compare geometry tiers and costs](../README.md#close-inspection).

![Palace sconce · Marble column · Babylon HD, deck](hd.jpg)

The opal housing remains luminous above and below the dark wall bracket. It does not contribute a painted pool of light to any wall.

[Reproduce this view and compare LOD costs](../../README.md#native-gallery-review).

[Palace props](../README.md) · [Builder](index.ts) · `/models.html?model=star-wars%2Ftheed-sconce`

The origin is the centre of the mounting plate on the wall, not the floor. Its +Z axis points into the room. The upper and lower opal diffusers are separately pickable. Emission affects the visible finish, not illumination of the surrounding scene. Set intensity to zero for an unlit fitting.

![Three Palace sconce presets in the Models viewer](examples.jpg)

From left to right: **Marble column**: Ivory double-ended fixture. **Blue hour**: Cool, narrow light with dark cuffs. **Unlit bronze**: Opaque, non-emitting milk glass.

## Controls

Lengths under Size are metres. Other geometry coefficients are fractions in the local profile, not metres. Counts are integers. The editor also exposes `lod` (near / mid / far), separate from saved construction.

| Field       | Default    | Range / step       | Purpose         |
| ----------- | ---------- | ------------------ | --------------- |
| `width`     | `0.2`      | 0.12–0.3 / 0.01    | width (m)       |
| `height`    | `1.16`     | 0.7–1.74 / 0.01    | height (m)      |
| `depth`     | `0.28`     | 0.17–0.42 / 0.01   | depth (m)       |
| `intensity` | `1.1`      | 0–3 / 0.01         | Opal emission   |
| `belt`      | `0.146`    | 0.08–0.26 / 0.001  | Belt height     |
| `bulb`      | `0.43`     | 0.28–0.46 / 0.01   | Diffuser radius |
| `end`       | `0.069`    | 0.035–0.12 / 0.001 | Cap rise        |
| `studs`     | `true`     | on / off           | Plate studs     |
| `bands`     | `2`        | 0–4 / 1            | End bands       |
| `stem`      | `0.17`     | 0.12–0.22 / 0.01   | Stem width      |
| `stone`     | `0x988267` | sRGB8 integer      | stone colour    |
| `glow`      | `0xffe7b2` | sRGB8 integer      | glow colour     |
| `trim`      | `0xb79c66` | sRGB8 integer      | trim colour     |
| `dark`      | `0x564732` | sRGB8 integer      | dark colour     |
| `polish`    | `0.36`     | 0–1 / 0.01         | Polish          |
| `wear`      | `0.15`     | 0–1 / 0.01         | Patina          |

## Placement and detail

`star-wars:palace.makeSconce` → `star-wars:palace.Sconce`. Required rear plate, no floor support. 12 part records and 4 static collision boxes. The [placement API](../README.md#placement) does not import hall geometry.

![Orthographic comparison and three LODs](views.jpg)

Top: front, rear, left and right. Bottom: plan, then near, mid and far using the same perspective and default controls. These are Models captures, not the source reference.

| LOD | Triangles | Vertices | Buffer bytes | Draws | Visible parts |
| --- | --------: | -------: | -----------: | ----: | ------------: |
| 0   |      1164 |     2712 |        72072 |     4 |            11 |
| 1   |       476 |     1088 |        28968 |     4 |             7 |
| 2   |       212 |      476 |        12696 |     3 |             5 |

Measured on the first preset. Buffers include indexed positions, normals and indices. See [verification](../README.md#verification) for capture conditions and limitations.
