# Domed utility cylinders

![Domed utility cylinders · Apron cluster · Babylon HD, deck](hd.jpg)

The domed paint colours and the small readouts distinguish the three vessels. Look for the narrow brass rims where the domes meet the barrel walls.

[Reproduce this view and compare LOD costs](../../../README.md#native-gallery-review).

[Main Hangar equipment](../README.md) · [Source](index.ts)

## Domed utility cylinders

`/models.html?model=star-wars%2Finvisible-hand-utility-cylinder`

Each canister stands on a true bottom hoop at Y = 0. The common mount centres
the group, not an invisible tray. Choose one to six drums. A short final row
recentres, and the alternating shift is split between even and odd rows. Each
drum turns about its own Y axis; its cap, two hoops, gasket, raised braces,
fasteners, identification plate and marks belong to the same indexed parent.

The operating pitch in each occupied direction must be at least **2.32 × radius**
to keep facing plates and braces clear. Both hoops together may use at most 49%
of the body height. A six-station quarter ellipse rounds each cap, leaving a
small flat crown to avoid a degenerate pole. Starting at `phase`, the first
`capCycle` colours repeat in amber, scarlet, steel order (wrapping after steel).
Eight coloured pips encode `(register + index) mod 256`; this is not lettering
taken from the images. Turn off `label` to omit the whole plate.

The distant shape drops individual fasteners and marks, then the fine braces,
while retaining every cap, main hoop and separate drum collision proxy.

![Domed utility cylinders · editable presets in the Models renderer](examples.jpg)

From left to right:

- **Apron cluster**: Three inclined labels and individually picked colour caps.
- **Single reservoir**: Short wide grey dome, unmarked and unbraced.
- **Six-pack**: Narrow staggered formation with serial labels.

### Builder controls

Lengths are in metres before uniform scale. Angles are in degrees; counts
are integers. Packed sRGB colours, metal polish and wear are independent.
The separate `lod` selector only changes the rendering representation.

| Key           | Default    | Range / step      | Meaning                |
| ------------- | ---------- | ----------------- | ---------------------- |
| `scale`       | `1`        | 0.25–1.75 / 0.01  | Uniform scale          |
| `count`       | `3`        | 1–6 / 1           | Cylinders              |
| `columns`     | `2`        | 1–6 / 1           | Columns                |
| `pitch`       | `0.94`     | 0.5–2 / 0.01      | Column spacing (m)     |
| `rowPitch`    | `0.89`     | 0.5–2 / 0.01      | Row spacing (m)        |
| `stagger`     | `0.07`     | -0.25–0.25 / 0.01 | Alternating shift (m)  |
| `radius`      | `0.37`     | 0.19–0.61 / 0.01  | Barrel radius (m)      |
| `height`      | `0.89`     | 0.54–1.62 / 0.01  | Body height (m)        |
| `capRise`     | `0.35`     | 0.12–0.68 / 0.01  | Dome rise (m)          |
| `neck`        | `0.07`     | 0.04–0.14 / 0.01  | Hoop height (m)        |
| `capCycle`    | `3`        | 1–3 / 1           | Cap palette length     |
| `phase`       | `0`        | 0–2 / 1           | First cap index        |
| `label`       | `true`     | off / on          | Identification plate   |
| `register`    | `42`       | 0–255 / 1         | First label code       |
| `labelHeight` | `0.32`     | 0.2–0.69 / 0.01   | Plate centre / body    |
| `turn`        | `0`        | -180–180 / 1      | First face azimuth (°) |
| `twist`       | `-21`      | -180–180 / 1      | Azimuth step (°)       |
| `braces`      | `true`     | off / on          | Diagonal side braces   |
| `latches`     | `4`        | 0–8 / 1           | Fasteners per hoop     |
| `body`        | `0x899499` | 0x000000–0xffffff | body colour            |
| `dark`        | `0x2b3942` | 0x000000–0xffffff | dark colour            |
| `edge`        | `0xc3ccba` | 0x000000–0xffffff | edge colour            |
| `brass`       | `0xb5a375` | 0x000000–0xffffff | brass colour           |
| `liner`       | `0x242428` | 0x000000–0xffffff | liner colour           |
| `accent`      | `0x495d64` | 0x000000–0xffffff | accent colour          |
| `amber`       | `0xe2c160` | 0x000000–0xffffff | amber colour           |
| `scarlet`     | `0xb65a4d` | 0x000000–0xffffff | scarlet colour         |
| `steel`       | `0x8498a6` | 0x000000–0xffffff | steel colour           |
| `signal`      | `0xf39430` | 0x000000–0xffffff | signal colour          |
| `polish`      | `0.53`     | 0–1 / 0.01        | Metal polish           |
| `wear`        | `0.49`     | 0–1 / 0.01        | Surface wear           |
| `emission`    | `0.46`     | 0–2 / 0.01        | Indicator glow         |

### Physical interface and cost

`star-wars:handling.makeUtilityCylinder` → `star-wars:handling.UtilityCylinder`. Required `deck` mount:
`star-wars:hand.deckMount` v1. Default local X / Y / Z spans (m):
`-0.875…0.803 / 0.000…1.240 / -0.815…0.824`.

![Domed utility cylinders · actual LODs, orthographic checks and alternate designs](examples-views.jpg)

Top: default near, mid and far at the same camera. Middle: front, left, back.
Bottom: right, second and third presets. [Capture conditions](../README.md#verification).

| LOD | Triangles | Vertices | Geometry bytes | Draws | Visible owners |
| --- | --------: | -------: | -------------: | ----: | -------------: |
| 0   |      3552 |     7872 |         210240 |    10 |             75 |
| 1   |      1536 |     3456 |          92160 |     8 |             27 |
| 2   |       588 |     1332 |          35496 |     6 |             15 |

Default logical inventory: **79** parts, **75** surface slots,
**1** attachment port(s), **3** required supports.
The SDK construction description occupies 37849 bytes as compact UTF-8 JSON;
6 static boxes project to 2592 bytes of unindexed contact triangles.
Neither figure is included in the geometry column.
