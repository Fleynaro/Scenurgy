# Paired stairs and upper landing

![Standalone stair flights and open underpass](stairs.jpg)

[Room parameters](../controls.ts) · [Generator](index.ts) · [Foyer views](../README.md)

Models: `theed-palace-stairs`. Call `buildPalaceComponent("stairs", lod, palaceDefaults.foyer)` for the independent assembly. `width` and `portalWidth` reserve the centre route; `depth` and `landingDepth` position the top. Each of `steps` treads rises by `stairRise / steps` and advances by `stairRun / steps`; `railHeight` is measured above the flight. `finials` adds independently mounted urns. `upperExit` governs the room opening, not the stair shape.

The landing, risers and treads are contact geometry, not a single diagonal ramp. Matching stair ends meet at the landing edge. Tread supports declare 2,500 N and the landing 6,000 N as simulation assumptions, not real engineering ratings. Lower LODs reduce rail detail without changing tread supports.

## Babylon HD inspection

![Paired flights and landing](../../../../review/theed-palace-stairs.jpg)

1536 × 864 · [Camera and preset](../../../../review.json) · [Lighting, materials and measured costs](../../../../review/README.md)
