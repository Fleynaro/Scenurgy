# Towel rail

A wall bar with return brackets, mounting roses and optional second rail.

Gallery ID: `indoor-props/towel-rail`. [Builder](index.ts).

![Generated Towel rail in the first preset](preview.jpg)

## Editable examples

- **Hotel rail**: A wall bar with return brackets, mounting roses and optional second rail.
- **Single bar**: Tight standoff and one slim bar.
- **Wide rack**: Heavy brackets and deep drop.

## Controls

Each row is editable after applying any example. Distances are millimetres before scaling. Positive Y points up. The close, medium and far representations use the same local part keys for retained geometry.

| Key           | Range      | Default | Purpose                                                                        |
| :------------ | :--------- | ------: | :----------------------------------------------------------------------------- |
| `span`        | 323–922 mm |     609 | Span between mounting roses.                                                   |
| `reach`       | 49–143 mm  |      87 | Stand-off from the wall.                                                       |
| `rail`        | 8–19 mm    |      12 | Primary bar radius.                                                            |
| `rose`        | 22–51 mm   |      35 | Radius of mounting roses.                                                      |
| `plate`       | 7–24 mm    |      13 | Depth of mounting plates.                                                      |
| `returnGauge` | 7–19 mm    |      11 | Bracket radius.                                                                |
| `gap`         | 0–142 mm   |      77 | Second bar drop, zero for a single rail.                                       |
| `collar`      | 9–37 mm    |      22 | Width of the contrasting collar.                                               |
| `pins`        | 0–5        |       3 | Fasteners around each plate.                                                   |
| `scale`       | 50–180 %   |     100 | Uniform size relative to the dimensions below.                                 |
| `depth`       | 65–140 %   |     100 | Additional stretch along local Z; also affects fittings and inlays.            |
| `body`        | sRGB8      | #BBC3CB | Packed sRGB8 for the main material; independent of the physical substrate.     |
| `accent`      | sRGB8      | #343E42 | Packed sRGB8 for secondary parts; independent of the physical substrate.       |
| `trim`        | sRGB8      | #D0A354 | Packed sRGB8 for edge and detail parts; independent of the physical substrate. |
| `polish`      | 0–100 %    |      50 | Reduce microsurface roughness without changing the substrate.                  |
| `wear`        | 0–100 %    |       4 | Add weathering and increase microsurface roughness.                            |
| `detail`      | 0–2        |       0 | 0 close, 1 medium, 2 far. Changes actual tessellation.                         |

Screenshot: the actual close-level geometry and material factors rendered offline with Babylon.js in headless Chromium. Studio lighting is not baked into the object.

## Geometry and measurement

The first preset resolves 16 surface parts under `object`, including `rose.-1`, `rose.1`, `bar`, `second-bar`, `arm.-1`, `lower-return.-1`, `arm.1`. The same address is used for the construction slot and the geometry range. See [construction, algorithms and local reproduction](../../home/README.md).

| LOD | Indexed triangles | Buffer bytes | Retained IDs |
| --: | ----------------: | -----------: | -----------: |
|   0 |              1520 |        50016 |           16 |
|   1 |               736 |        26304 |           16 |
|   2 |               224 |         9408 |           10 |

## Native Models review

![Towel rail · Hotel rail · native Babylon HD](context.jpg)

**Towel rail · Hotel rail** · 1,520 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
