# Wing console

![Wing console · Side station · Babylon HD, deck](hd.jpg)

The panels form a shallow arc above the cylindrical support. The bright end cap is separate from the three front displays.

[Reproduce this view and compare LOD costs](../../README.md#native-gallery-review).

[Observation deck props](../README.md) · [Builder](index.ts) · `/models.html?model=star-wars%2Fhand-wing-console`

A separate low fitting for a side platform. This is not a Power Core terminal scaled down: its fluted pedestal supports a segmented arc around the operator at +Z. Neighbouring panel wedges share radial boundaries; their gauges sit on the actual slope. The outer facets each carry a separately pickable warm strip. The active display count cannot exceed the physical number of panels; any additional request saturates at that count. The lamps, small tray, raised belt and ribs are independent.

![Three Wing console presets in the Models viewer](examples.jpg)

From left to right: **Side station**: Low dark drum and a five-piece, red and blue console. **Lookout**: High, pale seven-panel arc with a long amber display bank. **Night shift**: Low-profile slate housing with a single dim readout.

## Controls

Lengths under Size are metres. Other shape controls are normalized to the labelled model axes, except for degrees where specified. Counts are integers. The editor also exposes `lod` (near / mid / far), separate from saved construction.

| Field       | Default    | Range / step        | Purpose              |
| ----------- | ---------- | ------------------- | -------------------- |
| `width`     | `1.95`     | 1.17–2.93 / 0.01    | width (m)            |
| `height`    | `1.27`     | 0.76–1.91 / 0.01    | height (m)           |
| `depth`     | `1.15`     | 0.69–1.73 / 0.01    | depth (m)            |
| `banks`     | `5`        | 3–9 / 1             | Panel count          |
| `sweep`     | `218`      | 148–246 / 1         | Wrap angle (degrees) |
| `throat`    | `0.231`    | 0.182–0.288 / 0.001 | Inner lip radius     |
| `tilt`      | `0.126`    | 0.052–0.179 / 0.001 | Outer lip rise       |
| `skirt`     | `0.1`      | 0.069–0.143 / 0.001 | Console fascia depth |
| `plinth`    | `0.21`     | 0.151–0.23 / 0.001  | Pedestal radius      |
| `flutes`    | `10`       | 0–14 / 1            | Pedestal ribs        |
| `belt`      | `true`     | on / off            | Upper band           |
| `shelf`     | `true`     | on / off            | Inset work tray      |
| `lamps`     | `true`     | on / off            | Outer strip lights   |
| `displays`  | `3`        | 1–7 / 1             | Live colour panels   |
| `rows`      | `5`        | 1–8 / 1             | Traces per panel     |
| `keys`      | `7`        | 2–10 / 1            | Keys per panel       |
| `shell`     | `0x374655` | sRGB8 integer       | shell colour         |
| `shadow`    | `0x11192b` | sRGB8 integer       | shadow colour        |
| `trim`      | `0x9398a6` | sRGB8 integer       | trim colour          |
| `blue`      | `0x3b65ad` | sRGB8 integer       | blue colour          |
| `warm`      | `0xffe8b7` | sRGB8 integer       | warm colour          |
| `lamp`      | `0xd02e38` | sRGB8 integer       | lamp colour          |
| `intensity` | `0.84`     | 0–1 / 0.01          | Lens emission        |
| `polish`    | `0.36`     | 0–1 / 0.01          | Polish               |
| `wear`      | `0.15`     | 0–1 / 0.01          | Patina               |

## Placement and detail

`star-wars:hand.makeWingConsole` → `star-wars:hand.WingConsole`. Required floor datum and 1 load-bearing contact (1226 N total nominal load). 122 part records and 8 static collision boxes. The [placement API](../README.md#placement) does not import hall geometry.

![Orthographic comparison and three LODs](views.jpg)

Top: front, rear, left and right. Bottom: plan, then near, mid and far using the same perspective and default controls. These are Models captures, not the source reference.

| LOD | Triangles | Vertices | Buffer bytes | Draws | Visible parts |
| --- | --------: | -------: | -----------: | ----: | ------------: |
| 0   |      3340 |     7576 |       201864 |     6 |           121 |
| 1   |      1436 |     3368 |        89448 |     6 |            59 |
| 2   |       448 |     1012 |        26976 |     4 |            24 |

Measured on the first preset. Buffers include indexed positions, normals and indices. See [verification](../README.md#verification) for capture conditions and limitations.
