# Council desk

![Council desk · Ultra geometry, HD material, Near](ultra.jpg)

Follow the ribs from the plinth to the underside of the slab. They lean with the curved apron and leave the operator’s recess open.
[Compare geometry tiers and costs](../README.md#close-inspection).

![Council desk · Royal council · Babylon HD, deck](hd.jpg)

The bowed desk front has a deliberate contrasting triangular inset. The surrounding stone and narrow metallic line catch the light differently.

[Reproduce this view and compare LOD costs](../../README.md#native-gallery-review).

[Palace props](../README.md) · [Builder](index.ts) · `/models.html?model=star-wars%2Ftheed-council-desk`

The occupant sits on the −Z side; face the desk and the throne in the same direction. A half-ellipse gives the top its open recess. The pointed apron is a tapered strip below just the front arc, not a cone filling the opening. The body and slab use short collision spans so the recess stays open. Extend the side piers for deeper returns or remove the apron to expose the curved body.

![Three Council desk presets in the Models viewer](examples.jpg)

From left to right: **Royal council**: Concave stone desk with a pointed charcoal apron. **Blue onyx**: A broad blue-green slab with a heavier apron. **Audience rail**: Open front and shallow returns, without metallic stringing.

## Controls

Lengths under Size are metres. Other geometry coefficients are fractions in the local profile, not metres. Counts are integers. The editor also exposes `lod` (near / mid / far), separate from saved construction.

| Field         | Default    | Range / step        | Purpose                |
| ------------- | ---------- | ------------------- | ---------------------- |
| `width`       | `3.22`     | 1.93–4.83 / 0.01    | width (m)              |
| `height`      | `0.86`     | 0.52–1.29 / 0.01    | height (m)             |
| `depth`       | `1.7`      | 1.02–2.55 / 0.01    | depth (m)              |
| `cutout`      | `0.48`     | 0.37–0.64 / 0.01    | Inner opening fraction |
| `radius`      | `0.345`    | 0.31–0.395 / 0.001  | Bow half-span          |
| `slab`        | `0.096`    | 0.06–0.16 / 0.001   | Slab thickness         |
| `returnDepth` | `0.37`     | 0.31–0.49 / 0.01    | Side pier depth        |
| `endWidth`    | `0.221`    | 0.212–0.285 / 0.001 | End cap width          |
| `cone`        | `true`     | on / off            | Projecting apron       |
| `taper`       | `0.06`     | 0.04–0.62 / 0.01    | Apron toe width        |
| `vein`        | `true`     | on / off            | Top inlay              |
| `base`        | `true`     | on / off            | Shoe moulding          |
| `stone`       | `0xb59b70` | sRGB8 integer       | stone colour           |
| `trim`        | `0xa68952` | sRGB8 integer       | trim colour            |
| `dark`        | `0x403327` | sRGB8 integer       | dark colour            |
| `polish`      | `0.36`     | 0–1 / 0.01          | Polish                 |
| `wear`        | `0.15`     | 0–1 / 0.01          | Patina                 |

## Placement and detail

`star-wars:palace.makeCouncilDesk` → `star-wars:palace.CouncilDesk`. Required floor datum and 1 load-bearing contact (3335 N total nominal load). 15 part records and 22 static collision boxes. The [placement API](../README.md#placement) does not import hall geometry.

![Orthographic comparison and three LODs](views.jpg)

Top: front, rear, left and right. Bottom: plan, then near, mid and far using the same perspective and default controls. These are Models captures, not the source reference.

| LOD | Triangles | Vertices | Buffer bytes | Draws | Visible parts |
| --- | --------: | -------: | -----------: | ----: | ------------: |
| 0   |      2096 |     4288 |       115488 |     3 |            14 |
| 1   |       980 |     2056 |        55224 |     3 |            11 |
| 2   |       364 |      792 |        21192 |     2 |             7 |

Measured on the first preset. Buffers include indexed positions, normals and indices. See [verification](../README.md#verification) for capture conditions and limitations.
