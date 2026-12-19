# Roadway and sidewalks

[Routes](../README.md) · [Public builder](index.ts) · [Junctions and interchanges](interchange/README.md) · [Parameter reference](section.ts) · [Workshop](gallery.ts) · [Tests](../../../tests/unit/routes/roadway.test.ts)

![Nine actual gallery examples: civic avenue, damaged road, motorway, clay track, stone, timber, luminous, freight and gravel courses](examples.jpg)

Open **Models → Routes → Roadway & sidewalks** (`/models.html?model=routes%2Froadway`). Pick a starting point, change its independent fields and press **Regenerate**. The nine local Chromium/SwiftShader captures use **Day**, grid off, default perspective, **Save PNG**. Left to right: Civic boulevard, Winter damage, Tollway curve; Clay farm track, Cut stone passage, Timber cartway; Arcology guideway, Freight apron, Rough gravel pass. Only parameter data changes.

## Input

`buildRoadway(path, edits?, lod?, signal?)` returns checked gallery meshes, static contact triangles, sealed construction, the contact digest, measured draw stats, endpoint sections and the number of damaged station bays. `roadPorts` computes the sections alone. [Shared path coordinates](../core/README.md) are local metres. The first running surface is centred on the origin, with +Z the heading-zero direction and +Y up. A directed arc is measured in horizontal length, not chord length. Positive bend turns toward +X, positive bank raises the right edge, rise is signed and easing blends constant grade into level landings. The centre-line does not move when changing one sidewalk. [Gallery shape](gallery.ts) gives the exact inspector ranges, steps and defaults; callers can also locate and rotate a path.

- Each [roadFields row](section.ts) lists minimum, maximum, UI step, default, human label and group. Lane count 1–24 per strip, width, shoulder, kerb rise and the two sidewalk widths are independent. Set a sidewalk to zero to omit it; a present strip must be at least 0.25 m. Structural thickness caps the admitted pothole depth. The grade limit checks inside arc length and peak eased rise, not average chord slope. Folded radii, overlapping zebra reservations, sub-budget feature spacing and invalid input are refused.
- Stripes have a width, dash length, gap, offset, optional edges and an optional paired divider. The opposing fraction rounds to a lane boundary: 0 or 1 leaves no opposing divider. Stripe zero disables paint. The crossing value is a mask: 1 marks the start, 2 the end, 3 both. Its depth is along the route; the paint is **not** a claim of a wheelchair kerb ramp or pedestrian priority rule. Stud pitch zero disables studs. [Paint and paving](markings.ts) clip every marking to the supported station intervals.
- Two straight roads that meet head-on or turn up to 60° continue a matching centred divider through their clear two-arm joint. The centre mitre and outside edges share the clipped paint vertices. Lane transitions, crossings, one-way ramps and junctions do not inherit a through divider. All paint is visual; see the [signed bend probes](../../../tests/unit/routes/bend.test.ts).
- Course names indicate the actual surface substance only. Joint pitch zero disables paving seams; column count controls lateral subdivision. Footway panels have a separate pitch. Roughness, metallic response, paint emission, seven independent sRGB palette regions plus exposed aggregate, wear, crack density and seed are independent. Hole probability is per lane bay outside crossing reservations. Hole depth and footprint act on real geometry. [Paving](paving.ts) replaces the intact top, bridging its perimeter to a smaller irregular rim and lowered floor. A point inside reaches the same basin optically and physically; the independent ray test checks both.
- Vehicle ports are `start` and `end` with lane count, lane width and shoulder; sidewalks append `.left` or `.right`. Each sidewalk socket sits on the raised walkable surface. The outward directions flip at the start. Use [checkRoadJoin](section.ts) on both complete sets of boundary strips, or [checkJoin](../core/index.ts) on one matching walking surface. A width or elevation mismatch requires a real transition. The builder does not move terrain or simulate traffic.

![Civic boulevard: near, intermediate and far representations at the same angle](detail.jpg)

**LOD0/1/2** on Civic boulevard measured **1,652 / 1,180 / 1,084 triangles**. Remove small studs, optical cracks, longitudinal paving and footway seams first, then transverse joints and edging. The collision mesh retains kerbs, road thickness and every real depression at all three levels. A bare unstriped surface with no finer features can legitimately retain identical structural geometry. Material-batched draws retain stable slots for individual lanes, pavement sides, cracks, seams, paint bars, studs and pothole components. [RouteSkin](../core/skin.ts) bounds transfer sizes and validates actual triangle coverage. These captures are not physical mobile-device measurements.

Run `npm exec vitest run tests/unit/routes/roadway.test.ts`. The gallery matrix builds all 27 preset/LOD combinations. Held-out cases exercise physical versus optical erosion, a one-sided raised section, an inclined five-lane bend into a pitched socket, negative joins, grade, inside radius and depth limits.

### Vertical-depth planar slab

### Survey an inclined curve before placement

[`surveyRouteCurve`](curve-survey.ts) exports the native path's paired bare
road strip cuts and centre of turn in the provider's existing metre frame.
It accepts an unbanked 5–135° circular turn, 2–80 m arc length and a 1.8–6 m
cross-section. Grade and easing are the normal independent path properties.
Its packed values say **what to verify**, not what has been built. Pass
actual independent mesh streams and the two effective mouths to the
[curved grade measurement](curve-survey.ts).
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

### Local asphalt condition (projected worlds)

