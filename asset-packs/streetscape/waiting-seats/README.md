# Outdoor waiting seats

[Streetscape](../README.md) · [Design and registration](index.ts)

For a queue, quay or station, place the rail along local X, occupants facing +Z. The carrier is not an indoor timber bench. Each socket has a separate pan, a lowered front lip, optional tapered and raked back slats and support stiles. The ends and the intermediate armrest cadence are independent. Seat stock and pad colour are unrelated to the load-bearing metal spine.

The datum at each occupied place lies on the top of the pan. Join datums own the left and right ends of the tube. Mount count follows the maximum span in seats; each plinth requests separate fore and aft contacts. Set `back` to zero to build backless perches. Removing a one-based `vacancy` within the row removes the whole seat, but **not** the continuous rail or its armrests. This is a missing seat, not an accessible gap through the structure. Values past the last place remove nothing. For an open route, mount two separate banks and check clearance in the host.

Set `gap` to zero for continuous longitudinal boards on a public promenade. The five seat planks and raked back use the shell stock. The carrier, datum at every occupied place and end rests remain; a vacancy splits the boards. Clearances below 70 mm omit interior rests because there is no space for their supports. Bucket-only lip and neck controls do not deform a common rail.

Caps, collars and fasteners simplify before the shell. Vacancies, socket addresses and the support survey remain stable throughout.

## Parameters

The [builder](index.ts) owns these public values. Domains are inclusive; slash in a numeric interval gives the step. Colour is a packed integer, shown in hex below. Fractions have no unit.

| Key         | Effect                                | Domain / step           | Default   |
| ----------- | ------------------------------------- | ----------------------- | --------- |
| `lod`       | Geometry detail                       | near, mid, far          | `near`    |
| `places`    | Positions on spine                    | 2 … 10 / 1              | `4`       |
| `vacancy`   | Unoccupied socket, 1-based (0 = none) | 0 … 10 / 1              | `0`       |
| `width`     | Seat width                            | 0.34 … 0.74 m / 0.01    | `0.45`    |
| `gap`       | Side clearance                        | 0 … 0.38 m / 0.01    | `0.11`    |
| `depth`     | Pan depth                             | 0.31 … 0.62 m / 0.01    | `0.43`    |
| `height`    | Seat surface                          | 0.36 … 0.72 m / 0.01    | `0.45`    |
| `lip`       | Waterfall drop                        | 0 … 0.11 m / 0.001      | `0.051`   |
| `thickness` | Shell gauge                           | 0.014 … 0.063 m / 0.001 | `0.033`   |
| `back`      | Back height                           | 0 … 0.66 m / 0.01       | `0.43`    |
| `rake`      | Back recline                          | 0 … 29 ° / 1            | `13`      |
| `neck`      | Back top / pan width                  | 0.56 … 1 / 0.01         | `0.86`    |
| `slats`     | Back slats                            | 1 … 8 / 1               | `3`       |
| `open`      | Space between slats                   | 0 … 0.48 / 0.01         | `0.12`    |
| `armEnds`   | End armrests                          | on / off                | `true`    |
| `armStep`   | Internal rest spacing (0 = none)      | 0 … 5 / 1               | `2`       |
| `armHeight` | Armrest above seat                    | 0.14 … 0.34 m / 0.01    | `0.24`    |
| `legPitch`  | Maximum seats per pair of feet        | 2 … 6 / 1               | `4`       |
| `shell`     | Pan & back stock                      | paint, wood, metal      | `paint`   |
| `paint`     | Shell coating                         | sRGB8                   | `#266a89` |
| `lining`    | Arm pad finish                        | sRGB8                   | `#2a2728` |
| `wood`      | Timber stain                          | sRGB8                   | `#935c3b` |
| `wear`      | Surface weathering                    | 0 … 1 / 0.01            | `0.13`    |
| `polish`    | Finish gloss                          | 0 … 1 / 0.01            | `0.44`    |
| `metal`     | Metal coating                         | sRGB8                   | `#31454d` |
| `trim`      | Fittings                              | sRGB8                   | `#bf9357` |

## Evidence

Open `/models.html?model=streetscape%2Fwaiting-seats` after `npm run dev` and follow the [capture protocol](../README.md). In preset order: Quayside blue; Timber platform; Open concourse; Missing middle.

![Generated Outdoor waiting seats in the Models viewer](examples.jpg)

Quayside blue, measured on the actual SDK gallery path. The stable logical inventory has 61 parts including assemblies; absent details have no invented optical hits. Bytes include the three typed geometry buffers per draw, not JS overhead.

| Level  | Triangles | Buffer bytes | Draw batches |
| ------ | --------: | -----------: | -----------: |
| Near   |      2784 |       100896 |            4 |
| Middle |      1472 |        56352 |            4 |
| Far    |       688 |        27696 |            3 |

[Construction rules, limits and ownership](../construction/README.md) · [Focused tests](../../../tests/integration/assets/streetscape.test.ts)

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Outdoor waiting seats · Quayside blue**

![Outdoor waiting seats, Quayside blue, rendered in the asset inspector](../previews/hd/waiting-seats.jpg)
