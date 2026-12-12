# Procedural site stock

[Settlement site](../../site/README.md) · [Worker projection](../../../../apps/client/compute/site/README.md) · [Rendering](../../../../apps/client/rendering/site/README.md) · [Independent probes](../../../../tests/integration/assets/site-geometry.test.ts)

[buildSiteGeometry](index.ts) constructs measured land cover and previously selected stock in metres, centred on the survey. The coordinate frame is right-handed with Y up. At zero rotation the entrance faces +Z. A prescribed quarter turn rotates +Z toward +X. [Stock preparation](stock.ts) runs the same recipe into a bounds-only sink at both detail levels, retains six extrema and allocates no display buffers. The trusted stock registry links an opaque wire key and exact provider/type pair to each constructor. An independently installed verifier receives an isolated triangle stream in the owner's local frame at each detail. It can inspect material and part coverage, openings or dimensions before placement and publication. The measured envelope covers every emitted surface, even when it projects beyond the nominal foundation. The [extension fixture](../../../../tests/integration/assets/site-stock-kit.test.ts) exercises this with a slanted instrument, a clipped parcel and an invalid proof. Planning transforms that envelope before accepting an orientation, including the subcell shift of a paired workstation.

| Construction                                                                                               | Implementation                                                      |
| ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Closed terrain section, shorelines, paths, supported deck cells and cover distribution                     | [Landscape](landscape.ts)                                           |
| Enclosing piers and lintels, inset glass, open front, threshold ramp, floor plates, roof courses, parapets | [Building shell](shell.ts)                                          |
| Turned/splayed frames, planked seats and worktops, bedding, shelving and lighting                          | [Joinery](joinery.ts)                                               |
| Stretched cloth shelters, annular masonry well, open boat hull and landing surface                         | [Outdoor stock](outdoor.ts)                                         |
| Branched crowns, evergreen whorls, fractured outcrops and a pierced cave mouth                             | [Vegetation and rock](vegetation.ts)                                |
| Indexed planar facets, connected sections, extents and physical finish batches                             | [Streams](stream.ts), [solids](solids.ts) and [palette](palette.ts) |

Period selects structural fabrication, richness selects finish treatments, and hue supplies a shared colour family. Traditional roofs have pitched courses, gable framing and chimney stock. Contemporary shells have an inset upper window band. Advanced shells use chamfered caps, metal members and broad glazing. Changing the owner ID changes keyed finish and dimension choices without consulting neighbouring objects. At far LOD the hull retains apertures, floors, roof form and support geometry while fine glazing bars, shutters, tile tessellation, produce and high-frequency foliage are simplified.

Dry and wet centre samples share a triangulation. A mixed cell refines a smooth sign field at its shoreline. Wet and dry triangles share the zero-level contour. Water remains level, and earthed cross-sections close the exposed boundary. Approach arms join the cardinal road graph, continuing up to linked frontages. Deck width accounts for the [pedestrian profile](../../site/model.ts), solid post width and rail inset even on a one-metre survey. [Hubs and ramps](../../site/road-profile.ts) share their exact cross-section with route grading. The [excavated bed](roadbed.ts) splits the terrain at station-cell boundaries and caps earth below the protected crossing. Intervening unpainted ground can change while each surveyed station retains its height. An adjacent four-metre ledge can therefore keep its peak with enough lateral room to walk on the road. The [native crossing tests](../../../../tests/integration/settlement/site-exploration.test.ts) check the constructed contact faces after World recovery. Density-driven cover stays inside its source station, including green spaces with a construction exclusion. Each final triangle belongs to a contiguous material-local owner/part run. A transparent glass pane is a physical partition. Foliage, water and painted marks have independent collision policies.

The [integration matrix](../../../../tests/integration/assets/site-geometry.test.ts) reads actual stream bounds and normals in 108 combinations of registered form, structural period and LOD plus 288 transfers at one and ten metres per cell across all quarter turns, with ray measurements through the entrance and adjacent wall. The planner, publication and native traversal apply their own verification.

![Three constructed architectural periods in perspective and four orthographic views](stock-styles.webp)

