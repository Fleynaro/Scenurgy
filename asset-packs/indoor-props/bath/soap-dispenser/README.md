# Soap dispenser

A refillable bottle with formed shoulders, exposed stem and a downturned nozzle.

Gallery ID: `indoor-props/soap-dispenser`. [Builder](index.ts).

![Generated Soap dispenser in the first preset](preview.jpg)

## Editable examples

- **Ocean ceramic**: A refillable bottle with formed shoulders, exposed stem and a downturned nozzle.
- **Compact washroom**: Low jar and short pump.
- **Apothecary**: Tall bottle with relief ribs.

## Controls

Each row is editable after applying any example. Distances are millimetres before scaling. Positive Y points up. The close, medium and far representations use the same local part keys for retained geometry.

| Key        | Range     | Default | Purpose                                                                        |
| :--------- | :-------- | ------: | :----------------------------------------------------------------------------- |
| `radius`   | 27–64 mm  |      44 | Vessel radius.                                                                 |
| `height`   | 94–195 mm |     138 | Height to shoulder.                                                            |
| `neck`     | 28–65 %   |      41 | Opening diameter relative to body.                                             |
| `shoulder` | 11–36 %   |      21 | Proportion of sloped transition.                                               |
| `collar`   | 12–29 mm  |      19 | Screw collar height.                                                           |
| `plunger`  | 9–38 mm   |      25 | Stem extension.                                                                |
| `reach`    | 38–85 mm  |      58 | Projection of the tip.                                                         |
| `drop`     | 5–20 mm   |      12 | Nozzle downturn.                                                               |
| `ribs`     | 0–17      |       8 | Outer grip ridge count.                                                        |
| `scale`    | 50–180 %  |     100 | Uniform size relative to the dimensions below.                                 |
| `depth`    | 65–140 %  |     100 | Additional stretch along local Z; also affects fittings and inlays.            |
| `body`     | sRGB8     | #4D898A | Packed sRGB8 for the main material; independent of the physical substrate.     |
| `accent`   | sRGB8     | #2D3E3F | Packed sRGB8 for secondary parts; independent of the physical substrate.       |
| `trim`     | sRGB8     | #D2AC6E | Packed sRGB8 for edge and detail parts; independent of the physical substrate. |
| `polish`   | 0–100 %   |      50 | Reduce microsurface roughness without changing the substrate.                  |
| `wear`     | 0–100 %   |       4 | Add weathering and increase microsurface roughness.                            |
| `detail`   | 0–2       |       0 | 0 close, 1 medium, 2 far. Changes actual tessellation.                         |

Screenshot: the actual close-level geometry and material factors rendered offline with Babylon.js in headless Chromium. Studio lighting is not baked into the object.

## Geometry and measurement

The first preset resolves 14 surface parts under `object`, including `bottle`, `rib.0`, `rib.1`, `rib.2`, `rib.3`, `rib.4`, `rib.5`. The same address is used for the construction slot and the geometry range. See [construction, algorithms and local reproduction](../../home/README.md).

| LOD | Indexed triangles | Buffer bytes | Retained IDs |
| --: | ----------------: | -----------: | -----------: |
|   0 |              1152 |        42240 |           14 |
|   1 |               656 |        24480 |           14 |
|   2 |               208 |         7200 |            6 |

## Native Models review

![Soap dispenser · Ocean ceramic · native Babylon HD](context.jpg)

**Soap dispenser · Ocean ceramic** · 1,152 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
