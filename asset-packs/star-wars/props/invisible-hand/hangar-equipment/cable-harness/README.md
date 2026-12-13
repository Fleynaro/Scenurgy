# Suspended cable harness

![Suspended cable harness · Roof festoon · Babylon HD, deck](hd.jpg)

The three spans sag independently from the upper rail. Turn the view to separate the light couplers from the loops crossing behind them.

[Reproduce this view and compare LOD costs](../../../README.md#native-gallery-review).

[Main Hangar equipment](../README.md) · [Source](index.ts)

## Suspended cable harness

`/models.html?model=star-wars%2Finvisible-hand-cable-harness`

A horizontal rail spans X at Y = 0, with one to six separate strands spaced
on Z. Each end has its own clamp and ferrule. The centreline of strand i is
`[half × u, −0.256 − drop × (1−u²), z]`, with `−1 ≤ u ≤ 1`.
The longest strand uses `half = span / 2 − 0.174` m; interpolate half-length
and drop independently toward `overlap` and `sagRatio` on the last strand.
Cross-sections follow the local tangent using a fixed transverse Z axis. These
are static parabolic curves for art direction, not a dynamic rope simulation.

Reject spacing below 2.65 jacket radii or drop exceeding 2.6 half-lengths.
The 24, 12 and 6 visual intervals use the same endpoints and centre. Eight
oriented chord boxes per line absorb the parabolic residual (`drop / 8²`)
without blocking the opening under the rail. Raised coloured sleeves disappear
at the last level.

![Suspended cable harness · editable presets in the Models renderer](examples.jpg)

From left to right:

- **Roof festoon**: Three trailing supply lines on a common bed.
- **Single loop**: Heavy orange-jacketed drop with twin ferrules.
- **Shallow bundle**: Five tightly spaced runs, matching length.

### Builder controls

Lengths are in metres before uniform scale. Angles are in degrees; counts
are integers. Packed sRGB colours, metal polish and wear are independent.
The separate `lod` selector only changes the rendering representation.

| Key          | Default    | Range / step        | Meaning                   |
| ------------ | ---------- | ------------------- | ------------------------- |
| `scale`      | `1`        | 0.25–1.75 / 0.01    | Uniform scale             |
| `span`       | `9.4`      | 2.2–13.4 / 0.01     | Beam span (m)             |
| `sag`        | `2.02`     | 0.28–3.75 / 0.01    | Centre sag (m)            |
| `cables`     | `3`        | 1–6 / 1             | Parallel lines            |
| `separation` | `0.21`     | 0.11–0.34 / 0.01    | Cable spacing (m)         |
| `radius`     | `0.054`    | 0.021–0.093 / 0.001 | Outer jacket radius (m)   |
| `overlap`    | `0.69`     | 0.28–1 / 0.01       | Shortest / longest run    |
| `sagRatio`   | `0.63`     | 0.28–1 / 0.01       | Shallowest / deepest drop |
| `sleeves`    | `2`        | 0–6 / 1             | Witness bands per line    |
| `alternate`  | `true`     | off / on            | Alternate jacket enamel   |
| `body`       | `0x374250` | 0x000000–0xffffff   | body colour               |
| `dark`       | `0x26272b` | 0x000000–0xffffff   | dark colour               |
| `edge`       | `0x858281` | 0x000000–0xffffff   | edge colour               |
| `liner`      | `0x1e222a` | 0x000000–0xffffff   | liner colour              |
| `accent`     | `0x494956` | 0x000000–0xffffff   | accent colour             |
| `brass`      | `0x977461` | 0x000000–0xffffff   | brass colour              |
| `polish`     | `0.53`     | 0–1 / 0.01          | Metal polish              |
| `wear`       | `0.49`     | 0–1 / 0.01          | Surface wear              |

### Physical interface and cost

`star-wars:handling.makeCableHarness` → `star-wars:handling.CableHarness`. Required `ceiling` mount:
`star-wars:main.crane-seat` v1. Default local X / Y / Z spans (m):
`-4.700…4.700 / -2.330…0.000 / -0.346…0.346`.

![Suspended cable harness · actual LODs, orthographic checks and alternate designs](examples-views.jpg)

Top: default near, mid and far at the same camera. Middle: front, left, back.
Bottom: right, second and third presets. [Capture conditions](../README.md#verification).

| LOD | Triangles | Vertices | Geometry bytes | Draws | Visible owners |
| --- | --------: | -------: | -------------: | ----: | -------------: |
| 0   |      2064 |     4608 |         122976 |     6 |             24 |
| 1   |       852 |     1944 |          51768 |     6 |             24 |
| 2   |       452 |     1016 |          27096 |     5 |             16 |

Default logical inventory: **28** parts, **24** surface slots,
**1** attachment port(s), **1** required supports.
The SDK construction description occupies 21733 bytes as compact UTF-8 JSON;
37 static boxes project to 15984 bytes of unindexed contact triangles.
Neither figure is included in the geometry column.
