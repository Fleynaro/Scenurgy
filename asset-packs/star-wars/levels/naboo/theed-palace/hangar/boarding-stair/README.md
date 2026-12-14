# Theed · Boarding stair

[Hangar](../README.md) · [Geometry](index.ts) · [Ranges and defaults](../controls.ts)

| Royal landing                                | Tall access                                   |
| -------------------------------------------- | --------------------------------------------- |
| ![Open bronze boarding steps](reference.jpg) | ![Longer stair with handrails](variation.jpg) |

Use `buildTheedModule("stair", lod, controls)` or `/models.html?model=star-wars%2Ftheed-boarding-stair`. The datum is the floor projection of the `head` socket, +Y up, +X downhill. The unsupported side of the upper landing mates to a ship or other structure; the `foot` socket is at floor level under the last riser. The isolated module is not represented as freestanding physics equipment.

`stairHeight` 1.2–4.5 m, `stairWidth` 0.8–2.8 m and `stairRun` 1.8–6 m set the flight. `steps` 6–24 divides both run and height. `landing` 0.35–2 m sets the top platform, `handrails` adds uprights on both sides. `brass`, `alloy` and `wear` control finish. In the assembled royal preset the head must match the ship's 1.65 m wide, 3 m high sill; the standalone builder admits other doorways.

Default **1,068 / 628 / 216 triangles** at `lod` 0/1/2. Fine grip lines, pads, wheels and diagonal trim simplify; the tread, landing, base and stringer contact surfaces are invariant. Treads and grips have separate optical owners. See [checks](../README.md#evidence-and-limits).

## Babylon HD inspection

![Boarding stair and upper landing](../../../../review/theed-boarding-stair.jpg)

1536 × 864 · [Camera and preset](../../../../review.json) · [Lighting, materials and measured costs](../../../../review/README.md)
