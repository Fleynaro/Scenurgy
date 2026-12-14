# Salt shaker

Fluted porcelain salt shaker with screw cap and individually addressed dispensing marks.

Gallery ID: `indoor-props/salt-shaker`. [Builder](index.ts).

![Generated Salt shaker in the first preset](preview.jpg)

## Editable examples

- **Brass and porcelain**: Fluted porcelain salt shaker with screw cap and individually addressed dispensing marks.
- **Plain pantry**: Short shell with a low silver cap.
- **Tall cruet**: Slender ribs and a narrow shoulder.

## Controls

Each row is editable after applying any example. Distances are millimetres before scaling. Positive Y points up. The close, medium and far representations use the same local part keys for retained geometry.

| Key        | Range     | Default | Purpose                                                                        |
| :--------- | :-------- | ------: | :----------------------------------------------------------------------------- |
| `radius`   | 22–49 mm  |      31 | Body radius.                                                                   |
| `height`   | 57–141 mm |      83 | Height up to the cap.                                                          |
| `neck`     | 49–91 %   |      72 | Cap width relative to vessel.                                                  |
| `cap`      | 11–29 mm  |      18 | Cap height.                                                                    |
| `shoulder` | 52–78 %   |      69 | Shoulder height as a percentage.                                               |
| `flutes`   | 0–21      |      12 | Relief rib count.                                                              |
| `rib`      | 1–4 mm    |       2 | Relief section.                                                                |
| `holes`    | 3–12      |       6 | Number of outer marks.                                                         |
| `size`     | 1–3 mm    |       2 | Dispensing mark radius.                                                        |
| `scale`    | 50–180 %  |     100 | Uniform size relative to the dimensions below.                                 |
| `depth`    | 65–140 %  |     100 | Additional stretch along local Z; also affects fittings and inlays.            |
| `body`     | sRGB8     | #E5DED1 | Packed sRGB8 for the main material; independent of the physical substrate.     |
| `accent`   | sRGB8     | #446D6B | Packed sRGB8 for secondary parts; independent of the physical substrate.       |
| `trim`     | sRGB8     | #C4A162 | Packed sRGB8 for edge and detail parts; independent of the physical substrate. |
| `polish`   | 0–100 %   |      50 | Reduce microsurface roughness without changing the substrate.                  |
| `wear`     | 0–100 %   |       4 | Add weathering and increase microsurface roughness.                            |
| `detail`   | 0–2       |       0 | 0 close, 1 medium, 2 far. Changes actual tessellation.                         |

Screenshot: the actual close-level geometry and material factors rendered offline with Babylon.js in headless Chromium. Studio lighting is not baked into the object.

## Geometry and measurement

The first preset resolves 22 surface parts under `object`, including `body`, `flute.0`, `flute.1`, `flute.2`, `flute.3`, `flute.4`, `flute.5`. The same address is used for the construction slot and the geometry range. See [construction, algorithms and local reproduction](../../home/README.md).

| LOD | Indexed triangles | Buffer bytes | Retained IDs |
| --: | ----------------: | -----------: | -----------: |
|   0 |              1936 |        61536 |           22 |
|   1 |              1056 |        36048 |           22 |
|   2 |               304 |         9408 |           10 |

## Native Models review

![Salt shaker · Brass and porcelain · native Babylon HD](context.jpg)

**Salt shaker · Brass and porcelain** · 1,936 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
