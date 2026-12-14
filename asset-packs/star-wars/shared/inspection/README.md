# Star Wars material comparisons

[Pack-local inspection](../README.md) · [Reproduction plan](plan.json)

These four Babylon views were captured at 1024 × 576 in HD. To compare
surface tiers, copy the plan, replace `"quality": "hd"` with `"standard"` or
`"ultra"` for the same frames and use a fresh output directory each time.
Keep camera, context, preset and LOD unchanged.

- [Rotunda](rotunda-hd.jpg): look for mineral variation across the floor and
  soffit. Window imagery and the projected light field have separate sources.
- [Hatch](hatch-hd.jpg): compare the directional brushing on the ring with
  the rubber cassette. The moving leaves must keep the same poses.
- [Turbolift lobby](lobby-hd.jpg): look for continuous metal sheet, smooth
  trim and separate joints. The light strips supply their own emission.
- [Carrier](venator-hd.jpg): panel wear stays legible at this distance;
  millimetre-scale marks should not read as large dark scratches.

The matched HD captures before and after the stock pass used 26, 8 and 57
actual draw calls for the rotunda, hatch and carrier respectively, unchanged
for those views. The hatch also kept eight draws across Standard, HD and
Ultra HD. These counts do not measure frame time or establish a mobile GPU
budget. The wider catalogue check covered default projections, not every
possible setting or a rendered view of every card.
