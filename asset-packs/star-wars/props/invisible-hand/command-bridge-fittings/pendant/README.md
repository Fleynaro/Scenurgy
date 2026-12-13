# Suspended bridge display

![Suspended bridge display · Bridge overhead · Babylon HD, deck](hd.jpg)

The cradle suspends two displays below a common rail. This low viewpoint shows their faces without using the lower edges as feet.

[Reproduce this view and compare LOD costs](../../../README.md#native-gallery-review).

[Command bridge fittings](../README.md) · [Builder](index.ts)

`/models.html?model=star-wars%2Finvisible-hand-bridge-pendant`

The origin is on the **ceiling**, not the bottom of the model. Put the mount at the actual underside of a beam. For a host at Y = 5.4 m the default 2.4 m drop leaves the lower edge at **Y = 3 m**. The floor in the isolated Models card is only the viewer backdrop. Positive incline tilts the upper screen edge towards +Z. The distribution of panel centres always spans the same width; changing drop does not stretch the panels.

Two support groups share the same fixed 5 cm flange. The elbow splits the exposed length; `jog` displaces that station in Z. The bottom crossbeam follows the back of the tilted cases at 62% of panel height so that even the lowest detail does not need decorative clamps for support. Each hanging screen owns its own case and graphical layers. `corners = 0` uses a true four-corner outline instead of repeated zero-length edges.

Near view includes individual rear brace tracks, face traces, central markers and hubs. Mid retains the dial arcs, collars and rear shells. Far keeps only structural members, monitor cases and luminous fields. Pair this with a separate [terminal](../terminal/README.md) if both types should share the same colours.

## Editable examples

![Suspended bridge display, three workshop presets](presets.jpg)

Left to right:

- **Bridge overhead**: Twin floating amber-green displays on dogleg hangers.
- **Triptych**: Wide bank with three compact screens and cool tracery.
- **Single instrument**: A long drop with one amber face, paired rails and no central dial.

## Parameters

Lengths are metres before uniform scaling. Counts use integer steps. The colour controls store packed sRGB integers. `lod` selects a representation of the same recipe; it is not an object style.

| Key           | Default    | Range / step          | Meaning                       |
| ------------- | ---------- | --------------------- | ----------------------------- |
| `lod`         | `near`     | near / mid / far      | Visual detail only            |
| `scale`       | `1`        | 0.25–1.75 / 0.01      | Uniform scale                 |
| `width`       | `1.55`     | 0.85–3.2 / 0.01       | Whole screen bank (m)         |
| `drop`        | `2.4`      | 0.85–4.2 / 0.01       | Ceiling to screen bottom (m)  |
| `depth`       | `0.45`     | 0.25–0.85 / 0.01      | Bracket depth (m)             |
| `panelHeight` | `0.52`     | 0.25–0.67 / 0.01      | Screen height (m)             |
| `panels`      | `2`        | 1–3 / 1               | Independent monitors          |
| `incline`     | `0.33`     | -0.22–0.45 / 0.01     | Screen tilt / depth           |
| `armSpan`     | `0.58`     | 0.18–0.84 / 0.01      | Support spacing / width       |
| `elbow`       | `0.52`     | 0.28–0.8 / 0.01       | Elbow share of exposed length |
| `jog`         | `0.28`     | -0.28–0.33 / 0.01     | Bracket offset / depth        |
| `rails`       | `3`        | 1–5 / 1               | Tracks per support            |
| `collars`     | `true`     | off / on              | Joint sleeves                 |
| `dial`        | `true`     | off / on              | Circular readouts             |
| `lines`       | `6`        | 0–10 / 1              | Telemetry traces              |
| `corners`     | `0.04`     | 0–0.21 / 0.01         | Clipped bezel corners         |
| `frame`       | `0x414d56` | 0x000000–0xffffff / 1 | frame colour                  |
| `edge`        | `0x929b9c` | 0x000000–0xffffff / 1 | edge colour                   |
| `skin`        | `0x69757b` | 0x000000–0xffffff / 1 | skin colour                   |
| `gap`         | `0x151a22` | 0x000000–0xffffff / 1 | gap colour                    |
| `signal`      | `0xafff47` | 0x000000–0xffffff / 1 | signal colour                 |
| `amber`       | `0xfac880` | 0x000000–0xffffff / 1 | amber colour                  |
| `face`        | `0x67721a` | 0x000000–0xffffff / 1 | face colour                   |
| `polish`      | `0.59`     | 0–1 / 0.01            | Alloy polish                  |
| `wear`        | `0.26`     | 0–1 / 0.01            | Edge wear                     |
| `emission`    | `0.82`     | 0–2 / 0.01            | Display glow                  |

## Placement and measured costs

`star-wars:bridgeFit.makeBridgePendant` → `star-wars:bridgeFit.BridgePendant`. Required mount: `star-wars:bridgeFit.ceilingMount` v1. Measured X / Y / Z extents of the first recipe, in local metres: `-0.7688…0.7688 / -2.4000…0.0000 / -0.1613…0.1778`.

![Suspended bridge display LODs, side views and variations](inspection.jpg)

Top: near, mid, far at one viewpoint. Middle: front, left, back. Bottom: right, second and third recipes. [Capture settings and checks](../README.md#verification).

| LOD | Triangles | Vertices | Geometry bytes | Draws | Visible owners |
| --- | --------: | -------: | -------------: | ----: | -------------: |
| 0   |      1332 |     2984 |          79608 |     7 |             43 |
| 1   |       708 |     1640 |          43608 |     6 |             21 |
| 2   |       220 |      520 |          13800 |     3 |             10 |

The default construction declares 48 parts, 43 surface slots, 1 attachment port(s) and 1 load witness. The compact construction JSON is 22965 UTF-8 bytes; its 8 box colliders produce 3456 bytes of unindexed contact triangles. These are separate from the geometry column.
