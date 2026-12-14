# Pitcher

An earthen jug with a locally pulled ceramic lip and mounted handle.

Gallery ID: `indoor-props/pitcher`. [Builder](index.ts).

![Generated Pitcher in the first preset](preview.jpg)

## Editable examples

- **Terracotta jug**: An earthen jug with a locally pulled ceramic lip and mounted handle.
- **Oil jug**: Tall neck with a tightly pinched pourer.
- **Water server**: Broad mouth and pulled lip.

## Controls

Each row is editable after applying any example. Distances are millimetres before scaling. Positive Y points up. The close, medium and far representations use the same local part keys for retained geometry.

| Key       | Range      | Default | Purpose                                                                        |
| :-------- | :--------- | ------: | :----------------------------------------------------------------------------- |
| `radius`  | 59–123 mm  |      89 | Belly radius.                                                                  |
| `height`  | 144–299 mm |     214 | Height before forming the lip.                                                 |
| `waist`   | 44–82 %    |      64 | Neck radius relative to belly.                                                 |
| `lip`     | 13–61 mm   |      39 | Forward projection.                                                            |
| `lipLift` | 0–34 mm    |      17 | Peak lip lift.                                                                 |
| `pinch`   | 3–17       |       6 | Concentration of the pouring arc.                                              |
| `handle`  | 31–84 mm   |      55 | Loop extension.                                                                |
| `grip`    | 5–13 mm    |       8 | Ear cross section.                                                             |
| `bands`   | 0–5        |       3 | Waist stripe count.                                                            |
| `scale`   | 50–180 %   |     100 | Uniform size relative to the dimensions below.                                 |
| `depth`   | 65–140 %   |     100 | Additional stretch along local Z; also affects fittings and inlays.            |
| `body`    | sRGB8      | #AD6841 | Packed sRGB8 for the main material; independent of the physical substrate.     |
| `accent`  | sRGB8      | #56412E | Packed sRGB8 for secondary parts; independent of the physical substrate.       |
| `trim`    | sRGB8      | #F6DFAF | Packed sRGB8 for edge and detail parts; independent of the physical substrate. |
| `polish`  | 0–100 %    |      50 | Reduce microsurface roughness without changing the substrate.                  |
| `wear`    | 0–100 %    |       4 | Add weathering and increase microsurface roughness.                            |
| `detail`  | 0–2        |       0 | 0 close, 1 medium, 2 far. Changes actual tessellation.                         |

Screenshot: the actual close-level geometry and material factors rendered offline with Babylon.js in headless Chromium. Studio lighting is not baked into the object.

## Geometry and measurement

The first preset resolves 7 surface parts under `object`, including `body`, `neck`, `lip`, `line.0`, `line.1`, `line.2`, `loop`. The same address is used for the construction slot and the geometry range. See [construction, algorithms and local reproduction](../../home/README.md).

| LOD | Indexed triangles | Buffer bytes | Retained IDs |
| --: | ----------------: | -----------: | -----------: |
|   0 |              4376 |        87360 |            7 |
|   1 |              1552 |        32640 |            7 |
|   2 |               328 |         8064 |            4 |

## Native Models review

![Pitcher · Terracotta jug · native Babylon HD](context.jpg)

**Pitcher · Terracotta jug** · 4,376 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
