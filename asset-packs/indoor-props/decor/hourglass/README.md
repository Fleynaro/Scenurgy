# Hourglass

A framed sand timer with twin glass bulbs, sand mounds and an adjustable stream.

Gallery ID: `indoor-props/hourglass`. [Builder](index.ts).

![Generated Hourglass in the first preset](preview.jpg)

## Editable examples

- **Walnut timer**: A framed sand timer with twin glass bulbs, sand mounds and an adjustable stream.
- **Apothecary timer**: Small broad bulbs and a simple three-post frame.
- **Spent sandglass**: Tall heavily guarded timer with sand at rest.

## Controls

Each row is editable after applying any example. Distances are millimetres before scaling. Positive Y points up. The close, medium and far representations use the same local part keys for retained geometry.

| Key         | Range      | Default | Purpose                                                                        |
| :---------- | :--------- | ------: | :----------------------------------------------------------------------------- |
| `radius`    | 41–93 mm   |      62 | End plate radius.                                                              |
| `height`    | 137–322 mm |     216 | Total height.                                                                  |
| `plate`     | 8–22 mm    |      14 | Thickness of wooden plates.                                                    |
| `bulb`      | 49–74 %    |      66 | Bulb diameter relative to frame.                                               |
| `throat`    | 3–9 mm     |       5 | Width scale of the throat.                                                     |
| `columns`   | 3–7        |       4 | Post count.                                                                    |
| `shaft`     | 3–8 mm     |       5 | Post radius.                                                                   |
| `remaining` | 0–100 %    |      42 | Sand remaining in the upper chamber.                                           |
| `stream`    | 0–2 mm     |       1 | Visible falling thread radius.                                                 |
| `scale`     | 50–180 %   |     100 | Uniform size relative to the dimensions below.                                 |
| `depth`     | 65–140 %   |     100 | Additional stretch along local Z; also affects fittings and inlays.            |
| `body`      | sRGB8      | #ABC8C3 | Packed sRGB8 for the main material; independent of the physical substrate.     |
| `accent`    | sRGB8      | #D09952 | Packed sRGB8 for secondary parts; independent of the physical substrate.       |
| `trim`      | sRGB8      | #774023 | Packed sRGB8 for edge and detail parts; independent of the physical substrate. |
| `polish`    | 0–100 %    |      50 | Reduce microsurface roughness without changing the substrate.                  |
| `wear`      | 0–100 %    |       4 | Add weathering and increase microsurface roughness.                            |
| `detail`    | 0–2        |       0 | 0 close, 1 medium, 2 far. Changes actual tessellation.                         |

Screenshot: the actual close-level geometry and material factors rendered offline with Babylon.js in headless Chromium. Studio lighting is not baked into the object.

## Geometry and measurement

The first preset resolves 18 surface parts under `object`, including `bottom`, `top`, `post.0`, `post.1`, `post.2`, `post.3`, `collar.0.-1`. The same address is used for the construction slot and the geometry range. See [construction, algorithms and local reproduction](../../home/README.md).

| LOD | Indexed triangles | Buffer bytes | Retained IDs |
| --: | ----------------: | -----------: | -----------: |
|   0 |              4208 |        98400 |           18 |
|   1 |              1408 |        38400 |           18 |
|   2 |               352 |        11520 |           10 |

## Optional Site stock

The [opt-in Site recipe](../../site-display.ts) has a standing 0.47 m high
configuration, a 0.42 × 0.42 m surveyed parcel and no timed motion. The same
underlying part kernels serve both display tiers. Its base must have actual
indexed bearing; glass is optically transmissive and has rigid contact, while
the visible sand is opaque and does not form a separate rigid body. This is
a passive object, not a clock, light source or attached tabletop award. The
existing Gallery images above document the native source, not the new World
stock view.

Run
`npm exec vitest run tests/integration/assets/site-native-material.test.ts`
to exercise explicit host linking, both detail tiers, cold recovery and
material absence or substitution refusal.

## Native Models review

![Hourglass · Walnut timer · native Babylon HD](context.jpg)

**Hourglass · Walnut timer** · 4,208 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
