# R2-series astromech

![R2-series astromech · R2-D2 · Babylon HD, deck](hd.jpg)

The blue bands continue from the body onto the head. Check the reflection on the dome, the smaller inset lens and the separate shadows of the supports.

[Reproduce this view and compare LOD costs](../../README.md#native-gallery-review).

[Placement and checks](../README.md) · [Builder](index.ts) · `/models.html?model=star-wars%2Fdroid-astromech`

The supplied hangar view places the blue-white droid near the wall. The
[official R2-D2 entry](https://www.starwars.com/databank/r2-d2) anchors the name and
1.09 m height; the [astromech entry](https://www.starwars.com/databank/astromech-droid)
identifies the family. The [front detail reference](https://store.shopping.yahoo.co.jp/kiyahobby/4573102587626.html)
informed the opposing service strips, twin vents and ankle leads. Dimensions other
than height are estimates. No reference image is used as a texture.

![Three R2-series astromech presets in the Models viewer](examples.jpg)

From left to right: **R2-D2** (blue, two feet), **Copper surveyor** (wider, three feet, angled head)
and **Night service** (teal, narrow body with a taller dome).

## Construction

`star-wars:droid.makeAstromech` → `star-wars:droid.Astromech`. The shell is turned
in horizontal sections. Hatches wrap around the barrel, leaving the front arc for
grilles and raised paddles. Crown panels follow an ellipsoid, not a cylinder:
the pitch of each lens uses the local surface normal. All dome features rotate around
the same pivot; shoulder and foot positions stay fixed. The front indicator,
dark lens, projector, grilles and sockets each have separate pickup ranges.

The two side shoes carry a nominal 16 kg each. With `thirdFoot`, the side allocations
become 12 kg each and the new shoe takes 8 kg. The support exists at every detail
level only if its foot exists. Far geometry keeps the cap, eye, main service
markings and load-bearing structure but drops lead wires, small hatch seams,
pins and grille slats.

## Parameters

These 33 controls compose independently. Metric anatomy values describe the nominal
model before width, height and depth scaling. Pose angles are degrees; placement
yaw is radians. The separate `lod` selector requests near, mid or far and does
not alter the construction.

| Field        | Default    | Range / step        | Meaning                         |
| ------------ | ---------- | ------------------- | ------------------------------- |
| `height`     | `1.09`     | 0.85–1.32 / 0.01    | Height (m)                      |
| `breadth`    | `1`        | 0.79–1.24 / 0.01    | Width multiplier                |
| `depth`      | `1`        | 0.79–1.24 / 0.01    | Depth multiplier                |
| `radius`     | `0.219`    | 0.19–0.241 / 0.001  | Barrel radius (m)               |
| `dome`       | `0.278`    | 0.245–0.315 / 0.001 | Head height (m)                 |
| `headTurn`   | `0`        | -160–160 / 1        | Dome yaw (degrees)              |
| `petals`     | `6`        | 4–10 / 1            | Crown panels                    |
| `petalWidth` | `0.91`     | 0.56–0.96 / 0.01    | Painted crown fraction          |
| `eye`        | `0.033`    | 0.024–0.043 / 0.001 | Radar lens radius (m)           |
| `eyeYaw`     | `-3`       | -13–9 / 1           | Main optic offset (degrees)     |
| `projection` | `0.027`    | 0.012–0.049 / 0.001 | Projection lens depth (m)       |
| `ring`       | `0.015`    | 0.008–0.024 / 0.001 | Equatorial trim width (m)       |
| `doors`      | `10`       | 7–14 / 1            | Side and rear hatches           |
| `slots`      | `6`        | 3–9 / 1             | Front indicators                |
| `slats`      | `4`        | 2–7 / 1             | Slats per grille                |
| `offset`     | `0.048`    | 0.035–0.068 / 0.001 | Shoulder centre beyond body (m) |
| `arm`        | `0.046`    | 0.039–0.052 / 0.001 | Carriage half-width (m)         |
| `foot`       | `0.324`    | 0.27–0.396 / 0.002  | Shoe length (m)                 |
| `spread`     | `0.015`    | 0–0.046 / 0.001     | Outward ankle offset (m)        |
| `thirdFoot`  | `false`    | on / off            | Centre foot                     |
| `leads`      | `true`     | on / off            | Exposed ankle leads             |
| `rearOptic`  | `true`     | on / off            | Rear dome optic                 |
| `hull`       | `0xe8e9e5` | sRGB8 integer       | hull colour                     |
| `metal`      | `0xb5bec5` | sRGB8 integer       | metal colour                    |
| `accent`     | `0x114d9c` | sRGB8 integer       | accent colour                   |
| `dark`       | `0x3d4850` | sRGB8 integer       | dark colour                     |
| `optic`      | `0x101622` | sRGB8 integer       | optic colour                    |
| `signal`     | `0xff3226` | sRGB8 integer       | signal colour                   |
| `light`      | `0x85cafa` | sRGB8 integer       | light colour                    |
| `copper`     | `0x8e5236` | sRGB8 integer       | copper colour                   |
| `intensity`  | `0.54`     | 0–1 / 0.01          | Optical emission                |
| `polish`     | `0.48`     | 0–1 / 0.01          | Shell polish                    |
| `wear`       | `0.19`     | 0–1 / 0.01          | Surface wear                    |

## Measured output

![Orthographic views and perspective at three levels](views.jpg)

Top row: front, rear, left and right. Bottom row: top and near, mid and far views.
The first preset has 206 logical parts including the root and 16 static collision boxes.

| LOD  | Triangles | Vertices | Buffer bytes | Draws | Visible parts |
| ---- | --------: | -------: | -----------: | ----: | ------------: |
| Near |    17,508 |   38,504 |    1,029,144 |     8 |           205 |
| Mid  |     8,556 |   18,752 |      501,384 |     7 |           181 |
| Far  |     2,860 |    6,360 |      169,800 |     6 |            82 |

See [verification](../README.md#checks-and-reproduction) for capture conditions and limitations.
