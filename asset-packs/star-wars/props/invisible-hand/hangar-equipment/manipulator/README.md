# Cargo and maintenance manipulators

![Overhead cargo manipulator · Cargo rail · Babylon HD, deck](hd-ceiling-arm.jpg)

The first variant mounts above the viewer. Follow the upper flange through the elbow to the two narrow tips; the arm is in its static service pose.

![Deck maintenance arm · Folded service arm · Babylon HD, deck](hd-ground-arm.jpg)

The second variant stands on a low deck plate. Compare the shadow under its folded link with the open clearance of the overhead variant.

[Reproduce this view and compare LOD costs](../../../README.md#native-gallery-review).

[Main Hangar equipment](../README.md) · [Source](index.ts)

Both installations use the same static forward-kinematic chain. They are separate
builders because their mounting faces and dimensions differ. Each link receives
an **absolute** pitch in the YZ plane, not an increment to its parent's angle.
The next hinge advances by `[0, sign × length × cos(a), length × sin(a)]`
for sign −1 on a rail and +1 on a pedestal. Positive pitch moves toward +Z.
Changing an upstream angle transports the following joints without rewriting
their chosen angles. A zero extension omits the extra link. A positive extension
must be at least `1.28 × knuckle` metres on the rail and 41% of that on the pedestal
to keep the adjoining bearings apart.

Each physical pin owns stepped races, seals and studs. Each beam carries a web,
longitudinal flanges and optional actuator rods. Near views retain fasteners;
mid detail retains the side structure; far uses fewer radial samples and omits
fine trim. A split end publishes two individually framed
`star-wars:handling.toolFace` v1 ports at the tips of the visible shoes. Separate
oriented boxes preserve the opening. A single shoe emits one port. Neither
installation simulates control, motion, payload dynamics or path planning.

## Overhead cargo manipulator

`/models.html?model=star-wars%2Finvisible-hand-ceiling-arm`

The suspended carriage is built at the centre of the underside of a host rail.
Its upper face is at Y = 0. All links descend. The default three-link crane has
a split head. Place a second occurrence at a different rail seat instead of
baking a fixed pair into the builder. The smaller service example changes reach,
scale, wrist and contact topology on this same rig.

![Overhead cargo manipulator · editable presets in the Models renderer](overhead.jpg)

From left to right:

- **Cargo rail**: Dark articulated boom with an open two-tine end.
- **Short service rail**: Compact suspended fixture with a service shoe.
- **High-clearance fold**: Wide grip, shallow drop and heavily painted knuckles.

### Rail controls

Lengths are in metres before uniform scale. Angles are in degrees; counts
are integers. Packed sRGB colours, metal polish and wear are independent.
The separate `lod` selector only changes the rendering representation.

| Key            | Default    | Range / step      | Meaning                             |
| -------------- | ---------- | ----------------- | ----------------------------------- |
| `scale`        | `1`        | 0.25–1.75 / 0.01  | Uniform scale                       |
| `shoulder`     | `27`       | -58–58 / 1        | Shoulder from vertical (°)          |
| `elbow`        | `-49`      | -63–63 / 1        | Second link from vertical (°)       |
| `firstLength`  | `3.15`     | 2.3–4.9 / 0.01    | Shoulder pitch length (m)           |
| `secondLength` | `3.6`      | 2.2–5.2 / 0.01    | Elbow pitch length (m)              |
| `extension`    | `4.05`     | 0–5.5 / 0.01      | Additional boom length (m; 0 omits) |
| `reachAngle`   | `21`       | -58–58 / 1        | Extra boom from vertical (°)        |
| `wrist`        | `15`       | -67–67 / 1        | Head from vertical (°)              |
| `linkGirth`    | `1`        | 0.72–1.24 / 0.01  | Beam depth multiplier               |
| `knuckle`      | `1`        | 0.8–1.16 / 0.01   | Bearing size multiplier             |
| `taper`        | `0.81`     | 0.61–1 / 0.01     | Girth remaining at tip              |
| `hydraulic`    | `true`     | off / on          | Exposed actuator rods               |
| `stiffeners`   | `3`        | 0–7 / 1           | Batten pairs per beam               |
| `dogs`         | `6`        | 3–10 / 1          | Studs per bearing face              |
| `fork`         | `true`     | off / on          | Split maintenance head              |
| `mouth`        | `0.56`     | 0.18–1 / 0.01     | Clear jaw width (m)                 |
| `tipLength`    | `1.12`     | 0.61–1.86 / 0.01  | Head reach (m)                      |
| `mountLength`  | `2.42`     | 1.74–3.1 / 0.01   | Bed length (m)                      |
| `mountWidth`   | `1.45`     | 1.24–2.1 / 0.01   | Bed width (m)                       |
| `body`         | `0x30394a` | 0x000000–0xffffff | body colour                         |
| `edge`         | `0x8492a2` | 0x000000–0xffffff | edge colour                         |
| `dark`         | `0x161e2b` | 0x000000–0xffffff | dark colour                         |
| `liner`        | `0x0d141d` | 0x000000–0xffffff | liner colour                        |
| `accent`       | `0x747f8f` | 0x000000–0xffffff | accent colour                       |
| `polish`       | `0.53`     | 0–1 / 0.01        | Metal polish                        |
| `wear`         | `0.49`     | 0–1 / 0.01        | Surface wear                        |

### Rail interface and cost

`star-wars:handling.makeRailManipulator` → `star-wars:handling.RailManipulator`. Required `ceiling` mount:
`star-wars:main.crane-seat` v1. Default local X / Y / Z spans (m):
`-0.725…0.725 / -11.291…0.000 / -1.767…1.945`.

![Overhead cargo manipulator · actual LODs, orthographic checks and alternate designs](overhead-views.jpg)

Top: default near, mid and far at the same camera. Middle: front, left, back.
Bottom: right, second and third presets. [Capture conditions](../README.md#verification).

| LOD | Triangles | Vertices | Geometry bytes | Draws | Visible owners |
| --- | --------: | -------: | -------------: | ----: | -------------: |
| 0   |      7456 |    18448 |         487488 |     5 |            164 |
| 1   |      3016 |     7456 |         197040 |     5 |             88 |
| 2   |      1248 |     3120 |          82368 |     4 |             46 |

Default logical inventory: **173** parts, **164** surface slots,
**3** attachment port(s), **1** required supports.
The SDK construction description occupies 76585 bytes as compact UTF-8 JSON;
12 static boxes project to 5184 bytes of unindexed contact triangles.
Neither figure is included in the geometry column.

## Deck maintenance arm

`/models.html?model=star-wars%2Finvisible-hand-ground-arm`

The base is centred on its underside at Y = 0. This floor rig rises from the
deck, rather than hovering at the low point of an inverted ceiling machine. A
shorter carriage, bearing pitch and two links give the compact footprint in the
reference. The transfer preset adds a third boom and replaces the single shoe
with a split head.

![Deck maintenance arm · editable presets in the Models renderer](pedestal.jpg)

From left to right:

- **Folded service arm**: Offset elbow on a dark anchored foot.
- **Transfer fork**: Long twin tines and an extra upright link.
- **Jointed stand**: Low silver pedestal with near-horizontal end shoe.

### Pedestal controls

Lengths are in metres before uniform scale. Angles are in degrees; counts
are integers. Packed sRGB colours, metal polish and wear are independent.
The separate `lod` selector only changes the rendering representation.

| Key            | Default    | Range / step      | Meaning                             |
| -------------- | ---------- | ----------------- | ----------------------------------- |
| `scale`        | `1`        | 0.25–1.75 / 0.01  | Uniform scale                       |
| `shoulder`     | `55`       | -58–58 / 1        | Shoulder from vertical (°)          |
| `elbow`        | `-49`      | -63–63 / 1        | Second link from vertical (°)       |
| `firstLength`  | `1.21`     | 0.95–1.85 / 0.01  | Shoulder pitch length (m)           |
| `secondLength` | `1.36`     | 0.95–2.1 / 0.01   | Elbow pitch length (m)              |
| `extension`    | `0`        | 0–1.9 / 0.01      | Additional boom length (m; 0 omits) |
| `reachAngle`   | `18`       | -58–58 / 1        | Extra boom from vertical (°)        |
| `wrist`        | `-49`      | -67–67 / 1        | Head from vertical (°)              |
| `linkGirth`    | `1`        | 0.72–1.24 / 0.01  | Beam depth multiplier               |
| `knuckle`      | `1`        | 0.8–1.16 / 0.01   | Bearing size multiplier             |
| `taper`        | `0.81`     | 0.61–1 / 0.01     | Girth remaining at tip              |
| `hydraulic`    | `true`     | off / on          | Exposed actuator rods               |
| `stiffeners`   | `2`        | 0–7 / 1           | Batten pairs per beam               |
| `dogs`         | `4`        | 3–10 / 1          | Studs per bearing face              |
| `fork`         | `false`    | off / on          | Split maintenance head              |
| `mouth`        | `0.29`     | 0.09–0.46 / 0.01  | Clear jaw width (m)                 |
| `tipLength`    | `0.39`     | 0.23–0.71 / 0.01  | Head reach (m)                      |
| `mountLength`  | `1.46`     | 1.07–1.83 / 0.01  | Bed length (m)                      |
| `mountWidth`   | `1.17`     | 0.86–1.64 / 0.01  | Bed width (m)                       |
| `body`         | `0x424a54` | 0x000000–0xffffff | body colour                         |
| `edge`         | `0x8492a2` | 0x000000–0xffffff | edge colour                         |
| `dark`         | `0x161e2b` | 0x000000–0xffffff | dark colour                         |
| `liner`        | `0x0d141d` | 0x000000–0xffffff | liner colour                        |
| `accent`       | `0x747f8f` | 0x000000–0xffffff | accent colour                       |
| `polish`       | `0.53`     | 0–1 / 0.01        | Metal polish                        |
| `wear`         | `0.49`     | 0–1 / 0.01        | Surface wear                        |

### Pedestal interface and cost

`star-wars:handling.makePedestalManipulator` → `star-wars:handling.PedestalManipulator`. Required `deck` mount:
`star-wars:hand.deckMount` v1. Default local X / Y / Z spans (m):
`-0.585…0.585 / 0.000…2.453 / -0.730…1.195`.

![Deck maintenance arm · actual LODs, orthographic checks and alternate designs](pedestal-views.jpg)

Top: default near, mid and far at the same camera. Middle: front, left, back.
Bottom: right, second and third presets. [Capture conditions](../README.md#verification).

| LOD | Triangles | Vertices | Geometry bytes | Draws | Visible owners |
| --- | --------: | -------: | -------------: | ----: | -------------: |
| 0   |      5068 |    12568 |         332040 |     5 |            103 |
| 1   |      2204 |     5456 |         144168 |     5 |             63 |
| 2   |       920 |     2300 |          60720 |     4 |             34 |

Default logical inventory: **110** parts, **103** surface slots,
**2** attachment port(s), **1** required supports.
The SDK construction description occupies 47678 bytes as compact UTF-8 JSON;
9 static boxes project to 3888 bytes of unindexed contact triangles.
Neither figure is included in the geometry column.
