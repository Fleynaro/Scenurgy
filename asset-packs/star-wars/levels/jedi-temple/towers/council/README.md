# Jedi Temple · High Council Chamber

## HD inspection

![Ring of upholstered Council seats around the sunburst inlay](../../hd/jedi-temple-high-council-chamber.jpg)

**Jedi Temple · High Council Chamber** · LOD 0 · 23,208 triangles · 26 draw calls in this view.

[Capture settings](../../hd-review.json) · [HD rendering notes](../../README.md#hd-inspection)

<!-- End of HD inspection -->

[Tower kit and all 59 controls](../README.md#controls) · [Seat builder](../seat/README.md) · [Implementation](index.ts)

![Inside the chamber from the entrance](interior.jpg)

Use `buildHighCouncilChamber(lod, edits, socket?)` or search for `jedi-temple-high-council-chamber`. The supplied council views show a tall drum, a divided clerestory with tapering upper lights, an inlaid red and ivory blossom, varied red chairs and paired light boxes below a shield. The first recipe uses twelve inward-facing chairs. The shield and jambs frame a real Levels opening instead of blocking it with a decorative closed door.

![Looking back toward the Levels passage](entry.jpg)

![Room in inspection mode](survey.jpg)

The room is a regular polygon with a 6.15 m apothem and 7.7 m clear height. The aisle, chair circle and wall divisions are independently constrained. Set `lowEvery` and `wideEvery` to zero to use a single profile; `seats: 0` removes both the mounted geometry and the mount records. The roof diffuser, floor blossom and window tier can all have different symmetry. See the [port, optical and budget notes](../README.md#construction-and-lod-evidence).

![Council ring, Hearing and Empty chamber](presets.jpg)

Left to right: **Council ring**, **Hearing** (six wider chairs, seven wall bays and a cool field), **Empty chamber**. Camera eye → target / FOV for the first preset: interior (1.2, 1.56, −2.4) → (−0.6, 1.6, −8.8) / 1.23; reverse (−1.9, 1.42, −9.3) → (0, 4.17, −2.1) / 1.24; cutaway (−3, 10.65, 4.7) → (0, 2, −6.6) / 1.03.
