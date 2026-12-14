# Observation seat

![Observation seat · General’s quarters · Babylon HD, deck](hd.jpg)

The padded centre is deliberately darker than its rigid surround. Look for the separate blue and amber controls on the broad armrests.

[Reproduce this view and compare LOD costs](../../README.md#native-gallery-review).

[Observation deck props](../README.md) · [Builder](index.ts) · `/models.html?model=star-wars%2Fhand-observation-seat`

A short cylindrical foot, stepped seat pan, folded side cheeks and raked back. Back padding, gills and border follow the same rake transform. The head pad, upholstery courses, arm inlays and indicator count can all change without replacing the frame. No actor, restraint, floor ring or dais is included. Align +Z with the desired gaze direction.

![Three Observation seat presets in the Models viewer](examples.jpg)

From left to right: **General’s quarters**: Dark split shell and recessed high back. **Visitor**: Low chair with broad rust-coloured pad and no headrest. **Ceremonial**: Tall silver arms, blue pads and amber indicators.

## Controls

Lengths under Size are metres. Other shape controls are normalized to the labelled model axes, except for degrees where specified. Counts are integers. The editor also exposes `lod` (near / mid / far), separate from saved construction.

| Field       | Default    | Range / step        | Purpose              |
| ----------- | ---------- | ------------------- | -------------------- |
| `width`     | `1.4`      | 0.84–2.1 / 0.01     | width (m)            |
| `height`    | `1.9`      | 1.14–2.85 / 0.01    | height (m)           |
| `depth`     | `1.5`      | 0.9–2.25 / 0.01     | depth (m)            |
| `rise`      | `0.29`     | 0.234–0.365 / 0.001 | Seat elevation       |
| `pivot`     | `0.244`    | 0.169–0.292 / 0.001 | Pedestal radius      |
| `rake`      | `0.12`     | 0.017–0.189 / 0.001 | Back rake per height |
| `crown`     | `0.276`    | 0.235–0.376 / 0.001 | Crown half-width     |
| `bevel`     | `0.072`    | 0.047–0.115 / 0.001 | Crown cut            |
| `padWidth`  | `0.65`     | 0.45–0.73 / 0.01    | Insert width         |
| `head`      | `true`     | on / off            | Head cushion         |
| `bands`     | `4`        | 1–7 / 1             | Upholstery courses   |
| `arm`       | `0.159`    | 0.097–0.218 / 0.001 | Arm height           |
| `reach`     | `0.42`     | 0.26–0.5 / 0.01     | Arm reach            |
| `inlays`    | `true`     | on / off            | Arm inlays           |
| `markers`   | `3`        | 0–6 / 1             | Arm indicator count  |
| `fins`      | `4`        | 0–8 / 1             | Rear gills           |
| `shell`     | `0x40434c` | sRGB8 integer       | shell colour         |
| `trim`      | `0x6b7081` | sRGB8 integer       | trim colour          |
| `shadow`    | `0x1a2029` | sRGB8 integer       | shadow colour        |
| `cushion`   | `0x252531` | sRGB8 integer       | cushion colour       |
| `blue`      | `0x4466dd` | sRGB8 integer       | blue colour          |
| `mark`      | `0xd88a42` | sRGB8 integer       | mark colour          |
| `intensity` | `0.84`     | 0–1 / 0.01          | Lens emission        |
| `polish`    | `0.36`     | 0–1 / 0.01          | Polish               |
| `wear`      | `0.15`     | 0–1 / 0.01          | Patina               |

## Placement and detail

`star-wars:hand.makeObservationSeat` → `star-wars:hand.ObservationSeat`. Required floor datum and 1 load-bearing contact (961 N total nominal load). 38 part records and 12 static collision boxes. The [placement API](../README.md#placement) does not import hall geometry.

![Orthographic comparison and three LODs](views.jpg)

Top: front, rear, left and right. Bottom: plan, then near, mid and far using the same perspective and default controls. These are Models captures, not the source reference.

| LOD | Triangles | Vertices | Buffer bytes | Draws | Visible parts |
| --- | --------: | -------: | -----------: | ----: | ------------: |
| 0   |       980 |     2276 |        60504 |     6 |            37 |
| 1   |       720 |     1692 |        44928 |     6 |            30 |
| 2   |       420 |     1020 |        27000 |     4 |            16 |

Measured on the first preset. Buffers include indexed positions, normals and indices. See [verification](../README.md#verification) for capture conditions and limitations.
