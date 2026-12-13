# Tactical table

![Tactical table · Observation deck · Babylon HD, deck](hd.jpg)

The operator flank and both ends of the table are visible together. Compare the illuminated panel markings with the darker support rails beneath them.

[Reproduce this view and compare LOD costs](../../README.md#native-gallery-review).

[Observation deck props](../README.md) · [Builder](index.ts) · `/models.html?model=star-wars%2Fhand-tactical-table`

The long axis is +Z. The split leaves and paired displays sit on a tapered central keel. A quarter-elliptical strut supports each chair directly from its own deck shoe. Turn leftSeat and rightSeat on or off separately: each removes its assigned back, arch, pads, pick surfaces, contacts and collision proxies. The middle table stays where it was. Unlike width, span controls just the depth of the work leaves. The two sloped displays use one screen frame per bay so each dial, line and key follows the new incline.

![Three Tactical table presets in the Models viewer](examples.jpg)

From left to right: **Observation deck**: Bilateral terminals and two curved-foot attendant seats. **Two desks**: Flat brass work surfaces on a short unseated table. **Single operator**: Long cyan-green bank with the starboard seat only.

## Controls

Lengths under Size are metres. Other shape controls are normalized to the labelled model axes, except for degrees where specified. Counts are integers. The editor also exposes `lod` (near / mid / far), separate from saved construction.

| Field       | Default    | Range / step        | Purpose                |
| ----------- | ---------- | ------------------- | ---------------------- |
| `width`     | `4.1`      | 2.46–6.15 / 0.01    | width (m)              |
| `height`    | `1.32`     | 0.79–1.98 / 0.01    | height (m)             |
| `depth`     | `3.5`      | 2.1–5.25 / 0.01     | depth (m)              |
| `desk`      | `0.587`    | 0.538–0.642 / 0.001 | Work surface elevation |
| `span`      | `0.19`     | 0.16–0.222 / 0.001  | Leaf half-span         |
| `shoulder`  | `0.313`    | 0.23–0.351 / 0.001  | End taper station      |
| `thickness` | `0.074`    | 0.047–0.108 / 0.001 | Leaf thickness         |
| `rail`      | `0.036`    | 0.026–0.052 / 0.001 | Spine half-width       |
| `panels`    | `3`        | 1–5 / 1             | Display bays per side  |
| `tilt`      | `0.047`    | 0.026–0.064 / 0.001 | Instrument rake        |
| `meters`    | `0.177`    | 0.119–0.218 / 0.001 | Panel height           |
| `traces`    | `4`        | 1–8 / 1             | Signal traces          |
| `keys`      | `6`        | 2–9 / 1             | Keys per row           |
| `vents`     | `5`        | 0–9 / 1             | End grille slots       |
| `leftSeat`  | `true`     | on / off            | Port seat              |
| `rightSeat` | `true`     | on / off            | Starboard seat         |
| `clearance` | `0.33`     | 0.315–0.365 / 0.001 | Seat back offset       |
| `rise`      | `0.353`    | 0.32–0.393 / 0.001  | Cushion elevation      |
| `ribs`      | `7`        | 0–12 / 1            | Foot flutes            |
| `markers`   | `5`        | 0–9 / 1             | Guide lights           |
| `rests`     | `true`     | on / off            | Arm rails              |
| `shell`     | `0x44515d` | sRGB8 integer       | shell colour           |
| `shadow`    | `0x1a2332` | sRGB8 integer       | shadow colour          |
| `trim`      | `0x929797` | sRGB8 integer       | trim colour            |
| `cushion`   | `0x303d49` | sRGB8 integer       | cushion colour         |
| `warm`      | `0xffebbf` | sRGB8 integer       | warm colour            |
| `blue`      | `0x4966c7` | sRGB8 integer       | blue colour            |
| `mark`      | `0x4ec792` | sRGB8 integer       | mark colour            |
| `intensity` | `0.84`     | 0–1 / 0.01          | Lens emission          |
| `polish`    | `0.36`     | 0–1 / 0.01          | Polish                 |
| `wear`      | `0.15`     | 0–1 / 0.01          | Patina                 |

## Placement and detail

`star-wars:hand.makeTacticalTable` → `star-wars:hand.TacticalTable`. Required floor datum and 3 load-bearing contacts (3257 N total nominal load). 230 part records and 34 static collision boxes. The [placement API](../README.md#placement) does not import hall geometry.

![Orthographic comparison and three LODs](views.jpg)

Top: front, rear, left and right. Bottom: plan, then near, mid and far using the same perspective and default controls. These are Models captures, not the source reference.

| LOD | Triangles | Vertices | Buffer bytes | Draws | Visible parts |
| --- | --------: | -------: | -----------: | ----: | ------------: |
| 0   |      8264 |    18544 |       494640 |     7 |           229 |
| 1   |      2936 |     6736 |       179280 |     7 |           129 |
| 2   |       884 |     2056 |        54648 |     4 |            38 |

Measured on the first preset. Buffers include indexed positions, normals and indices. See [verification](../README.md#verification) for capture conditions and limitations.
