# Street litter bins

[Streetscape](../README.md) · [Design and registration](index.ts)

One to four independent baskets, each with a foot contact, a real inset floor, ring segments and a mouth datum. `radius` measures from the axis to the stave centre-plane, not to a polygon vertex. Facet widths derive from the tangent of the polygon half-angle. A four-sided body has a milled square pan and cap. Changing the facet count changes the rim, liner and hood mounting locations as well as the stave spacing.

A weather cover sits on two opposing brackets above a real side opening; remove it to place an open mouth under a canopy. Narrow decorative hoops, rivets and lid edging drop out at distance, while the floor and structural walls remain identifiable. A missing liner exposes the chosen stave gaps. `alternate` changes odd-numbered rim finishes to the fitting colour, independent of the other stock. Inter-basket spacing reserves room for the selected hood. No assumed fill state, recycling rules or collection simulation.

## Parameters

The [builder](index.ts) owns these public values. Domains are inclusive; slash in a numeric interval gives the step. Colour is a packed integer, shown in hex below. Fractions have no unit.

| Key         | Effect                 | Domain / step             | Default   |
| ----------- | ---------------------- | ------------------------- | --------- |
| `lod`       | Geometry detail        | near, mid, far            | `near`    |
| `units`     | Collection apertures   | 1 … 4 / 1                 | `1`       |
| `gap`       | Gap between envelopes  | 0.025 … 0.6 m / 0.005     | `0.13`    |
| `height`    | Rim height             | 0.44 … 1.45 m / 0.01      | `0.84`    |
| `radius`    | Outer stave apothem    | 0.16 … 0.46 m / 0.01      | `0.24`    |
| `walls`     | Facets around opening  | 4 … 24 / 1                | `18`      |
| `gauge`     | Stave thickness        | 0.015 … 0.036 m / 0.001   | `0.024`   |
| `seams`     | Open seam fraction     | 0 … 0.45 / 0.01           | `0.13`    |
| `foot`      | Raised pedestal height | 0.035 … 0.19 m / 0.001    | `0.076`   |
| `rim`       | Rim height             | 0.032 … 0.11 m / 0.001    | `0.06`    |
| `rings`     | Binding hoops          | 0 … 4 / 1                 | `2`       |
| `liner`     | Inset rubber liner     | on / off                  | `true`    |
| `hood`      | Rain hood              | on / off                  | `true`    |
| `clearance` | Aperture height        | 0.12 … 0.37 m / 0.01      | `0.23`    |
| `overhang`  | Hood / casing radius   | 1 … 1.48 / 0.01           | `1.14`    |
| `crown`     | Hood rise              | 0.02 … 0.24 m / 0.01      | `0.09`    |
| `nose`      | Top / bottom radius    | 0.12 … 1 / 0.01           | `0.79`    |
| `alternate` | Alternate rim finish   | on / off                  | `false`   |
| `wallStock` | Stave stock            | wood, metal, stone, paint | `wood`    |
| `hoodStock` | Hood stock             | metal, wood, paint        | `metal`   |
| `paint`     | Aperture coating       | sRGB8                     | `#34796b` |
| `lining`    | Liner                  | sRGB8                     | `#262833` |
| `wood`      | Timber stain           | sRGB8                     | `#935c3b` |
| `stone`     | Masonry                | sRGB8                     | `#c0af97` |
| `wear`      | Surface weathering     | 0 … 1 / 0.01              | `0.13`    |
| `polish`    | Finish gloss           | 0 … 1 / 0.01              | `0.44`    |
| `metal`     | Metal coating          | sRGB8                     | `#31454d` |
| `trim`      | Fittings               | sRGB8                     | `#bf9357` |

## Evidence

Open `/models.html?model=streetscape%2Flitter-bin` after `npm run dev` and follow the [capture protocol](../README.md). In preset order: Garden bin; Separated waste; Old precinct; Rain bank.

![Generated Street litter bins in the Models viewer](examples.jpg)

Garden bin, measured on the actual SDK gallery path. The stable logical inventory has 134 parts including assemblies; absent details have no invented optical hits. Bytes include the three typed geometry buffers per draw, not JS overhead.

| Level  | Triangles | Buffer bytes | Draw batches |
| ------ | --------: | -----------: | -----------: |
| Near   |      6048 |       239616 |            5 |
| Middle |      3168 |       134208 |            4 |
| Far    |       976 |        42480 |            4 |

[Construction rules, limits and ownership](../construction/README.md) · [Focused tests](../../../tests/integration/assets/streetscape.test.ts)

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Street litter bins · Garden bin**

![Street litter bins, Garden bin, rendered in the asset inspector](../previews/hd/litter-bin.jpg)
