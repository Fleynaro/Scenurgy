# Colander

A draining basket of open curved ribs and circular wires on a raised foot.

Gallery ID: `indoor-props/colander`. [Builder](index.ts).

![Generated Colander in the first preset](preview.jpg)

## Editable examples

- **Market basket**: A draining basket of open curved ribs and circular wires on a raised foot.
- **Fine café strainer**: Narrow tall bowl, thinner wires and a denser mesh.
- **Country wash basket**: A large shallow basket with a broad open rim.

## Controls

Each row is editable after applying any example. Distances are millimetres before scaling. Positive Y points up. The close, medium and far representations use the same local part keys for retained geometry.

| Key          | Range     | Default | Purpose                                                                        |
| :----------- | :-------- | ------: | :----------------------------------------------------------------------------- |
| `radius`     | 86–176 mm |     124 | Radius at the reinforced lip.                                                  |
| `height`     | 63–138 mm |      96 | Basket depth excluding its foot.                                               |
| `foot`       | 8–29 mm   |      15 | Elevation provided by the foot.                                                |
| `base`       | 32–63 %   |      44 | Diameter of the flat centre relative to the rim.                               |
| `ribCount`   | 14–45     |      28 | Radial struts distributed around the bowl.                                     |
| `hoops`      | 4–11      |       7 | Ring count across the draining surface.                                        |
| `wire`       | 1–4 mm    |       2 | Cross section of the basket wire.                                              |
| `projection` | 25–64 mm  |      42 | Reach of the carrying ears.                                                    |
| `grip`       | 4–10 mm   |       6 | Cross section of the side grips.                                               |
| `scale`      | 50–180 %  |     100 | Uniform size relative to the dimensions below.                                 |
| `depth`      | 65–140 %  |     100 | Additional stretch along local Z; also affects fittings and inlays.            |
| `body`       | sRGB8     | #BDC5CC | Packed sRGB8 for the main material; independent of the physical substrate.     |
| `accent`     | sRGB8     | #733A2D | Packed sRGB8 for secondary parts; independent of the physical substrate.       |
| `trim`       | sRGB8     | #C89759 | Packed sRGB8 for edge and detail parts; independent of the physical substrate. |
| `polish`     | 0–100 %   |      50 | Reduce microsurface roughness without changing the substrate.                  |
| `wear`       | 0–100 %   |       4 | Add weathering and increase microsurface roughness.                            |
| `detail`     | 0–2       |       0 | 0 close, 1 medium, 2 far. Changes actual tessellation.                         |

Screenshot: the actual close-level geometry and material factors rendered offline with Babylon.js in headless Chromium. Studio lighting is not baked into the object.

## Geometry and measurement

The first preset resolves 40 surface parts under `object`, including `foot`, `centre`, `rib.0`, `rib.1`, `rib.2`, `rib.3`, `rib.4`. The same address is used for the construction slot and the geometry range. See [construction, algorithms and local reproduction](../../home/README.md).

| LOD | Indexed triangles | Buffer bytes | Retained IDs |
| --: | ----------------: | -----------: | -----------: |
|   0 |              8224 |       173760 |           40 |
|   1 |              3088 |        71904 |           40 |
|   2 |              1168 |        32064 |           40 |

## Native Models review

![Colander · Market basket · native Babylon HD](context.jpg)

**Colander · Market basket** · 8,224 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
