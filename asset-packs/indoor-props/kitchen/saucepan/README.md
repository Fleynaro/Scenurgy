# Saucepan

An open straight-sided saucepan with a rolled rim, flared grip and riveted bolster.

Gallery ID: `indoor-props/saucepan`. [Builder](index.ts).

![Generated Saucepan in the first preset](preview.jpg)

## Editable examples

- **Garnet cookshop**: An open straight-sided saucepan with a rolled rim, flared grip and riveted bolster.
- **Tall milk pan**: Long narrow body with a lifted slim handle.
- **Broad reduction pan**: Wide tapered shell with an extended wooden handle.

## Controls

Each row is editable after applying any example. Distances are millimetres before scaling. Positive Y points up. The close, medium and far representations use the same local part keys for retained geometry.

| Key       | Range     | Default | Purpose                                                                        |
| :-------- | :-------- | ------: | :----------------------------------------------------------------------------- |
| `radius`  | 60–130 mm |      87 | Top radius of the open vessel.                                                 |
| `height`  | 56–136 mm |      91 | Exterior wall height.                                                          |
| `taper`   | 0–23 %    |       7 | Reduction from opening to base.                                                |
| `wall`    | 2–6 mm    |       3 | Side and base thickness.                                                       |
| `reach`   | 96–235 mm |     159 | Extension from the side to the grip tip.                                       |
| `rise`    | 4–62 mm   |      26 | Upturn over the grip length.                                                   |
| `knob`    | 8–20 mm   |      13 | End radius of the turned grip.                                                 |
| `cuff`    | 16–42 %   |      25 | Fraction of handle length covered by the metal mount.                          |
| `stripes` | 0–4       |       2 | Narrow waist stripes.                                                          |
| `scale`   | 50–180 %  |     100 | Uniform size relative to the dimensions below.                                 |
| `depth`   | 65–140 %  |     100 | Additional stretch along local Z; also affects fittings and inlays.            |
| `body`    | sRGB8     | #8D3930 | Packed sRGB8 for the main material; independent of the physical substrate.     |
| `accent`  | sRGB8     | #4E2418 | Packed sRGB8 for secondary parts; independent of the physical substrate.       |
| `trim`    | sRGB8     | #C8CAC5 | Packed sRGB8 for edge and detail parts; independent of the physical substrate. |
| `polish`  | 0–100 %   |      50 | Reduce microsurface roughness without changing the substrate.                  |
| `wear`    | 0–100 %   |       4 | Add weathering and increase microsurface roughness.                            |
| `detail`  | 0–2       |       0 | 0 close, 1 medium, 2 far. Changes actual tessellation.                         |

Screenshot: the actual close-level geometry and material factors rendered offline with Babylon.js in headless Chromium. Studio lighting is not baked into the object.

## Geometry and measurement

The first preset resolves 9 surface parts under `object`, including `pot`, `lip`, `bolster`, `ferrule`, `rivet.-1`, `rivet.1`, `band.0`. The same address is used for the construction slot and the geometry range. See [construction, algorithms and local reproduction](../../home/README.md).

| LOD | Indexed triangles | Buffer bytes | Retained IDs |
| --: | ----------------: | -----------: | -----------: |
|   0 |              2440 |        52176 |            9 |
|   1 |              1040 |        23760 |            9 |
|   2 |               264 |         7344 |            7 |

## Native Models review

![Saucepan · Garnet cookshop · native Babylon HD](context.jpg)

**Saucepan · Garnet cookshop** · 2,440 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
