# Suspended ventilation unit

![Suspended ventilation unit · Roof intake · Babylon HD, deck](hd.jpg)

The usual overhead camera saw only the blank mounting cap. The ceiling socket now selects a view from below, revealing the guard rings, hub and stationary vanes.

[Reproduce this view and compare LOD costs](../../../README.md#native-gallery-review).

[Main Hangar equipment](../README.md) · [Source](index.ts)

## Suspended ventilation unit

`/models.html?model=star-wars%2Finvisible-hand-duct-fan`

The upper ring bears directly on the ceiling at Y = 0. Its sloped outer wall
runs between 6% and 89% of the total drop. The ribs follow that slope even after
a waist edit. Fixed annular vanes occupy a fraction of each angular pitch.
A backing disc, spindle, guard rings and radial stays are separate physical
features. The split in a nearly circular extrusion lies under a stay; this
avoids coincident faces at an exactly closed meridian.

Near and mid views reveal the stationary vanes through the grille. Far view
keeps the silhouette, spindle, main grate and radial pattern without fine
inner guards or separate vanes. This is a solid fixture, not a passage or a
simulation of moving air.

![Suspended ventilation unit · editable presets in the Models renderer](examples.jpg)

From left to right:

- **Roof intake**: Triple guard with recessed guide vanes.
- **Deep trunk**: Long narrow duct with amber trim.
- **Shallow grille**: Wide ribbed return with contrasting stays.

### Builder controls

Lengths are in metres before uniform scale. Angles are in degrees; counts
are integers. Packed sRGB colours, metal polish and wear are independent.
The separate `lod` selector only changes the rendering representation.

| Key         | Default    | Range / step      | Meaning            |
| ----------- | ---------- | ----------------- | ------------------ |
| `scale`     | `1`        | 0.25–1.75 / 0.01  | Uniform scale      |
| `radius`    | `1.19`     | 0.57–1.75 / 0.01  | Case radius (m)    |
| `drop`      | `1.47`     | 0.5–2.8 / 0.01    | Drop from beam (m) |
| `waist`     | `0.92`     | 0.74–1 / 0.01     | Neck / case radius |
| `hub`       | `0.29`     | 0.16–0.46 / 0.01  | Hub / case radius  |
| `fins`      | `12`       | 4–24 / 1          | Static guide vanes |
| `offset`    | `11`       | -45–45 / 1        | Blade azimuth (°)  |
| `cage`      | `3`        | 1–7 / 1           | Guard rings        |
| `spokes`    | `3`        | 2–7 / 1           | Radial stays       |
| `bladeFill` | `0.63`     | 0.3–0.87 / 0.01   | Blade coverage     |
| `ribs`      | `9`        | 0–18 / 1          | Exterior ribs      |
| `stripe`    | `false`    | off / on          | Enamel band        |
| `body`      | `0x3e4149` | 0x000000–0xffffff | body colour        |
| `dark`      | `0x151920` | 0x000000–0xffffff | dark colour        |
| `edge`      | `0x74777d` | 0x000000–0xffffff | edge colour        |
| `liner`     | `0x06090b` | 0x000000–0xffffff | liner colour       |
| `accent`    | `0x986d43` | 0x000000–0xffffff | accent colour      |
| `polish`    | `0.53`     | 0–1 / 0.01        | Metal polish       |
| `wear`      | `0.49`     | 0–1 / 0.01        | Surface wear       |

### Physical interface and cost

`star-wars:handling.makeDuctFan` → `star-wars:handling.DuctFan`. Required `ceiling` mount:
`star-wars:main.crane-seat` v1. Default local X / Y / Z spans (m):
`-1.190…1.190 / -1.470…0.000 / -1.190…1.190`.

![Suspended ventilation unit · actual LODs, orthographic checks and alternate designs](examples-views.jpg)

Top: default near, mid and far at the same camera. Middle: front, left, back.
Bottom: right, second and third presets. [Capture conditions](../README.md#verification).

| LOD | Triangles | Vertices | Geometry bytes | Draws | Visible owners |
| --- | --------: | -------: | -------------: | ----: | -------------: |
| 0   |      3144 |     7008 |         187056 |     4 |             34 |
| 1   |      1704 |     3792 |         101232 |     4 |             34 |
| 2   |       532 |     1280 |          33912 |     4 |             11 |

Default logical inventory: **35** parts, **34** surface slots,
**1** attachment port(s), **1** required supports.
The SDK construction description occupies 14687 bytes as compact UTF-8 JSON;
4 static boxes project to 1728 bytes of unindexed contact triangles.
Neither figure is included in the geometry column.
