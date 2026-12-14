# Bridge console rail

![Bridge console rail · Bridge perimeter · Babylon HD, deck](hd.jpg)

Check the two inset panels on the front and the narrow luminous rail above. The dark slots below the rim should remain separate from its shadow.

[Reproduce this view and compare LOD costs](../../../README.md#native-gallery-review).

[Command bridge fittings](../README.md) · [Builder](index.ts)

`/models.html?model=star-wars%2Finvisible-hand-bridge-console`

Use a single chord for a desk or join a row of chords in plan. **+Z** is the keyboard side. From **−Z**, each toe bay has a bright sloped strip and individually pickable vents. The lamp follows the same inclined plane as the cheek plates, not a vertical board in front of them. Each numbered bay keeps its own housing, grille, bars, crown lamps, keys and optional access hatch. Vary the bay count independently of the rail length.

At local depth `z` the left and right end planes meet **x = ±width / 2 + z × tan(cut)**. Every vertex, including the edge trim, interpolates between these end stations. Even opposite cuts at 42° leave more than 0.16 m before uniform scaling at the narrowest width and maximum depth. The two optional `star-wars:bridgeFit.railJoint` v1 joints lie at ±half-length, 70% height, z = 0. See [joining chords](../README.md#joining-chords) before turning a corner.

Mid detail removes the individual keys, latches, pulls, sills and louver strips. Far detail removes the hatches, bezel, intake, edge plates and seat seal. The full mating planes, slopes, foot rail, shelf and enabled lamps remain intact.

## Editable examples

![Bridge console rail, three workshop presets](presets.jpg)

Left to right:

- **Bridge perimeter**: Two sloped steel bays with a continuous lime crown.
- **Outer turn**: A chamfered sweep, dark inset, deep vent bank and fewer guides.
- **Low apron**: Single short ochre maintenance section with an unlit crown.

## Parameters

Lengths are metres before uniform scaling. Counts use integer steps. The colour controls store packed sRGB integers. `lod` selects a representation of the same recipe; it is not an object style.

| Key           | Default    | Range / step          | Meaning                     |
| ------------- | ---------- | --------------------- | --------------------------- |
| `lod`         | `near`     | near / mid / far      | Visual detail only          |
| `scale`       | `1`        | 0.25–1.75 / 0.01      | Uniform scale               |
| `width`       | `2.4`      | 1.2–5.4 / 0.01        | Length at centreline (m)    |
| `height`      | `1.08`     | 0.75–1.45 / 0.01      | Rail height (m)             |
| `depth`       | `0.82`     | 0.5–1.15 / 0.01       | Foot depth (m)              |
| `leftMiter`   | `0`        | -42–42 / 0.1          | Left cut (degrees)          |
| `rightMiter`  | `0`        | -42–42 / 0.1          | Right cut (degrees)         |
| `bays`        | `2`        | 1–6 / 1               | Repeated cassettes          |
| `apron`       | `0.54`     | 0.36–0.61 / 0.01      | Apron height fraction       |
| `rake`        | `0.23`     | 0.12–0.33 / 0.01      | Apron setback / depth       |
| `recess`      | `0.16`     | 0.07–0.24 / 0.01      | Bay cheek fraction          |
| `grilleBars`  | `3`        | 0–6 / 1               | Vent bars per bay           |
| `stripHeight` | `0.23`     | 0.08–0.4 / 0.01       | Lower lamp / apron          |
| `lenses`      | `5`        | 1–10 / 1              | Top lights per bay          |
| `rows`        | `2`        | 1–3 / 1               | Crown light rows            |
| `hatches`     | `true`     | off / on              | Operator-side access plates |
| `keys`        | `6`        | 0–12 / 1              | Operator keys per bay       |
| `rearLights`  | `true`     | off / on              | Lower bay diffusers         |
| `crown`       | `true`     | off / on              | Luminous rail inserts       |
| `frame`       | `0x414d56` | 0x000000–0xffffff / 1 | frame colour                |
| `edge`        | `0x929b9c` | 0x000000–0xffffff / 1 | edge colour                 |
| `skin`        | `0x69757b` | 0x000000–0xffffff / 1 | skin colour                 |
| `gap`         | `0x151a22` | 0x000000–0xffffff / 1 | gap colour                  |
| `signal`      | `0xafff47` | 0x000000–0xffffff / 1 | signal colour               |
| `amber`       | `0xfac880` | 0x000000–0xffffff / 1 | amber colour                |
| `polish`      | `0.59`     | 0–1 / 0.01            | Alloy polish                |
| `wear`        | `0.26`     | 0–1 / 0.01            | Edge wear                   |
| `emission`    | `0.82`     | 0–2 / 0.01            | Display glow                |

## Placement and measured costs

`star-wars:bridgeFit.makeBridgeConsole` → `star-wars:bridgeFit.BridgeConsole`. Required mount: `star-wars:hand.deckMount` v1. Measured X / Y / Z extents of the first recipe, in local metres: `-1.2000…1.2000 / 0.0000…1.0800 / -0.4100…0.4100`.

![Bridge console rail LODs, side views and variations](inspection.jpg)

Top: near, mid, far at one viewpoint. Middle: front, left, back. Bottom: right, second and third recipes. [Capture settings and checks](../README.md#verification).

| LOD | Triangles | Vertices | Geometry bytes | Draws | Visible owners |
| --- | --------: | -------: | -------------: | ----: | -------------: |
| 0   |      1080 |     2298 |          61632 |     6 |             76 |
| 1   |       792 |     1722 |          46080 |     5 |             52 |
| 2   |       404 |      818 |          22056 |     5 |             33 |

The default construction declares 79 parts, 76 surface slots, 3 attachment port(s) and 1 load witness. The compact construction JSON is 36248 UTF-8 bytes; its 10 box colliders produce 4320 bytes of unindexed contact triangles. These are separate from the geometry column.
