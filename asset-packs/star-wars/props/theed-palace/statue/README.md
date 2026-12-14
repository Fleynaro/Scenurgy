# Hooded votive

![Hooded votive · Ultra geometry, HD material, Near](ultra.jpg)

A second carved ridge traces the hood opening. A turned hem and curved mantle folds frame the base without widening the foot.
[Compare geometry tiers and costs](../README.md#close-inspection).

![Hooded votive · Northern Hall · Babylon HD, deck](hd.jpg)

The face opening and folded sleeves stay darker than the exposed robe. Inspect the relief at the edge of the hood under different lighting modes.

[Reproduce this view and compare LOD costs](../../README.md#native-gallery-review).

[Palace props](../README.md) · [Builder](index.ts) · `/models.html?model=star-wars%2Ftheed-statue`

Static carved stone for an architectural niche, not a rigged actor. The raised folds, offset sleeve profiles, projecting brow and recessed shadow provide relief. Removing the processional rod leaves the figure and its clasped hands. The rod is part of the carving, not an interactive accessory.

![Three Hooded votive presets in the Models viewer](examples.jpg)

From left to right: **Northern Hall**: Pale sentinel carved from one colour of stone. **Ceremonial**: Dark mineral folds with a bronze staff. **Archive niche**: Small votive without a rod.

## Controls

Lengths under Size are metres. Other geometry coefficients are fractions in the local profile, not metres. Counts are integers. The editor also exposes `lod` (near / mid / far), separate from saved construction.

| Field     | Default    | Range / step       | Purpose          |
| --------- | ---------- | ------------------ | ---------------- |
| `width`   | `0.9`      | 0.54–1.35 / 0.01   | width (m)        |
| `height`  | `2.54`     | 1.52–3.81 / 0.01   | height (m)       |
| `depth`   | `0.88`     | 0.53–1.32 / 0.01   | depth (m)        |
| `foot`    | `0.048`    | 0.03–0.12 / 0.001  | Socle height     |
| `flare`   | `0.397`    | 0.34–0.44 / 0.001  | Hem spread       |
| `taper`   | `0.277`    | 0.22–0.33 / 0.001  | Waist spread     |
| `folds`   | `8`        | 3–12 / 1           | Mantle folds     |
| `hood`    | `0.234`    | 0.19–0.28 / 0.001  | Hood half-width  |
| `opening` | `0.136`    | 0.09–0.165 / 0.001 | Hood opening     |
| `staff`   | `true`     | on / off           | Processional rod |
| `bronze`  | `false`    | on / off           | Bronze rod       |
| `flutes`  | `true`     | on / off           | Raised pleats    |
| `stone`   | `0xc6b693` | sRGB8 integer      | stone colour     |
| `dark`    | `0x605847` | sRGB8 integer      | dark colour      |
| `trim`    | `0xa6936b` | sRGB8 integer      | trim colour      |
| `polish`  | `0.36`     | 0–1 / 0.01         | Polish           |
| `wear`    | `0.15`     | 0–1 / 0.01         | Patina           |

## Placement and detail

`star-wars:palace.makeStatue` → `star-wars:palace.Statue`. Required floor datum and 1 load-bearing contact (4807 N total nominal load). 23 part records and 3 static collision boxes. The [placement API](../README.md#placement) does not import hall geometry.

![Orthographic comparison and three LODs](views.jpg)

Top: front, rear, left and right. Bottom: plan, then near, mid and far using the same perspective and default controls. These are Models captures, not the source reference.

| LOD | Triangles | Vertices | Buffer bytes | Draws | Visible parts |
| --- | --------: | -------: | -----------: | ----: | ------------: |
| 0   |      1640 |     3722 |        99168 |     2 |            22 |
| 1   |       736 |     1642 |        43824 |     2 |            18 |
| 2   |       372 |      780 |        20952 |     2 |            14 |

Measured on the first preset. Buffers include indexed positions, normals and indices. See [verification](../README.md#verification) for capture conditions and limitations.
