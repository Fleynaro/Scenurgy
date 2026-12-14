# Bridge operator terminal

![Bridge operator terminal · Bridge operator · Babylon HD, deck](hd.jpg)

The angled side panels face the operator. At close range, the display graphics should stay distinct from the pale vertical lamps and the pedestal.

[Reproduce this view and compare LOD costs](../../../README.md#native-gallery-review).

[Command bridge fittings](../README.md) · [Builder](index.ts)

`/models.html?model=star-wars%2Finvisible-hand-bridge-terminal`

A chamfered base and tapered upper column carry a transverse beam. The centre display leans back, while the wings fold around their **inner** edges. `pitch` and `fan` are fractional offsets in depth, not Euler angles. Disable `wings` for a single, wider instrument. The two warm light strips, keyboard and lower vent remain independently adjustable. Local +Z is the reading direction: turn a separate [seat](../seat/README.md) through π to face it.

The centre, port and starboard display groups each own a case, bezel, luminous field, optional moving-looking but static dial graphics, traces and rear cover. The central dial sits over the field. Coarser geometry must report the underlying field where the hub has disappeared. At mid detail the buttons, fine vent slats, dial hub, pointer and traces drop away. Far detail omits bezel layers, rear covers, service liners and rings, preserving the light bars, separate screens and pedestal.

## Editable examples

![Bridge operator terminal, three workshop presets](presets.jpg)

Left to right:

- **Bridge operator**: Paired indicator slots and three yellow-green panels.
- **Open workshop**: Single tall central monitor with a freestanding slat grille.
- **Low pedestal**: Broader, blue-lit stations with folded wings and no service lamps.

## Parameters

Lengths are metres before uniform scaling. Counts use integer steps. The colour controls store packed sRGB integers. `lod` selects a representation of the same recipe; it is not an object style.

| Key        | Default    | Range / step          | Meaning                 |
| ---------- | ---------- | --------------------- | ----------------------- |
| `lod`      | `near`     | near / mid / far      | Visual detail only      |
| `scale`    | `1`        | 0.25–1.75 / 0.01      | Uniform scale           |
| `width`    | `0.85`     | 0.52–1.85 / 0.01      | Display spread (m)      |
| `height`   | `1.37`     | 0.8–1.85 / 0.01       | Top of display (m)      |
| `depth`    | `0.84`     | 0.42–1.2 / 0.01       | Pedestal depth (m)      |
| `wings`    | `true`     | off / on              | Outer monitors          |
| `toe`      | `0.17`     | 0.08–0.28 / 0.01      | Foot shoulder / height  |
| `waist`    | `0.57`     | 0.42–0.75 / 0.01      | Pillar span / width     |
| `fan`      | `0.21`     | 0–0.4 / 0.01          | Wing fold / depth       |
| `pitch`    | `0.12`     | 0–0.3 / 0.01          | Display recline / depth |
| `head`     | `0.23`     | 0.16–0.34 / 0.01      | Display height / body   |
| `slots`    | `5`        | 0–10 / 1              | Lower service slats     |
| `lamps`    | `true`     | off / on              | Warm vertical lenses    |
| `buttons`  | `4`        | 0–9 / 1               | Control row length      |
| `lines`    | `3`        | 0–8 / 1               | Traces on each display  |
| `dial`     | `true`     | off / on              | Central dial            |
| `frame`    | `0x414d56` | 0x000000–0xffffff / 1 | frame colour            |
| `edge`     | `0x929b9c` | 0x000000–0xffffff / 1 | edge colour             |
| `skin`     | `0x69757b` | 0x000000–0xffffff / 1 | skin colour             |
| `gap`      | `0x151a22` | 0x000000–0xffffff / 1 | gap colour              |
| `face`     | `0x67721a` | 0x000000–0xffffff / 1 | face colour             |
| `signal`   | `0xafff47` | 0x000000–0xffffff / 1 | signal colour           |
| `amber`    | `0xfac880` | 0x000000–0xffffff / 1 | amber colour            |
| `polish`   | `0.59`     | 0–1 / 0.01            | Alloy polish            |
| `wear`     | `0.26`     | 0–1 / 0.01            | Edge wear               |
| `emission` | `0.82`     | 0–2 / 0.01            | Display glow            |

## Placement and measured costs

`star-wars:bridgeFit.makeBridgeTerminal` → `star-wars:bridgeFit.BridgeTerminal`. Required mount: `star-wars:hand.deckMount` v1. Measured X / Y / Z extents of the first recipe, in local metres: `-0.4224…0.4224 / 0.0000…1.3700 / -0.4032…0.4032`.

![Bridge operator terminal LODs, side views and variations](inspection.jpg)

Top: near, mid, far at one viewpoint. Middle: front, left, back. Bottom: right, second and third recipes. [Capture settings and checks](../README.md#verification).

| LOD | Triangles | Vertices | Geometry bytes | Draws | Visible owners |
| --- | --------: | -------: | -------------: | ----: | -------------: |
| 0   |      1180 |     2708 |          72072 |     7 |             45 |
| 1   |       760 |     1820 |          48240 |     7 |             25 |
| 2   |       412 |     1012 |          26760 |     6 |             15 |

The default construction declares 51 parts, 45 surface slots, 1 attachment port(s) and 1 load witness. The compact construction JSON is 23471 UTF-8 bytes; its 9 box colliders produce 3888 bytes of unindexed contact triangles. These are separate from the geometry column.
