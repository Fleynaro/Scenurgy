# Theed · Docking alcove

[Hangar](../README.md) · [Geometry](index.ts) · [Ranges and defaults](../controls.ts)

| Reference pocket                       | Shallow service nook                   |
| -------------------------------------- | -------------------------------------- |
| ![Three receiver banks](reference.jpg) | ![Wide single receiver](variation.jpg) |

Use `buildTheedModule("alcove", lod, controls)` or `/models.html?model=star-wars%2Ftheed-docking-alcove`. Origin is the clear mouth centre at floor level. +X goes into the pocket, +Y up, +Z along the wall. The rear stone follows `x = recess − curvature × (z / halfWidth)²`. Tangent-mounted twin indicators, switches, grilles and conduits have distinct optical ranges.

`pitch − pier` sets the opening. `spring` sets the wall height, `recess` 6.5–10 m its depth and `curvature` 0.8–3.2 m the bow. `tiers` 1–4 gives independent `cup.N` receivers, `panels` 0–4 pairs per row, `receiver` 0.12–0.33 m free radius. The actual bore extends 0.35 m from its terminal, aligned with the child N-1's tail datum. `opening` mates to the vault's east or west interface. `stone`, `brass`, `alloy`, `floor`, `light`, `glow` and `wear` modify the finish.

Default **3,744 / 1,892 / 884 triangles** at `lod` 0/1/2. Circles simplify and tiny indicators and leads drop out, not the floor, receiver centres or structural wall. See [checks](../README.md#evidence-and-limits).

## Babylon HD inspection

![Docking alcove from the flight deck](../../../../review/theed-docking-alcove.jpg)

1536 × 864 · [Camera and preset](../../../../review.json) · [Lighting, materials and measured costs](../../../../review/README.md)