The visual matrix uses house stock at 3.5 m per cell, seed 19 and richness 0.75. The three rows select periods 0.14, 0.52 and 0.90 with corresponding hues 15°, 156° and 201°; all five views in a row share one geometry lease. The [worker transport probes](../../../../tests/integration/assets/site-worker.test.ts) exercise transferred-buffer ownership, stale or altered dependencies and broken attribution. Mesh pages resume on exact polygon boundaries when a single construction row exceeds the pool allowance.

![Recovered crossing and pitched hall in perspective, four orthographic elevations and plan](reservations.webp)

The upper row follows the 11 × 11 crossing in the [native traversal suite](../../../../tests/integration/settlement/site-exploration.test.ts) at one metre per cell. Both dry banks have an exact 0.15 m height, the water occupies columns 4–6, and the two lights at (1,5) and (9,5) require a connection across row 5. The lower row shows a two-storey hall centred at (4,4) in the inclusive parcel (3,2)–(5,6) on a 9 × 9 survey with 1.1 m cells. Its roof boards align with the finished roof edge. Both captures use seed 42, near detail and the [player’s canonical cameras](../../../../apps/client/rendering/site/index.ts) after restoring the committed survey. The hall camera frames its owner.

See the [parent module](../README.md) for the installation and responsibility boundaries.

