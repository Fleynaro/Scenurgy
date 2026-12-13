# B1 battle droid

![B1 battle droid · Hangar watch · Babylon HD, deck](hd.jpg)

A full-height view keeps the narrow ankles and shoulder joints in frame. The light separates the chest markings from the tan plates.

[Reproduce this view and compare LOD costs](../../README.md#native-gallery-review).

[Placement and checks](../README.md) · [Builder](index.ts) · `/models.html?model=star-wars%2Fdroid-b1-battle-droid`

The supplied hangar view shows tall tan droids with red shoulders. This model
stands with empty hands. The [official Battle Droid entry](https://www.starwars.com/databank/battle-droid/)
identifies the B1 and gives the 1.93 m reference height. A
[multi-angle reference](https://www.moddb.com/groups/cis-fans/images/b1-battle-droid)
helped place the long neck, hip axle, cheek openings and small ankle joints.
Other dimensions are estimates; all geometry and finishes are procedural.

![Three B1 battle droid presets in the Models viewer](examples.jpg)

From left to right: **Hangar watch** (sand body and red shoulders), **Ochre sentinel** (longer face,
different stance, one aerial) and **Slate technician** (bare back and no painted yoke).

## Construction

`star-wars:droid.makeB1BattleDroid` → `star-wars:droid.B1BattleDroid`. The body is built
around independent ankle, knee, hip, shoulder, elbow and wrist landmarks. Splayed
rods take a circular section perpendicular to their actual endpoint vector. Stagger
is signed and applied in opposite directions to the two feet, with a 30 kg nominal
allocation at each sole. The feet stay level while the calf and thigh change.

A swept fore-and-aft elliptical loft defines the head. Side optics, tip, hinge
and fins rotate around the neck pivot rather than drifting forward when the
head turns. `band: 0` omits the yoke and restores the shoulder finish; `pack: false`
removes its antennae, cooling ribs and physical proxy regardless of their counts.
At far distance the main optics and body landmarks survive while fine traces, pins,
cooling ribs and aerials disappear.

## Parameters

These 34 controls compose independently. Metric anatomy values describe the nominal
model before width, height and depth scaling. Pose angles are degrees; placement
yaw is radians. The separate `lod` selector requests near, mid or far and does
not alter the construction.

| Field         | Default    | Range / step         | Meaning                  |
| ------------- | ---------- | -------------------- | ------------------------ |
| `height`      | `1.93`     | 1.51–2.34 / 0.01     | Height (m)               |
| `breadth`     | `1`        | 0.79–1.24 / 0.01     | Width multiplier         |
| `depth`       | `1`        | 0.79–1.24 / 0.01     | Depth multiplier         |
| `stance`      | `0.112`    | 0.081–0.174 / 0.001  | Half stance (m)          |
| `step`        | `0.014`    | -0.129–0.129 / 0.001 | Foot stagger (m)         |
| `knee`        | `0.028`    | 0–0.086 / 0.001      | Knee bend (m)            |
| `shin`        | `0.031`    | 0.024–0.042 / 0.001  | Shin flare (m)           |
| `boot`        | `0.263`    | 0.213–0.313 / 0.001  | Foot length (m)          |
| `hip`         | `0.102`    | 0.083–0.127 / 0.001  | Hip spacing (m)          |
| `chest`       | `0.108`    | 0.096–0.129 / 0.001  | Chest half-width (m)     |
| `shoulder`    | `0.18`     | 0.164–0.212 / 0.001  | Shoulder reach (m)       |
| `armSpread`   | `0.135`    | 0.089–0.181 / 0.001  | Outward wrist offset (m) |
| `elbow`       | `0.048`    | -0.013–0.115 / 0.001 | Elbow setback (m)        |
| `handForward` | `0.06`     | -0.035–0.181 / 0.001 | Hand lead (m)            |
| `grip`        | `0.018`    | 0–0.046 / 0.001      | Finger curl (m)          |
| `neck`        | `0.103`    | 0.071–0.147 / 0.001  | Neck backsweep (m)       |
| `look`        | `0`        | -61–61 / 1           | Head yaw (degrees)       |
| `snout`       | `0.269`    | 0.218–0.317 / 0.001  | Face projection (m)      |
| `width`       | `0.061`    | 0.049–0.072 / 0.001  | Head half-width (m)      |
| `eyeSize`     | `0.018`    | 0.012–0.024 / 0.001  | Sensor slit length (m)   |
| `fins`        | `3`        | 2–5 / 1              | Rear fins                |
| `band`        | `0.083`    | 0–0.117 / 0.001      | Shoulder paint depth (m) |
| `pack`        | `true`     | on / off             | Back module              |
| `aerials`     | `2`        | 0–3 / 1              | Aerial count on module   |
| `vents`       | `5`        | 2–8 / 1              | Rear cooling ribs        |
| `hull`        | `0xc4aa87` | sRGB8 integer        | hull colour              |
| `accent`      | `0x893132` | sRGB8 integer        | accent colour            |
| `metal`       | `0x806c53` | sRGB8 integer        | metal colour             |
| `dark`        | `0x423733` | sRGB8 integer        | dark colour              |
| `optic`       | `0x171919` | sRGB8 integer        | optic colour             |
| `light`       | `0xe5aa62` | sRGB8 integer        | light colour             |
| `intensity`   | `0.54`     | 0–1 / 0.01           | Optical emission         |
| `polish`      | `0.48`     | 0–1 / 0.01           | Shell polish             |
| `wear`        | `0.19`     | 0–1 / 0.01           | Surface wear             |

## Measured output

![Orthographic views and perspective at three levels](views.jpg)

Top row: front, rear, left and right. Bottom row: top and near, mid and far views.
The first preset has 120 logical parts including the root and 38 static collision boxes.

| LOD  | Triangles | Vertices | Buffer bytes | Draws | Visible parts |
| ---- | --------: | -------: | -----------: | ----: | ------------: |
| Near |     8,540 |   20,856 |      551,784 |     6 |           119 |
| Mid  |     4,828 |   11,680 |      309,288 |     6 |           115 |
| Far  |     2,304 |    5,280 |      140,544 |     4 |            79 |

See [verification](../README.md#checks-and-reproduction) for capture conditions and limitations.