`projectRoadway` and `projectInterchange` accept an optional final
`RoadSurfaceLook`: independent `roadWear` and `wetness` in [0, 1], an integer
world seed, and the route's metre-space `world: {x,z,yaw}` pose (+Z rotated
toward +X, in radians). Both zero or absent retain the original output;
this does not change pinned gallery recipes. Share the seed and actual pose
between owners of the same admitted route. Optional `paintReserve` (0–0.49 m)
retains a lane-boundary exclusion when surface paint is narrowed or omitted;
it cannot cancel the active geometry's wider exclusion. Optional `repairTone`
(0–1) adjusts new patch value relative to damp asphalt, never placement,
support, density or LOD. Both are independent of geography. See the
[regional street regression](../../../tests/integration/vector/street-finishes.test.ts).
Weather and road wear are not
country presets. Concrete, graded planar transfer slabs, jointed courses,
bridge bays and dedicated one-way arms receive no cuts. Where a graph has
ordinary asphalt, their asphalt can share the same damp finish. The caller
excludes tram-bearing corridors before requesting road conditions.

For straight, unbanked asphalt, a hash of the signed world bay midpoint chooses
occasional small, skewed repair islands and an independent subset of structural
ruts. Rut centres stay off lane paint and clear of the full end/junction and
zebra reserves. The normal-depth floor is at most 5.8 cm below its intact
surface. It replaces the wearing triangles, retains the route's
`routes:road` contact, and does not excavate terrain. For wet existing ruts
the water plane is strictly below the lowest measured rim and clipped to the
actual taper; no standing water on grades above 1.6%. Optical water/aggregate
are not a second road support. Damp unworn asphalt only changes PBR colour
and roughness; this is local preset exposure, not live rainfall or friction.

Near shows the small repair and aggregate faces, Mid simplifies the repair
perimeter, and Far removes these small optical overlays without removing
rut contact or moving a puddle. Contents batch into at most three additional
finish draws; the worst additional Near output per projected assembly is
4,062 triangles (48 × 70 structural/optical rut delta + 78 × 9 repair), not
draws per crack or puddle. Placement and all structural boundaries are
unchanged with detail. Check the actual driven surface, cross-owner positions,
protected bays, dry/wet and bounded output with:

```sh
npx vitest run tests/integration/vector/road-exposure.test.ts
```

### Stone-edged footways on a projected network

`projectInterchange` accepts a final optional footway specification for the
urban planner. The two nominal widths in metres (`road` > 0 and ≤ 0.25,
`garden` > 0 and ≤ 0.15) fit **inside** each existing sidewalk. Narrow
walks scale both rims down. The stone surfaces and asphalt divide the top
into three disjoint strips. They meet at identical positions, with no
second slab or painted line over the supporting surface. The 3D rise,
full-width socket measurements and outer landing remain unchanged.
Use `postfit: true` if the terrain provider will displace the road:
that preserves every sampled section rather than combining straight
level tops across up to four adjacent bays.

Signed accesses keep a level landing at the plot line. Each regular
1.5 m zebra on a surveyed level arm with a 15 cm rise and at least 1.25 m
walk width lowers both roadward rims over the painted span. A rising
or curved approach still follows its 3D frames but does not infer
an unsurveyed ramp. Old roads and standalone Models recipes need no
new setting. Check the [indexed geometry and drive sampler](../../../tests/integration/vector/regional-footways.test.ts).

### Internal raised feeder table

Regional generation can pass a single admitted feeder-end table through
the optional native projection argument (not an authored/interchange builder
setting). It requires an isolated level road, two normal 0.15 m kerbs,
no drive cuts, curves, blocked guideways or independently fitted grades.
Its adaptive stations refine only the two short ramps and the raised top.
The main roadway, shoulder, real contact and transferred zebra use the
same indexed support; the fixed sidewalk datum instead tapers its inside
kerb smoothly to the wearing surface. Original end ports are unchanged.
An introduced table reuses both wearing/paint batches. No design approval
or claim of support for edited/industrial/graded roads follows from this
narrow product option. See the [regional generator](../../generation/urban/README.md)
and [native regression tests](../../../tests/integration/vector/russian-raised-feeder-crossing.test.ts).


### Measured public-street curb returns

Ordinary at-grade modern collector intersections can reuse the Routes
hub with rounded curb returns. The existing grid centre, approach
widths, signed ends, medians, crossing paint and indication positions
stay in their original coordinate frames. A T does not grow a new
branch: its paired through road keeps the opposite bank. The 70–124°
eligible opening interval also leaves acute chamfers available for
broader turning paths. No rounding is inferred for viaducts, tram
intersections, motorway transfers, graded or worn hubs, and a missing
walk never gains an invented raised band.

The stock takes the intersection of the surveyed adjacent curb tangents,
not the average of two road bearings. Current usable lane count chooses
a 3.9–6.6 m design target; this is game stock, not a regulatory radius.
Native tangent room, full walking width and the old fan footprint can
reduce the radius or keep the earlier chord. The curved kerb and
concentric pedestrian top share the same physical vertices. Its arc has
at most 13° per segment and the same segmentation at all physical LODs.
The hard socket extents and reserved lot boundaries are unchanged.
For the difference between lane tracking and curb radius, see
[NACTO, Corner Radii](https://nacto.org/publication/urban-street-design-guide/intersection-design-elements/corner-radii/).

The [collector regression](../../../tests/integration/vector/russian-collector-curb-returns.test.ts)
loads the actual Market and River Town stock through the World generator,
then checks both tyre strips, the walking top, signed joins and unchanged
wide through bank. Separate A/B vehicle sweeps exercise both directions
of the two 18 m Market Ts, with steering clearance measured in the game's
ResidentGround. This is not a truck-simulator or roadway design claim.
