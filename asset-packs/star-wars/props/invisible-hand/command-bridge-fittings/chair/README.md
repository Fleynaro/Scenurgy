# Bridge command chair

![Bridge command chair · Command bridge · Babylon HD, deck](hd.jpg)

The headrest and lower plinth frame the dark upholstery. The two armrest controls remain separate highlights rather than a glowing seat.

[Reproduce this view and compare LOD costs](../../../README.md#native-gallery-review).

[Command bridge fittings](../README.md) · [Builder](index.ts)

`/models.html?model=star-wars%2Finvisible-hand-command-chair`

The high-backed chair faces **+Z**. Its octagonal foot and stepped plinth are self-contained; any raised dais and approach ramp belong to the host. A single signed shear positions the tapered upper shroud, independent cushion courses, head bolsters and rear badge. The louvres follow the slope of the front footbox. Two independently identified arm pods own the side drums, ring bands, controls and rests. `drum` sets a fraction applied to both Y and Z so changing depth stretches that axis of the drum.

Turn the chair around to see the inlaid amber medallion and radial spokes. They sit on different depth planes and have their own owners. `markers = false` removes the rear insignia and side markers; the separately selectable keys remain. These are decorative static fittings, not interactive controls.

Mid drops key tops, small louvers, spokes and centre lamp, and resamples rounded components. Far drops the extra drum rings, insert liner, bolster face, rear crest cover and soft rests while retaining the arm silhouette, back, pad courses, footprint and enabled primary badge.

## Editable examples

![Bridge command chair, three workshop presets](presets.jpg)

Left to right:

- **Command bridge**: Tall piloting seat with concentric marker and ribbed drum pivots.
- **Survey station**: Low wide chair with a cream shroud and dark instrument housings.
- **Flag station**: Narrow, swept high back with brass bands, red pads and dark trim.

## Parameters

Lengths are metres before uniform scaling. Counts use integer steps. The colour controls store packed sRGB integers. `lod` selects a representation of the same recipe; it is not an object style.

| Key         | Default    | Range / step          | Meaning                            |
| ----------- | ---------- | --------------------- | ---------------------------------- |
| `lod`       | `near`     | near / mid / far      | Visual detail only                 |
| `scale`     | `1`        | 0.25–1.75 / 0.01      | Uniform scale                      |
| `width`     | `1.88`     | 1.24–2.7 / 0.01       | Outer pod span (m)                 |
| `height`    | `2.24`     | 1.62–2.85 / 0.01      | Crown height (m)                   |
| `depth`     | `1.84`     | 1.24–2.48 / 0.01      | Base depth (m)                     |
| `rise`      | `0.37`     | 0.31–0.46 / 0.01      | Seat level / height                |
| `backWidth` | `0.62`     | 0.48–0.73 / 0.01      | Back width fraction                |
| `bevel`     | `0.115`    | 0.045–0.17 / 0.001    | Crown chamfer fraction             |
| `rake`      | `0.094`    | 0.005–0.144 / 0.001   | Back setback / depth               |
| `drum`      | `0.152`    | 0.093–0.177 / 0.001   | Drum radius / height               |
| `rings`     | `3`        | 1–5 / 1               | Bands per arm drum                 |
| `reach`     | `0.45`     | 0.32–0.59 / 0.01      | Arm depth fraction                 |
| `armLift`   | `0.12`     | 0.09–0.17 / 0.01      | Arm rise / height                  |
| `vents`     | `5`        | 0–8 / 1               | Foot grille louvers                |
| `inserts`   | `3`        | 1–5 / 1               | Back pad courses                   |
| `markers`   | `true`     | off / on              | Rear medallion and side indicators |
| `pilotKeys` | `3`        | 0–7 / 1               | Arm indicator count                |
| `frame`     | `0x414d56` | 0x000000–0xffffff / 1 | frame colour                       |
| `skin`      | `0x69757b` | 0x000000–0xffffff / 1 | skin colour                        |
| `edge`      | `0x929b9c` | 0x000000–0xffffff / 1 | edge colour                        |
| `pad`       | `0x23282d` | 0x000000–0xffffff / 1 | pad colour                         |
| `gap`       | `0x151a22` | 0x000000–0xffffff / 1 | gap colour                         |
| `amber`     | `0xfac880` | 0x000000–0xffffff / 1 | amber colour                       |
| `signal`    | `0xafff47` | 0x000000–0xffffff / 1 | signal colour                      |
| `polish`    | `0.59`     | 0–1 / 0.01            | Alloy polish                       |
| `wear`      | `0.26`     | 0–1 / 0.01            | Edge wear                          |
| `emission`  | `0.82`     | 0–2 / 0.01            | Display glow                       |

## Placement and measured costs

`star-wars:bridgeFit.makeCommandChair` → `star-wars:bridgeFit.CommandChair`. Required mount: `star-wars:hand.deckMount` v1. Measured X / Y / Z extents of the first recipe, in local metres: `-0.9297…0.9297 / 0.0000…2.2400 / -0.9062…0.9062`.

![Bridge command chair LODs, side views and variations](inspection.jpg)

Top: near, mid, far at one viewpoint. Middle: front, left, back. Bottom: right, second and third recipes. [Capture settings and checks](../README.md#verification).

| LOD | Triangles | Vertices | Geometry bytes | Draws | Visible owners |
| --- | --------: | -------: | -------------: | ----: | -------------: |
| 0   |      2020 |     4948 |         130872 |     7 |             50 |
| 1   |      1228 |     3052 |          80616 |     6 |             35 |
| 2   |       572 |     1412 |          37320 |     6 |             21 |

The default construction declares 53 parts, 50 surface slots, 1 attachment port(s) and 1 load witness. The compact construction JSON is 26113 UTF-8 bytes; its 18 box colliders produce 7776 bytes of unindexed contact triangles. These are separate from the geometry column.
