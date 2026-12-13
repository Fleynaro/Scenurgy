# Walk-in wing console

![Walk-in wing console · Open station · Babylon HD, deck](hd.jpg)

The open side exposes the standing area. The angled controls should continue around the operator without closing the entrance.

[Reproduce this view and compare LOD costs](../../README.md#native-gallery-review).

[Observation deck props](../README.md) · [Builder](index.ts) · `/models.html?model=star-wars%2Fhand-walk-in-console`

A standing station with **six inclined displays around an open well**. The default
takes its outline, stepped legs and red/blue readouts from the supplied close-up.
It is a separately installed model, not an edit to the earlier [pedestal console](../wing-console/README.md).
The name describes the shape, not an official prop designation. See [reference and scale](../README.md#reference-and-scale).

![Open station, Wide watch and Short bank in the Models viewer](examples.jpg)

- **Open station**: six charcoal bays, a 1.08 m entrance and warm outer lights.
- **Wide watch**: eight pale bays with a wider opening, a higher rim and amber displays.
- **Short bank**: four low bays with cool indicators and no rear lights.

## Placement

`star-wars:hand.makeWalkInWingConsole` → `star-wars:hand.WalkInWingConsole` (pack 1.12 onward).
The required `star-wars:hand.deckMount` v1 is at the **centre of the standing area**.
+Y is up. The opening faces local +Z: walk towards the origin from positive Z.
The room supplies the level floor, including the approach. There is no extra platform,
threshold, hidden drum or obstacle across this approach. The raised ledges are on the legs.

```ts
import { placeWalkInConsole } from "@scenurgy/star-wars-pack/props/invisible-hand/walk-in-console";

const station = placeWalkInConsole(
  meshes,
  0,
  { id: "aft.station", at: [0, 0, 0], yaw: Math.PI },
  { panels: 7, throat: 1.14, sweep: 207 },
);
```

Use `station.contact` (world-space XYZ triangles) for room contact. The overall bounding
box is a broad-phase reservation **only**: using it as a wall would seal the opening.
`construction` remains local, `deckPose` places it once, and the returned mount, surface
slots and part names are prefixed with the occurrence ID. Each shoe has a required
floor contact with a nominal 26 kg share of the load. Two short solid boxes per strip
follow the chord of each bay, giving 48 conservative boxes on the default. Contacts,
support loads and mounts do not change with detail. The inclined face has static
emissive markings, not interactive electronics.

## Controls

These 28 values describe the construction. All lengths are metres; angle and count
steps are integers. Use `buildWalkInConsole(level, edits)` for a standalone local model,
`walkInSettings(edits, true)` for sparse edits or `walkInSettings(saved)` to validate a
complete assignment. The separate Models selector `lod` accepts near, mid or far.

| Field         | Default    | Range / step        | Meaning                                                             |
| ------------- | ---------- | ------------------- | ------------------------------------------------------------------- |
| `throat`      | 1.08       | 1.02–1.22 / 0.01    | Minimum clear width at the entrance                                 |
| `radius`      | 1.10       | 1.01–1.35 / 0.01    | Outer radius of the sloped panels                                   |
| `sweep`       | 218        | 160–228 / 1         | Total wrap in degrees                                               |
| `panels`      | 6          | 4–10 / 1            | Number of separately supported bays                                 |
| `height`      | 1.245      | 1.11–1.48 / 0.005   | Height of the outer edge                                            |
| `kick`        | 0.385      | 0.285–0.47 / 0.005  | Height of the low vertical skirt                                    |
| `shoe`        | 0.055      | 0.035–0.081 / 0.001 | Radial thickness of the foot                                        |
| `ledge`       | 0.083      | 0.05–0.106 / 0.001  | Knee setback above the foot                                         |
| `rake`        | 0.035      | 0–0.055 / 0.001     | Additional outward run of the rising support                        |
| `bevel`       | 0.029      | 0.01–0.046 / 0.001  | Corner cut in panel coordinates                                     |
| `drop`        | 0.265      | 0.125–0.345 / 0.005 | Height difference from outer to inner edge                          |
| `lip`         | 0.081      | 0.058–0.119 / 0.001 | Vertical thickness of the panel housing                             |
| `separation`  | 0.049      | 0.01–0.12 / 0.001   | Gap fraction between adjacent uprights                              |
| `reveal`      | 0.034      | 0.018–0.069 / 0.001 | Display inset in panel coordinates                                  |
| `keys`        | 6          | 3–9 / 1             | Keys or scale ticks per face                                        |
| `traces`      | 4          | 1–6 / 1             | Dial divisions or readout lines                                     |
| `alternation` | 3          | 1–6 / 1             | Period of the alternate indicator motif; 1 gives uniform dial banks |
| `lamps`       | true       | on / off            | Light strips on the outer edge                                      |
| `intensity`   | 0.49       | 0–1 / 0.01          | Lens and readout emission                                           |
| `polish`      | 0.28       | 0–1 / 0.01          | Alloy smoothness and clear finish                                   |
| `wear`        | 0.14       | 0–1 / 0.01          | Weathering on non-emissive surfaces                                 |
| `shell`       | `0x3e4a51` | sRGB8 integer       | Load-bearing body                                                   |
| `trim`        | `0x879194` | sRGB8 integer       | Chamfered metal rim                                                 |
| `shadow`      | `0x171d28` | sRGB8 integer       | Dark display face and insets                                        |
| `lamp`        | `0xc93930` | sRGB8 integer       | Primary indicator colour                                            |
| `blue`        | `0x2966c2` | sRGB8 integer       | Secondary keys and arcs                                             |
| `mark`        | `0x8bacfb` | sRGB8 integer       | Fine stripes and legends                                            |
| `warm`        | `0xffd7a5` | sRGB8 integer       | Outer lights and highlights                                         |

## Verification

![Front, rear, sides, top and three perspective LODs](views.jpg)

Top row: front, back, left, right. Bottom row: plan, near, mid, far. Native Models
captures in Chromium using SwiftShader. Each face retains its rim, glass and major
colour fields. Tiny legends disappear first, then keys and scale marks. Render
detail is not used as a substitute for collision geometry.

| LOD  | Triangles | Vertices | Buffer bytes | Draws |
| ---- | --------: | -------: | -----------: | ----: |
| Near |     6,264 |   13,296 |      356,688 |     7 |
| Mid  |     3,080 |    6,640 |      177,840 |     7 |
| Far  |     1,176 |    2,616 |       69,840 |     6 |

Default indexed positions, normals and indices, not frame times or mobile measurements.
The [focused suite](../../../../../tests/integration/assets/star-walk-in-console.test.ts)
checks a 60 cm body against triangles and solid proxies, opposite-wall hits at six heights,
the six displayed faces and their floor contacts, both deck poses, three preset builds
at all LODs and 63 independent combinations of count and wrap.

```sh
npx vitest run tests/integration/assets/star-walk-in-console.test.ts
```
