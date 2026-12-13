# Wall-mounted reservoir rack

![Wall-mounted reservoir rack · Wall pair · Babylon HD, deck](hd.jpg)

The two tall reservoirs sit in a single backing frame. The exposed caps, restraint bands and dark cylinders keep separate material responses.

[Reproduce this view and compare LOD costs](../../../README.md#native-gallery-review).

[Main Hangar equipment](../README.md) · [Source](index.ts)

## Wall-mounted reservoir rack

`/models.html?model=star-wars%2Finvisible-hand-wall-tanks`

The centre of a flat backing plate sits at Z = 0 against the wall. Each
reservoir stands upright with its cylindrical axis at **Z = standoff + diameter / 2**.
A centred array of shells receives separately addressable shoulders, seals, seams,
saddles, end caps and optional inspection tabs. Front straps span the rack; two
side returns tie them back to the plate. Reducing the length or asking for too
many bands rejects the recipe if the straight section cannot accommodate the
band depth plus 35 mm separation. The gap between adjacent bottles is intentional.

Mid detail sheds small end bolts, and the distant bank retains shouldered bodies,
brackets and restraint straps instead of replacing the bank with one flat block.

![Wall-mounted reservoir rack · editable presets in the Models renderer](examples.jpg)

From left to right:

- **Wall pair**: Four stepped ends beneath two long retaining straps.
- **Service bottle**: Pale barrel on a single black saddle.
- **Supply bank**: Fine vertical seams across four tall bronze tanks.

### Builder controls

Lengths are in metres before uniform scale. Angles are in degrees; counts
are integers. Packed sRGB colours, metal polish and wear are independent.
The separate `lod` selector only changes the rendering representation.

| Key          | Default    | Range / step      | Meaning                |
| ------------ | ---------- | ----------------- | ---------------------- |
| `scale`      | `1`        | 0.25–1.75 / 0.01  | Uniform scale          |
| `count`      | `2`        | 1–4 / 1           | Reservoirs             |
| `diameter`   | `1.02`     | 0.53–1.35 / 0.01  | Main diameter (m)      |
| `length`     | `3.58`     | 1.35–5.2 / 0.01   | Tip-to-tip length (m)  |
| `gap`        | `0.25`     | 0.13–0.87 / 0.01  | Gap between bodies (m) |
| `standoff`   | `0.19`     | 0.13–0.54 / 0.01  | Offset from wall (m)   |
| `throat`     | `0.58`     | 0.35–0.9 / 0.01   | Neck / drum diameter   |
| `bevel`      | `0.079`    | 0.04–0.17 / 0.001 | Shoulder fraction      |
| `straps`     | `2`        | 1–4 / 1           | Horizontal straps      |
| `strapDepth` | `0.21`     | 0.07–0.32 / 0.01  | Strap / diameter       |
| `fins`       | `6`        | 0–14 / 1          | Longitudinal seams     |
| `labels`     | `false`    | off / on          | Inspection tabs        |
| `body`       | `0x4d5052` | 0x000000–0xffffff | body colour            |
| `edge`       | `0x8b8d88` | 0x000000–0xffffff | edge colour            |
| `dark`       | `0x272f35` | 0x000000–0xffffff | dark colour            |
| `liner`      | `0x171d24` | 0x000000–0xffffff | liner colour           |
| `brass`      | `0x786658` | 0x000000–0xffffff | brass colour           |
| `accent`     | `0xc09149` | 0x000000–0xffffff | accent colour          |
| `polish`     | `0.53`     | 0–1 / 0.01        | Metal polish           |
| `wear`       | `0.49`     | 0–1 / 0.01        | Surface wear           |

### Physical interface and cost

`star-wars:handling.makeWallReservoirs` → `star-wars:handling.WallReservoirs`. Required `wall` mount:
`star-wars:main.wall-seat` v1. Default local X / Y / Z spans (m):
`-1.243…1.243 / -1.808…1.808 / 0.000…1.321`.

![Wall-mounted reservoir rack · actual LODs, orthographic checks and alternate designs](examples-views.jpg)

Top: default near, mid and far at the same camera. Middle: front, left, back.
Bottom: right, second and third presets. [Capture conditions](../README.md#verification).

| LOD | Triangles | Vertices | Geometry bytes | Draws | Visible owners |
| --- | --------: | -------: | -------------: | ----: | -------------: |
| 0   |      2644 |     6472 |         171192 |     5 |             43 |
| 1   |       980 |     2312 |          61368 |     5 |             35 |
| 2   |       340 |      808 |          21432 |     3 |             15 |

Default logical inventory: **48** parts, **43** surface slots,
**1** attachment port(s), **1** required supports.
The SDK construction description occupies 22448 bytes as compact UTF-8 JSON;
15 static boxes project to 6480 bytes of unindexed contact triangles.
Neither figure is included in the geometry column.
