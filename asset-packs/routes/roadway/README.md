# Roadway and sidewalks

[Routes](../README.md) · [Public builder](index.ts) · [Junctions and interchanges](interchange/README.md) · [Parameter reference](section.ts) · [Workshop](gallery.ts) · [Tests](../../../tests/unit/routes/roadway.test.ts)

![Nine actual gallery examples: civic avenue, damaged road, motorway, clay track, stone, timber, luminous, freight and gravel courses](examples.jpg)

Open **Models → Routes → Roadway & sidewalks** (`/models.html?model=routes%2Froadway`). Pick a starting point, change its independent fields and press **Regenerate**. The nine local Chromium/SwiftShader captures use **Day**, grid off, default perspective, **Save PNG**. Left to right: Civic boulevard, Winter damage, Tollway curve; Clay farm track, Cut stone passage, Timber cartway; Arcology guideway, Freight apron, Rough gravel pass. Only parameter data changes.

## Input

`buildRoadway(path, edits?, lod?, signal?)` returns checked gallery meshes, static contact triangles, sealed construction, the contact digest, measured draw stats, endpoint sections and the number of damaged station bays. `roadPorts` computes the sections alone. [Shared path coordinates](../core/README.md) are local metres. The first running surface is centred on the origin, with +Z the heading-zero direction and +Y up. A directed arc is measured in horizontal length, not chord length. Positive bend turns toward +X, positive bank raises the right edge, rise is signed and easing blends constant grade into level landings. The centre-line does not move when changing one sidewalk. [Gallery shape](gallery.ts) gives the exact inspector ranges, steps and defaults; callers can also locate and rotate a path.

- Each [roadFields row](section.ts) lists minimum, maximum, UI step, default, human label and group. Lane count 1–24 per strip, width, shoulder, kerb rise and the two sidewalk widths are independent. Set a sidewalk to zero to omit it; a present strip must be at least 0.25 m. Structural thickness caps the admitted pothole depth. The grade limit checks inside arc length and peak eased rise, not average chord slope. Folded radii, overlapping zebra reservations, sub-budget feature spacing and invalid input are refused.
- Stripes have a width, dash length, gap, offset, optional edges and an optional paired divider. The opposing fraction rounds to a lane boundary: 0 or 1 leaves no opposing divider. Stripe zero disables paint. The crossing value is a mask: 1 marks the start, 2 the end, 3 both. Its depth is along the route; the paint is **not** a claim of a wheelchair kerb ramp or pedestrian priority rule. Stud pitch zero disables studs. [Paint and paving](markings.ts) clip every marking to the supported station intervals.
- Course names indicate the actual surface substance only. Joint pitch zero disables paving seams; column count controls lateral subdivision. Footway panels have a separate pitch. Roughness, metallic response, paint emission, seven independent sRGB palette regions plus exposed aggregate, wear, crack density and seed are independent. Hole probability is per lane bay outside crossing reservations. Hole depth and footprint act on real geometry. [Paving](paving.ts) replaces the intact top, bridging its perimeter to a smaller irregular rim and lowered floor. A point inside reaches the same basin optically and physically; the independent ray test checks both.
- Vehicle ports are `start` and `end` with lane count, lane width and shoulder; sidewalks append `.left` or `.right`. Each sidewalk socket sits on the raised walkable surface. The outward directions flip at the start. Use [checkRoadJoin](section.ts) on both complete sets of boundary strips, or [checkJoin](../core/index.ts) on one matching walking surface. A width or elevation mismatch requires a real transition. The builder does not move terrain or simulate traffic.

![Civic boulevard: near, intermediate and far representations at the same angle](detail.jpg)

**LOD0/1/2** on Civic boulevard measured **1,652 / 1,180 / 1,084 triangles**. Remove small studs, optical cracks, longitudinal paving and footway seams first, then transverse joints and edging. The collision mesh retains kerbs, road thickness and every real depression at all three levels. A bare unstriped surface with no finer features can legitimately retain identical structural geometry. Material-batched draws retain stable slots for individual lanes, pavement sides, cracks, seams, paint bars, studs and pothole components. [RouteSkin](../core/skin.ts) bounds transfer sizes and validates actual triangle coverage. These captures are not physical mobile-device measurements.

Run `npm exec vitest run tests/unit/routes/roadway.test.ts`. The gallery matrix builds all 27 preset/LOD combinations. Held-out cases exercise physical versus optical erosion, a one-sided raised section, an inclined five-lane bend into a pitched socket, negative joins, grade, inside radius and depth limits.

### Vertical-depth planar slab

The normal roadway sweeps depth perpendicular to the graded lane. An
opt-in signed composition can instead call `buildRoadway(path, edits, lod,
signal, "vertical-planar")` for a straight unbanked, intact strip without
sidelines/sidewalks. Its structural depth follows world Y, so a sloping
soffit does not project past a vertical cut shared with a different
grade. The single planar bay retains the native pavement and base slots
and independent contact triangles at one exact cap per end; further
structural tessellation does not improve a plane. Existing gallery
presets, non-planar profiles and their recipe bytes do not change.
Logical tangent sockets retain their real grade. There is no automatic
connection merely because a new structural cut exists; the
[World approach](../../../apps/client/composition/transport/README.md#add-one-measured-grade-to-a-new-upper-crossing)
measures both full meshes, clearance and foundations before publishing.

### Survey an inclined curve before placement

[`surveyRouteCurve`](curve-survey.ts) exports the native path's paired bare
road strip cuts and centre of turn in the provider's existing metre frame.
It accepts an unbanked 5–135° circular turn, 2–80 m arc length and a 1.8–6 m
cross-section. Grade and easing are the normal independent path properties.
Its packed values say **what to verify**, not what has been built. Pass
actual independent mesh streams and the two effective mouths to the
[exact curved grade measurement](../../../packages/generation/spatial/routes/README.md#curved-grade-surface-and-mouths).
The measurement is detached; it cannot replace a ground, bearing or runtime
World connection contract.

## Measure before sealing

`projectRoadway` and `projectInterchange` synchronously produce the same
packed render batches, physical contact and typed endpoint frames as
`buildRoadway` and `buildInterchange`. The shared assemblers keep real
section, grade, socket and clearance checks; the level is still explicit.
Use these probes in bounded CPU feasibility work. Each call owns fresh
geometry. Do not publish, serialize a recipe, infer placement authority or
skip a verification because an unsealed projection fit. Only the asynchronous
build path runs SDK recipe sealing and validation.

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Roadway & sidewalks · Civic boulevard**

![Roadway & sidewalks, Civic boulevard, rendered in the asset inspector](../previews/hd/roadway.jpg)