A provider may declare `serviceCapacity` as an integer number of distinct simultaneous consumers. It cannot weaken any physical contact test. The registry also carries [whole-survey measurements](../../site/README.md#physical-requirements-from-another-package) so construction, independent verification and readback use the same installed edition. Geometry and material recipes are unchanged.

## Native stock projection

[Fabrication](fabrication.ts) connects independent metric providers to the established survey and mesh stream. It accepts right-handed native SDK triangles in metres. The only transform is a quarter turn and a translation into the owner's frame. Normals rotate without translation. Each range keeps the builder's complete local surface slot and World owner. Attribute and budget checks reject unknown substrates, missing swatches, malformed ranges, out-of-bounds indices and unsupported skin or vertex colours. The existing site PBR families share draws; the native palette supplies exact sRGB colour per role. This does not reproduce each standalone per-swatch roughness or coating. Glazing stays transmissive and physically solid. Surface collision is derived from the emitted site mesh, not a second invisible copy of the native collider inventory.

The whole-site detail levels use the native middle and distant schedules. Neither the camera nor distance determines the logical owner, construction assignment, seed or site reservation. The independent site readback measures both levels, verifies the graded envelope and calls the supplying package's contact probe. The native fine schedule is not co-resident in this projection. A large installation remains constrained by the shared solver's work budget, 65,536 faces per stock per tier and the compute pool's 5 MiB mesh pages.

[Signed blocks](frontier.ts) extend [checked boundary ports](../../site/frontier.ts).
An 8×8 block owns a station hub and the quad whose low-X, low-Z corner is that
station. It reads a two-station halo for slopes and normals. The frame is centred
in the block so that even a distant visit uploads small local coordinates. On each
survey side the retained profile ends half a station beyond the last hub. Split
the straddling quad on that exact plane, use the original normals and bank field on
the cut, skip every interior subquad and join the missing outward half-arm without
redrawing the old road. The same construction code owns the two arm profiles.
The original survey is not an input to a second placement run.

Ground, bank, shallows, channel, paths, tracks and canopy use the existing construction
parts and PBR material semantics. Foliage variation uses signed positions rather than
repeating local seeds. Both LODs retain the same contact-critical roads and banks.
The physical viewer requires near geometry; far is not a collision receipt. Reproduce
both transposed cuts and worker transfer checks with
`npm test -- tests/integration/settlement/site-frontier.test.ts`.

[Dry approach readback](frontier-support.ts) derives the two half-arm frames
from each measured road outlet and the signed block address. Each half has
two panels. Every panel needs complementary upward triangles of actual
solid, unowned path stock. Either diagonal is valid; matching only the total
area would let two overlapping faces conceal a missing wedge. Each new
8×8 block checks at most 16 crossings against at most 1,216 path triangles.
Blocks with no outlet need no triangle scan.

This is a proof for the V1 split panels in the projected storage frame, not
a general mesh or route verifier. Each nominal corner must match its own
cardinal Float32 projection exactly. A half-turn can put opposite rims one
Float32 step apart at a rounding midpoint. The reader preserves that existing
representation without rounding the road to millimetres, accepting a free
error band or changing any generated vertices. See the
[projection and triangulation controls](../../../../tests/integration/settlement/site-frontier-support.test.ts).

## Measured frontages

Native building and vehicle offers register a [door or landing](frontage.ts),
not a guessed setback. Both local measurements include the maximum connected
footprint. The readback checks the six indexed walking vertices against the
physical first-storey leaf or jamb, or the real edge and elevation of the
parking stand. One missing or pulled-back corner fails even with an unchanged
whole-object bounding box. The path tapers within the already graded parcel
and matches both dry road rims at their exact 45 mm lift. A vehicle panel
can be lower; its measured slope must remain walkable. Ground contact never
depends on an overhanging roof, side guard post or railway flange.

A placed owner emits its rigid, pickable `frontage.walk` only where the
actual same-grade front station carries a dry road. No street is inferred
from an unconnected address. The road arm owns the other side of the seam;
neither party may extend over an exclusion, another land claim or water.
A path to a closed door does not certify its interior or imply that it opens.

## Graded excavation

The [underground supplier](../../specialists/site/cavern.ts) requires a dry
parcel at least three by five stations and 8 by 15 metres. For a 3 m station
pitch this means a 9 by 15 m reservation. The [joint mask](landscape.ts)
retires only the 6 by 12 m interior between the extreme station centres.
The exterior half-cell is untouched. All stations must be graded to the
owner elevation, free of water, roads, bridges, exclusions and cover.
Recompute that small mask from the complete verified survey for **every**
slice. The actual owner is still emitted once, in the centre row.
No other strip can accidentally cap its opening.

[Construction](cavern.ts) scales the [nature gallery](../../../nature/landscape/caves/README.md)
in a right-handed +Y-up frame. +Z faces the approach. The shortest ramp
descends 1.65 m over 6 m and continues under the hill at up to 0.265
grade. On the shortest parcel its terminal support sits 3.1075 m below
the pad; the blind cap stays 0.5 m inside the opposite edge. An eroded
mantle, not the retired ground, carries the soil above the roof.
A bare pad has no raised landing. Only its adjoining road arm tapers to
grade before meeting the uncut collar. The earlier probe allowed a lifted
capsule to sweep over a 45 mm step, which blocked an actual half-stride.
It also missed the change of spherical support height at the bottom of
a steep ramp. Edition 1.1 limits the sum of slope and support lift and
exercises the actual grounded controller in both directions.
All six opaque, solid surface ranges retain the World owner. Earth covers
approach, floor and mantle; stone covers arch, vault and endwall.
[Readback](cavern-check.ts) pairs oriented edges except at the outer rim,
checks the perimeter and measures grade, headroom and cover at 54 positions.
This narrow preflight is not a general certificate of arbitrary tunnel networks.

For independent close inspection call `materializeSiteCavern(item, pitch, seed, detail)`.
The high/medium/low schedules (32/16/8) use 16/10/6 roof spans, 24/12/6 axial
intervals, 1,067/363/129 triangles and 134,442/45,738/16,254 bytes of actual
transferable vertex, normal, tint and index data. Two material batches,
six ranges and the owner metadata are additional. As for other site stock,
the whole-survey worker requests only medium (near) or low (far); the highest
inspection schedule is never an implicit resident cost. The pad rim and
profile floor stay fixed, not every shoulder vertex. Far is not a licence
to replace the retained support under an actor.

Reproduce [the cold and native probes](../../../../tests/integration/settlement/site-cavern.test.ts)
with `npm exec -- vitest run tests/integration/settlement/site-cavern.test.ts`.
For the isolated 640 × 360 Chromium inspection use owner `deep`, seed 50107,
3 × 5 stations at 3 m, white roughness 0.92 PBR, sky intensity 0.72 and
sun (0.75,−0.8,0.35), intensity 2.15. From (0,1.18,4.3) aim at (0,−0.42,0),
from (−7,6,6.6) at (0,0,0), from (0,−0.34,−0.5) at (0,−1.7,−5)
and from (0,−1.05,−3.35) at (0,−0.18,0.15). Across all twelve views the
interior closes ahead and remains open behind. The first pass showed floor
stripes; a welded depth gradient and inverse-transpose normals removed them.
The low mantle still has a coarse silhouette and the rock lacks fine surface
texture. This is one blind gallery, not multi-room navigation or a phone result.
