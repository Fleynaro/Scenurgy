# Foyer urn

![Foyer urn · Ultra geometry, HD material, Near](ultra.jpg)

The shoulder follows a smooth axial profile. Eight shallow channels fade back into the stone before the raised collar.
[Compare geometry tiers and costs](../README.md#close-inspection).

![Foyer urn · Stair finial · Babylon HD, deck](hd.jpg)

Switch the light from Studio to Day to inspect the shoulder. The surface grain is evaluated in object metres and fades with distance rather than stretching over the plinth.

[Reproduce this view and compare LOD costs](../../README.md#native-gallery-review).

[Palace props](../README.md) · [Builder](index.ts) · `/models.html?model=star-wars%2Ftheed-urn`

The stair ornament has a capped crown rather than an open container. Adjust the toe, shoulder station and crown radius separately for full or tapered profiles. A short dark seat between vessel and plinth is retained even at the coarsest level. The stone or metal bands are independent of the pedestal outline.

![Three Foyer urn presets in the Models viewer](examples.jpg)

From left to right: **Stair finial**: Matte stone drop on a square base. **Gallery krater**: Light glaze with a gilt collar and stepped circular foot. **Onyx post**: Squat dark body and wide shoulders.

## Controls

Lengths under Size are metres. Other geometry coefficients are fractions in the local profile, not metres. Counts are integers. The editor also exposes `lod` (near / mid / far), separate from saved construction.

| Field       | Default    | Range / step      | Purpose          |
| ----------- | ---------- | ----------------- | ---------------- |
| `width`     | `0.41`     | 0.25–0.61 / 0.01  | width (m)        |
| `height`    | `0.58`     | 0.35–0.87 / 0.01  | height (m)       |
| `depth`     | `0.41`     | 0.25–0.61 / 0.01  | depth (m)        |
| `plinth`    | `0.18`     | 0.08–0.26 / 0.01  | Pedestal height  |
| `base`      | `0.83`     | 0.68–1 / 0.01     | Pedestal span    |
| `toe`       | `0.215`    | 0.14–0.34 / 0.005 | Foot radius      |
| `shoulder`  | `0.726`    | 0.62–0.8 / 0.001  | Shoulder station |
| `crown`     | `0.22`     | 0.14–0.37 / 0.01  | Crown radius     |
| `roundBase` | `false`    | on / off          | Turned pedestal  |
| `lip`       | `false`    | on / off          | Raised collar    |
| `gilt`      | `false`    | on / off          | Brass bands      |
| `stone`     | `0x887456` | sRGB8 integer     | stone colour     |
| `dark`      | `0x665741` | sRGB8 integer     | dark colour      |
| `trim`      | `0xb6905b` | sRGB8 integer     | trim colour      |
| `polish`    | `0.36`     | 0–1 / 0.01        | Polish           |
| `wear`      | `0.15`     | 0–1 / 0.01        | Patina           |

## Placement and detail

`star-wars:palace.makeUrn` → `star-wars:palace.Urn`. Required floor datum and 1 load-bearing contact (78 N total nominal load). 4 part records and 2 static collision boxes. The [placement API](../README.md#placement) does not import hall geometry.

![Orthographic comparison and three LODs](views.jpg)

Top: front, rear, left and right. Bottom: plan, then near, mid and far using the same perspective and default controls. These are Models captures, not the source reference.

| LOD | Triangles | Vertices | Buffer bytes | Draws | Visible parts |
| --- | --------: | -------: | -----------: | ----: | ------------: |
| 0   |       704 |     1536 |        41088 |     2 |             3 |
| 1   |       368 |      808 |        21600 |     2 |             3 |
| 2   |       200 |      444 |        11856 |     2 |             3 |

Measured on the first preset. Buffers include indexed positions, normals and indices. See [verification](../README.md#verification) for capture conditions and limitations.
