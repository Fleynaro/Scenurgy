# Observation beacon

![Observation beacon · Window triplet · Babylon HD, deck](hd.jpg)

The three staggered red inserts stand above the feet. The gaps between the dark braces should survive down to the lower edge of the illuminated run.

[Reproduce this view and compare LOD costs](../../README.md#native-gallery-review).

[Observation deck props](../README.md) · [Builder](index.ts) · `/models.html?model=star-wars%2Fhand-beacon-stand`

One stand with three separate bearing shoes. Place two instances to flank a seat. The centre lens is highest in the reference arrangement. Set stagger to zero for a straight row; lamp spacing and changing lens count jointly limit the glass radius so neighbouring tubes cannot overlap. Each lamp has its own riser, lens and end caps. The diamond guards are shaped strips, not a decal. The offset guide light and end highlights can be toggled independently. Emission is a visible finish, not a light source.

![Three Observation beacon presets in the Models viewer](examples.jpg)

From left to right: **Window triplet**: Three ruby stems with a raised middle light. **Wide crown**: Five amber lamps on a low steel stand. **Blue marker**: Single long uncaged lamp and a short mast.

## Controls

Lengths under Size are metres. Other shape controls are normalized to the labelled model axes, except for degrees where specified. Counts are integers. The editor also exposes `lod` (near / mid / far), separate from saved construction.

| Field       | Default    | Range / step        | Purpose              |
| ----------- | ---------- | ------------------- | -------------------- |
| `width`     | `1.35`     | 0.81–2.03 / 0.01    | width (m)            |
| `height`    | `4.45`     | 2.67–6.68 / 0.01    | height (m)           |
| `depth`     | `1.1`      | 0.66–1.65 / 0.01    | depth (m)            |
| `lamps`     | `3`        | 1–5 / 1             | Lens count           |
| `span`      | `0.64`     | 0.54–0.83 / 0.01    | Bank span            |
| `stagger`   | `0.081`    | 0–0.165 / 0.001     | Outer lens drop      |
| `length`    | `0.243`    | 0.132–0.355 / 0.001 | Lens length          |
| `gauge`     | `0.75`     | 0.43–1 / 0.01       | Tube gauge           |
| `shaft`     | `0.067`    | 0.035–0.095 / 0.001 | Mast radius          |
| `fluke`     | `0.129`    | 0.074–0.184 / 0.001 | Foot rise            |
| `spread`    | `0.41`     | 0.27–0.44 / 0.01    | Tripod reach         |
| `cages`     | `true`     | on / off            | Diamond shade guards |
| `divisions` | `4`        | 2–8 / 1             | Guard divisions      |
| `guides`    | `true`     | on / off            | Guide light          |
| `tips`      | `true`     | on / off            | Hot centres          |
| `shell`     | `0x414754` | sRGB8 integer       | shell colour         |
| `trim`      | `0x888796` | sRGB8 integer       | trim colour          |
| `shadow`    | `0x171b27` | sRGB8 integer       | shadow colour        |
| `lamp`      | `0xec1733` | sRGB8 integer       | lamp colour          |
| `mark`      | `0xff6840` | sRGB8 integer       | mark colour          |
| `warm`      | `0xffe9bf` | sRGB8 integer       | warm colour          |
| `intensity` | `0.84`     | 0–1 / 0.01          | Lens emission        |
| `polish`    | `0.36`     | 0–1 / 0.01          | Polish               |
| `wear`      | `0.15`     | 0–1 / 0.01          | Patina               |

## Placement and detail

`star-wars:hand.makeBeaconStand` → `star-wars:hand.BeaconStand`. Required floor datum and 3 load-bearing contacts (706 N total nominal load). 72 part records and 14 static collision boxes. The [placement API](../README.md#placement) does not import hall geometry.

![Orthographic comparison and three LODs](views.jpg)

Top: front, rear, left and right. Bottom: plan, then near, mid and far using the same perspective and default controls. These are Models captures, not the source reference.

| LOD | Triangles | Vertices | Buffer bytes | Draws | Visible parts |
| --- | --------: | -------: | -----------: | ----: | ------------: |
| 0   |      2580 |     6184 |       163896 |     6 |            71 |
| 1   |      1332 |     3224 |        85368 |     6 |            47 |
| 2   |       496 |     1142 |        30384 |     4 |            27 |

Measured on the first preset. Buffers include indexed positions, normals and indices. See [verification](../README.md#verification) for capture conditions and limitations.
