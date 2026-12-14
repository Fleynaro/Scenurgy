# Bridge operator seat

![Bridge operator seat · Watch seat · Babylon HD, deck](hd.jpg)

The cutouts between the horizontal back slats frame the far armrest. Check the difference between the dark cushion and the brighter structural frame.

[Reproduce this view and compare LOD costs](../../../README.md#native-gallery-review).

[Command bridge fittings](../README.md) · [Builder](index.ts)

`/models.html?model=star-wars%2Finvisible-hand-bridge-seat`

An operator faces **+Z**. A broad deck shoe carries a flared socket, turned shaft and low chamfered cushion. The top of each side rail travels back by `rake × depth`. Each lath samples the same slope at its own height, with real air between the laths. `pitch` is the filled fraction of a lath interval: lower it to open the back without changing the number of slats. The two side groups own the posts, optional braces, elbow pads and individual indicators. No occupant, animation or seating logic is implied by the support.

Near detail includes the status lenses. Mid retains their unlit housings and the narrow trim on the armrests. Far simplifies the round post again, omits its collar, housings and soft arm tops, but retains the real open back and all occupied supports. Disable `arms` to omit their components from the logical recipe as well.

## Editable examples

![Bridge operator seat, three workshop presets](presets.jpg)

Left to right:

- **Watch seat**: Slatted perch with a hollow back and raised elbow pads.
- **Padded cabin**: Upright back, soft inserts, no armrests and slate-blue alloy.
- **Spare perch**: Low open perch on a broad copper pedestal.

## Parameters

Lengths are metres before uniform scaling. Counts use integer steps. The colour controls store packed sRGB integers. `lod` selects a representation of the same recipe; it is not an object style.

| Key        | Default    | Range / step          | Meaning                 |
| ---------- | ---------- | --------------------- | ----------------------- |
| `lod`      | `near`     | near / mid / far      | Visual detail only      |
| `scale`    | `1`        | 0.25–1.75 / 0.01      | Uniform scale           |
| `width`    | `0.7`      | 0.54–0.98 / 0.01      | Elbow span (m)          |
| `height`   | `1.14`     | 0.91–1.46 / 0.01      | Back height (m)         |
| `depth`    | `0.78`     | 0.61–1 / 0.01         | Foot spread (m)         |
| `rise`     | `0.44`     | 0.35–0.53 / 0.01      | Cushion rise / height   |
| `rake`     | `0.13`     | 0.03–0.19 / 0.01      | Back setback / depth    |
| `slats`    | `4`        | 2–7 / 1               | Backrest laths          |
| `pitch`    | `0.68`     | 0.45–0.86 / 0.01      | Solid back fraction     |
| `arms`     | `true`     | off / on              | Elbow rests             |
| `reach`    | `0.54`     | 0.28–0.68 / 0.01      | Arm length / depth      |
| `post`     | `0.169`    | 0.11–0.23 / 0.001     | Pedestal radius / width |
| `lights`   | `5`        | 0–8 / 1               | Plinth status lights    |
| `headPad`  | `false`    | off / on              | Upper cushion           |
| `frame`    | `0x414d56` | 0x000000–0xffffff / 1 | frame colour            |
| `edge`     | `0x929b9c` | 0x000000–0xffffff / 1 | edge colour             |
| `skin`     | `0x69757b` | 0x000000–0xffffff / 1 | skin colour             |
| `pad`      | `0x23282d` | 0x000000–0xffffff / 1 | pad colour              |
| `signal`   | `0xafff47` | 0x000000–0xffffff / 1 | signal colour           |
| `gap`      | `0x151a22` | 0x000000–0xffffff / 1 | gap colour              |
| `polish`   | `0.59`     | 0–1 / 0.01            | Alloy polish            |
| `wear`     | `0.26`     | 0–1 / 0.01            | Edge wear               |
| `emission` | `0.82`     | 0–2 / 0.01            | Display glow            |

## Placement and measured costs

`star-wars:bridgeFit.makeOperatorSeat` → `star-wars:bridgeFit.OperatorSeat`. Required mount: `star-wars:hand.deckMount` v1. Measured X / Y / Z extents of the first recipe, in local metres: `-0.3486…0.3486 / 0.0000…1.1400 / -0.3709…0.3428`.

![Bridge operator seat LODs, side views and variations](inspection.jpg)

Top: near, mid, far at one viewpoint. Middle: front, left, back. Bottom: right, second and third recipes. [Capture settings and checks](../README.md#verification).

| LOD | Triangles | Vertices | Geometry bytes | Draws | Visible owners |
| --- | --------: | -------: | -------------: | ----: | -------------: |
| 0   |       816 |     1920 |          50976 |     6 |             30 |
| 1   |       560 |     1352 |          35808 |     5 |             20 |
| 2   |       384 |      924 |          24480 |     4 |             15 |

The default construction declares 33 parts, 30 surface slots, 1 attachment port(s) and 1 load witness. The compact construction JSON is 17289 UTF-8 bytes; its 15 box colliders produce 6480 bytes of unindexed contact triangles. These are separate from the geometry column.
