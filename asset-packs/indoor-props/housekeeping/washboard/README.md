# Washboard

A corrugated metal insert in a standing wooden frame with exposed legs.

Gallery ID: `indoor-props/washboard`. [Builder](index.ts).

![Generated Washboard in the first preset](preview.jpg)

## Editable examples

- **Galvanized insert**: A corrugated metal insert in a standing wooden frame with exposed legs.
- **Cottage board**: Short legs and a thick top rail.
- **Laundry house**: Tall frame and dense ridges.

## Controls

Each row is editable after applying any example. Distances are millimetres before scaling. Positive Y points up. The close, medium and far representations use the same local part keys for retained geometry.

| Key         | Range      | Default | Purpose                                                                        |
| :---------- | :--------- | ------: | :----------------------------------------------------------------------------- |
| `width`     | 211–447 mm |     326 | Outer width.                                                                   |
| `height`    | 361–748 mm |     545 | Overall height.                                                                |
| `rail`      | 17–39 mm   |      29 | Timber rail width.                                                             |
| `thickness` | 14–35 mm   |      27 | Front to back depth.                                                           |
| `feet`      | 48–154 mm  |     110 | Clear leg length.                                                              |
| `header`    | 39–104 mm  |      84 | Top rail height.                                                               |
| `ribs`      | 9–28       |      18 | Raised ridge count.                                                            |
| `rise`      | 3–11 mm    |       7 | Depth of each curved ridge.                                                    |
| `bolts`     | 0–6        |       4 | Fasteners on each side.                                                        |
| `scale`     | 50–180 %   |     100 | Uniform size relative to the dimensions below.                                 |
| `depth`     | 65–140 %   |     100 | Additional stretch along local Z; also affects fittings and inlays.            |
| `body`      | sRGB8      | #966636 | Packed sRGB8 for the main material; independent of the physical substrate.     |
| `accent`    | sRGB8      | #ABB4B7 | Packed sRGB8 for secondary parts; independent of the physical substrate.       |
| `trim`      | sRGB8      | #DBB779 | Packed sRGB8 for edge and detail parts; independent of the physical substrate. |
| `polish`    | 0–100 %    |      50 | Reduce microsurface roughness without changing the substrate.                  |
| `wear`      | 0–100 %    |       4 | Add weathering and increase microsurface roughness.                            |
| `detail`    | 0–2        |       0 | 0 close, 1 medium, 2 far. Changes actual tessellation.                         |

Screenshot: the actual close-level geometry and material factors rendered offline with Babylon.js in headless Chromium. Studio lighting is not baked into the object.

## Geometry and measurement

The first preset resolves 31 surface parts under `object`, including `post.-1`, `post.1`, `header`, `rail`, `sheet`, `ridge.0`, `ridge.1`. The same address is used for the construction slot and the geometry range. See [construction, algorithms and local reproduction](../../home/README.md).

| LOD | Indexed triangles | Buffer bytes | Retained IDs |
| --: | ----------------: | -----------: | -----------: |
|   0 |              1936 |        57888 |           31 |
|   1 |               880 |        29280 |           31 |
|   2 |               288 |        12288 |           23 |

## Native Models review

![Washboard · Galvanized insert · native Babylon HD](context.jpg)

**Washboard · Galvanized insert** · 1,936 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
