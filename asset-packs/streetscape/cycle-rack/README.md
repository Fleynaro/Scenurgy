# Cycle parking hoops

[Streetscape](../README.md) · [Design and registration](index.ts)

Spacing runs down X; each hoop opens in its local YZ plane. A raised or displaced alternate hoop has different mounting positions, not a different model. Choose round or squared stock before bending. `radius` is a fraction of half the front-to-back span, capped to preserve a 170 mm upright. A full semicircle needs no horizontal link at the crown. Chord ends overlap by the tangent correction for a half corner, keeping the outer bend closed.

The lock bar height is a fraction between the anchor top and shoulder; zero removes the bar **and** its datum. Individual ground contacts at the two feet and a crown datum survive simplification. Optional low links run to the preceding stand, including any stagger. Turn the marker off with zero coverage, or combine a nonzero sleeve with luminous material. Coarse geometry removes cosmetic sleeves and collars, not the clear opening. The design offers static geometry and attachment points, not lock behaviour or automatic bicycle clearance checks.

## Parameters

The [builder](index.ts) owns these public values. Domains are inclusive; slash in a numeric interval gives the step. Colour is a packed integer, shown in hex below. Fractions have no unit.

| Key            | Effect                          | Domain / step           | Default   |
| -------------- | ------------------------------- | ----------------------- | --------- |
| `lod`          | Geometry detail                 | near, mid, far          | `near`    |
| `hoops`        | Bent hoops                      | 1 … 12 / 1              | `4`       |
| `spacing`      | Stand spacing                   | 0.37 … 1.4 m / 0.01     | `0.65`    |
| `height`       | Hoop centreline height          | 0.52 … 1.4 m / 0.01     | `0.79`    |
| `depth`        | Distance between feet           | 0.4 … 1.28 m / 0.01     | `0.78`    |
| `radius`       | Bend / half depth               | 0.24 … 1 / 0.01         | `0.51`    |
| `stagger`      | Alternate lift                  | 0 … 0.42 m / 0.01       | `0`       |
| `offset`       | Alternate lateral shift         | -0.34 … 0.34 m / 0.01   | `0`       |
| `gauge`        | Tube radius                     | 0.014 … 0.049 m / 0.001 | `0.027`   |
| `round`        | Round tube                      | on / off                | `true`    |
| `stripe`       | Marker coverage                 | 0 … 1 / 0.01            | `0.24`    |
| `reflective`   | Self-lit marker                 | on / off                | `false`   |
| `tie`          | Locking bar fraction (0 = omit) | 0 … 0.86 / 0.01         | `0.5`     |
| `cross`        | Low cross-rail                  | on / off                | `false`   |
| `feet`         | Mount / tube width              | 1.2 … 3.1 / 0.01        | `2.07`    |
| `anchorHeight` | Plinth height                   | 0.012 … 0.079 m / 0.001 | `0.038`   |
| `wear`         | Surface weathering              | 0 … 1 / 0.01            | `0.13`    |
| `polish`       | Finish gloss                    | 0 … 1 / 0.01            | `0.44`    |
| `metal`        | Metal coating                   | sRGB8                   | `#31454d` |
| `trim`         | Fittings                        | sRGB8                   | `#bf9357` |
| `light`        | Diffuser                        | sRGB8                   | `#ffdc92` |
| `emission`     | Self-light                      | 0 … 4 × / 0.05          | `0.8`     |

## Evidence

Open `/models.html?model=streetscape%2Fcycle-rack` after `npm run dev` and follow the [capture protocol](../README.md). In preset order: Market stands; Library arches; Canal terrace; Station beacons.

![Generated Cycle parking hoops in the Models viewer](examples.jpg)

Market stands, measured on the actual SDK gallery path. The stable logical inventory has 77 parts including assemblies; absent details have no invented optical hits. Bytes include the three typed geometry buffers per draw, not JS overhead.

| Level  | Triangles | Buffer bytes | Draw batches |
| ------ | --------: | -----------: | -----------: |
| Near   |      4608 |       141696 |            2 |
| Middle |      2048 |        64512 |            2 |
| Far    |       896 |        29568 |            1 |

[Construction rules, limits and ownership](../construction/README.md) · [Focused tests](../../../tests/integration/assets/streetscape.test.ts)

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Cycle parking hoops · Market stands**

![Cycle parking hoops, Market stands, rendered in the asset inspector](../previews/hd/cycle-rack.jpg)

When `reflective` sleeves exist, each hoop has a live brightness control for
both markers. Use it after building, independently of neighbouring hoops.
Zero `emission` starts the fitted circuit off (rated 0.8×); zero marker
coverage, black pigment and the Far representation expose no such circuit.
