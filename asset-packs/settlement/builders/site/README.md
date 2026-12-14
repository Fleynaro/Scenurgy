# Procedural site stock

## Operating the stock in Models

Select a standalone stock card and open **Interact**. These controls act on the
current instance without issuing another worker build. They do not alter signed
survey stock, saved scenes or the site planner. The HD frames below are
native Models canvases captured with the same [browser test](../../../../tests/browser/gallery-settlement-interactions.spec.ts).

| Tent · both leaves drawn | Well · bucket raised | Lamp · power on |
| --- | --- | --- |
| ![Two canvas leaves gathered to the sloping entrance seams](../../previews/interaction-tent-both.jpg) | ![The raised pail clears the stone coping](../../previews/interaction-well-open.jpg) | ![Powered lantern lens in its fixed housing](../../previews/interaction-lamp-start.jpg) |

- **Left canvas flap** and **Right canvas flap** draw independently to the two
  sloping seams. Each leaf stays anchored along its own edge. The fabric folds
  are authored, not simulated.
- **Draw bucket** turns the fitted spindle, drum, arm and grip together. One
  complete turn shortens the line by its winding circumference. The bail and
  pail rise by that distance; reversing or stopping keeps the line taut.
  The well does not simulate water transfer.
- **Lantern power** switches the installed lens and a point light at its
  measured centre. The posts, cage, cap and scene lights keep their original
  state. No lighting is baked into the housing.

- **Rudder angle** on both boat presets turns the blade and tiller together
  on fixed stern fittings. The control starts amidships and stops at ±35°.
  The **Sailing skiff** additionally exposes **Mainsail**: draw the cloth
  towards its fixed mast-side edge in two stages, or set it again while
  keeping the current rudder angle. The **Open launch** has no sail control.
  [Rig geometry](gallery-rig.ts) is local to the Models preview. These are
  installed mechanical parts, not steering physics, boarding or propulsion.

The common dry inspection deck keeps the rudder visible. Both captures show
the same boat with the blade held to starboard and a fixed camera.

| Mainsail set | Mainsail furled |
| --- | --- |
| ![Skiff with deployed sail](../../previews/interaction-boat-starboard.jpg) | ![The same skiff with folded sail and unchanged tiller](../../previews/interaction-boat-furled.jpg) |

[Installation](gallery-fittings.ts) reads the actual construction datums.
[Focused tests](../../../../tests/integration/assets/settlement-operations.test.ts)
check passage, gearing, light intensity and fixed surfaces across builds.

## Site geometry

[Signed wet section verification](tributary-support.ts) is a postcondition
on both sides of an opt-in tributary, not a new mesh generator. A received
block must contain actual upward water faces with exact projected
interval coverage and the independently reopened grade. The
[chain and contact controls](../../../../tests/integration/settlement/site-tributary-native.test.ts)
distinguish a continuous non-solid channel from a missing or damaged lip.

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

The [row-transfer entry point](index.ts) and direct construction share
one emitter and face ledger. Each written polygon reserves 40 bytes per
corner, worst-case 32-bit indices and a conservative part header. A
nonempty prefix that fills a multi-row band already proves that band
needs splitting. It is not packed into typed arrays: no consumer will
read those discarded vertices or part metadata. An empty/out-of-range
cursor is still invalid; an accepted band or a partial single row keeps
the same arrays, ordinals, bounds and decoder.

The upper row follows the 11 × 11 crossing in the [native traversal suite](../../../../tests/integration/settlement/site-exploration.test.ts) at one metre per cell. Both dry banks have an exact 0.15 m height, the water occupies columns 4–6, and the two lights at (1,5) and (9,5) require a connection across row 5. The lower row shows a two-storey hall centred at (4,4) in the inclusive parcel (3,2)–(5,6) on a 9 × 9 survey with 1.1 m cells. Its roof boards align with the finished roof edge. Both captures use seed 42, near detail and the [player’s canonical cameras](../../../../apps/client/rendering/site/index.ts) after restoring the committed survey. The hall camera frames its owner.

See the [parent module](../README.md) for the installation and responsibility boundaries.

A provider may declare `serviceCapacity` as an integer number of distinct simultaneous consumers. It cannot weaken any physical contact test. The registry also carries [whole-survey measurements](../../site/README.md#physical-requirements-from-another-package) so construction, independent verification and readback use the same installed edition. Geometry and material recipes are unchanged.

## Native stock projection

[Fabrication](fabrication.ts) connects independent metric providers to the established survey and mesh stream. It accepts right-handed native SDK triangles in metres. The only transform is a quarter turn and a translation into the owner's frame. Normals rotate without translation. Each range keeps the builder's complete local surface slot and World owner. Attribute and budget checks reject unknown substrates, missing swatches, malformed ranges, out-of-bounds indices and unsupported skin or vertex colours. The existing site PBR families share draws; the native palette supplies exact sRGB colour per role. This does not reproduce each standalone per-swatch roughness or coating. Glazing stays transmissive and physically solid. Surface collision is derived from the emitted site mesh, not a second invisible copy of the native collider inventory.

An optional provider may version its fabrication with a complete
`substrateFamilies` projection over the exact qualified SDK substances it
actually emits. The common projector validates each face run against the
same native appearance, substance, optical and contact inventory before
selecting a shared draw family. A map is bounded to 64 native symbols; it
cannot supply a missing slot, promote opaque stock to glass, or declare
water or lighting effects. This removes the need to amend the historical
core alias list for each newly installed material. Omitting the map keeps
the historical material path and native recipe identities unchanged.

The whole-site detail levels use the native middle and distant schedules. Neither the camera nor distance determines the logical owner, construction assignment, seed or site reservation. The independent site readback measures both levels, verifies the graded envelope and calls the supplying package's contact probe. The native fine schedule is not co-resident in this projection. A large installation remains constrained by the shared solver's work budget, 65,536 faces per stock per tier and the compute pool's 5 MiB mesh pages.

### Native flat-grade fixtures

The [flat-grade adapter](native-ground.ts) binds real asset-SDK constructions from independent packs without importing a single builder into the settlement package. A linked Site offer declares the typed uses it supplies, a metric parcel and a deterministic projection of the local style into the builder's normal controls. All other choices use the same checked defaults that the SDK operation uses. For example, a lamp provider varies the number and shape of actual heads, while a fence independently switches pier, rail and picket stock. Lock changes are confined to the Site editions; old standalone manifests and their sealed operations do not change.

Only required, root-local support datums for a static object on a dry planar pad qualify. An indexed rigid surface must actually cover each individual foot at its allowed height. The barycentric measurement handles a curved rail touching grade along a triangle edge without treating every surface above or beside that contact as support. Live connections, emitted streets, arbitrary foundations, and load transfer through a dock or another structure need different contracts. Explicitly needed access reserves a clear station and cannot turn a fixture into a doorway.

Each native draw uses the exact common appearance and substance from its SDK slot records. Authenticated player readback preserves the native part's optical and solid classifications; for instance a glass screen can be solid while a fountain's visible water cannot. The existing Site runtime uses the real emitted indexed surface when a native part is eligible for solid contact; it does not reinstantiate the original arbitrary compound, trigger or damage recipe. Renderer-wide Site PBR families remain a reduction of the original parameterized material providers.

[Outdoor stock matrix](../../../../tests/integration/assets/site-native-fixtures.test.ts) exercises independent installed offers at both residential detail levels and across three held-out styles. It refuses a raised bearing or missing exact LOD coverage and checks durable role bindings and native optical/contact readback through the ordinary World gateway. Run `npm exec vitest run tests/integration/assets/site-native-fixtures.test.ts` from the repository root.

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

[Dry cut readback](dry-pad-cut.ts) is a detached geometric question,
**not** a signed placement capability. For a trusted complete bare page,
`measureDryPadCut` verifies all 81 stations, the 128 directed triangles,
the provider's exact local verification and the four single-coverage rim
intervals. It only accepts one interior, level, unoccupied cut with an
entire one-panel collar and the extra outward approach support. It rejects
wet, covered, road, excluded or graded-district pages and retained roles.
Whole-face candidate ordinals are scoped to the exact input draw. Neither
the source nor any native lease is changed. The two streams and the local
registry must already come from the same trusted source; these observations
do not authenticate a seed, a remote caller or a transfer.

The [isolated contact rehearsal](../../../../tests/integration/settlement/dry-pad-cut.test.ts)
keeps the 112 outside triangles and filters only the 16 retired ones for
a 3 × 5 candidate, without another terrain emitter. Picking the original
indexed visual buffers and cooking the selected physical faces give matching
ramp depth. Leaving the lid in place gives ground instead. An inward shift
of less than one micrometre passes the local envelope check but fails the
exact common boundary. Any actual issuance still requires a host-owned
reservation, protected substrate, versioned receiver, paired draw/contact
generation and cold readback. No signed writer consumes this report.

[Dry pad candidates](dry-pad-candidate.ts) use the installed subtype and
style contracts, preserving an exact requested design or facing. At most
four offers are tried at the centre of one approved bare page. Each body
is verified in the provider frame, rebased to page-local Float32, then
measured again after inverse projection. The two details must replace
exactly the same face ordinals. Only those indices are removed from the
detached exterior. The original buffers and the live terrain are untouched.
The [review host](../../../../apps/client/composition/site/excavation-review.ts)
checks the two complete body and exterior projections with a shared
1,500,000-byte per-detail bound on draw and native input. These arrays are
not a protocol for a signed cache entry or permission to modify the World.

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

## Native verification slots

A stock recipe may opt into `verifySlots: "native/v1"` with a required
`verify` function. Each emitted face must then carry an explicit native
optical policy **and** a boolean collision policy. Neither a stone tint nor
a material default certifies a walkable deck. The recipe flag participates
in the installation lock; omission retains previous nominal verification.

Both [local stock](stock.ts) and [placed stock](placed-stock.ts) join the
[slot receipts](optics.ts) to the exact ranges of the finished index stream
before the verifier sees it. Missing, contradictory or unbound policies
refuse the assignment. For local reads, the existing 65,536-face limit is
supplemented by at most 4 MiB of transient slot metadata per tier, billed
against the delivery budget. Placed reads use their caller's byte limit.
The receipt is local to those buffers, not a second copy of geometry in the
command. [Curved circulation](../../../levels/site/README.md#curved-terminal-approaches)
uses this to reject optical-only floors as well as broken portal geometry.

A [named fan contact](flight.ts) associates an actual part with exactly
one measured mechanical role. The local builder and placed stock reject
missing contacts, duplicate bindings or non-bearing policies before
publication. The [world receiver](../../specialists/site/steps.ts)
repeats the evidence in the placed frame and checks actual index corners
on use, not just extents. No role is supplied by the director or worker.

## Woodland cover

Install `basinSitePack` for the exact 1.0 profile or `habitatSitePack` for
1.1, never both. The [cold pin test](../../../../tests/integration/settlement/site-basin-edition.test.ts)
compares the previous catalog and both mesh digests recorded before the change.
The optional `habitat` provider 1.1 binds `woodland/v1` independently of the
numeric surface proposal. It does not change older recipe locks. In the
[grid surface](terrain-surface.ts) the [climate](../../../nature/landscape/finish.ts)
sets the heath, ochre, moss, stone, frost and shaded water palette. The
negative **magnitude** at an open-water station controls how far along a
segment the wet polygon ends. The sign, dry centre elevations, deck station
and wet datum do not change. Adjacent tiles agree on interpolation and split
only mixed or graded quads. This rounds an existing course, not a new river
network. A long straight compulsory reach is still visibly straight.

[Woodland](woodland.ts) reads the same signed address on a 48×48 survey
or an 8×8 signed continuation. A frame uses Y up and one horizontal pitch
per station. The centre of each woody plant lies at the exact dry triangle
height. Where a cut refines the triangle, the root uses the preserved
station itself. A 0.408 pitch crown plus at most 0.069 of jitter per axis
fits inside the dry reservation. The same frame owns outcrops and clumps.
Water, routes, excluded ground and cleared pads cannot receive this stock.

[Construction](plant.ts) uses the growth habits of spruce, fir, oak, birch,
undergrowth and tufted grasses as silhouette references. Golden-angle forks
turn around a tapered stem. In v1, conifers carry three connected whorls, plus
extra terminal shoots at close range. Skirts have different tilt and taper
by habit. Deciduous crowns use closed, warped lenses over a forked stem.
Each `plant:column:row:habit:` prefix preserves the resolved station,
anatomical names and indices through material batching. Wood is rigid and
opaque, leaf lenses occlude without becoming a physical wall, and a blade
can be picked but is neither a visual blocker nor a native support. None
of these ranges creates a separately mutable World entity.

Use `materializeSitePlant` for local LOD 0/1/2. LOD0 adds branchlets,
buttresses and curved blades. The survey uses LOD1 (interactive) and
LOD2 (silhouette); only the real near mesh enters native contact. The
six forms in the order above, roots [−33,12+i], seeds 50103+271i,
radius 1.18 m and heights 4.2 m (trees) or 2.2 m (shrub and enlarged
tuft), cost 3,600 / 731 / 328 faces and 387,200 / 75,306 / 33,648 raw
transfer bytes before ranges. Inspect in an 840×470 Chromium canvas
using the site PBR families, hemisphere 0.72 and direct light 2.15 from
direction (0.75,−0.8,0.35). Centre stems 2.58 m apart along X, target
(0,1.85,0), eye (0,2.8,11.8). Yaw each specimen by 0, 1.69, 3.38 and
5.07 radians, raising the third view to 10 m.

The first pass showed floating-looking stars on the medium spruces. The
revised overlapping whorls closed the visible gaps in the four views.
Four further views of each recovered terrain at seeds 50103 and 50107
showed rougher high ridges versus sandy low hills, with distinct cover.
Canopies still look faceted close up, especially broadleaf silhouettes;
the survey does not render separate leaves or provide species recognition
to an NPC. These measurements are not a phone throughput certificate.
Run `npm exec -- vitest run tests/integration/settlement/site-woodland.test.ts`
for [attribution, budget, optics, native and seam controls](../../../../tests/integration/settlement/site-woodland.test.ts).

### Opt-in branching evergreens

To start a **new survey**, install `evergreenSitePack` instead of
`riparianSitePack` (`habitat:basin` 1.2.2 with `woodland/v2`). The
[installed provider](../../specialists/site/habitat.ts) retains the 1.2.1
height, bank, climate, scatter and drainage policies. Only the spruce and
fir foliage construction changes. This is neither the upland profile nor
a change to Standard, the terrain viewer, or a recovered World. For
independent inspection call `materializeSitePlant(p, tier, "woodland/v2")`;
omitting the third argument still selects `woodland/v1`. The height
and radius use metres (0.08–24 and 0.05–6 respectively, radius at most
58% of height for conifers); the seed is unsigned 32-bit. Use integer
station addresses no larger than 2³⁵ in magnitude for this local probe.
Malformed combinations fail rather than clamping an optical silhouette.

**What if?** The same installation works on a narrow retained valley and
a dense signed continuation because the provider consumes only the
established rooted tree and tier. It never infers a species from a scene
name. A dry deciduous station keeps its original indexed bytes. A wet
station cannot acquire a tree, and a saved 1.2.1 survey refuses this
replacement even if both installations sample identical ground heights.

The [crown recipe](plant.ts) keeps the original woody bole and its
contact. Each exposed spray is a closed volume folded down two sides,
with a terminal bud, a brighter flush on the outside and continuous
shading normals at the shared folds. A short cap carries the leader.
Collar spacing and overlap scale with tree height, while radial spread
stays within the original station reservation. This distinction matters
on tall, narrow valley trees. Spruce tips hang; fir tips lift.

The interactive LOD1 has sixteen primaries; far LOD2 retains seven
at different heights and azimuths. Inspection LOD0 adds an opposite
sweep between successive primaries and left/right fingers. Every surviving
`spray.i` has identical vertices, durable labels and opaque optical
participation. Gaps contain no invisible occluder. The non-rigid bundles
share the existing two-sided leaf PBR finish. They are not individual
needles, fracture-ready parts or new draw calls.

Use `npm exec -- vitest run tests/integration/settlement/site-evergreen.test.ts`.
[Independent edge cuts](../../../../tests/integration/settlement/site-evergreen.test.ts)
measure exposed lobes with at least 5% diameter prominence at four angles.
This is **not** a realism score. The first candidate passed the notch test
but still looked like flat, black fins on a central spear. The revised
gate also checks closure, integrated volume, coherent lighting, actual
optical hits, unchanged rigid surfaces and cold restoration under both
installation locks. [The historical receipt](../../../../tests/integration/settlement/site-wet-rim.test.ts)
checks 1.2.1 separately, including the original signed blocks.

For the spruce at [−33,12], seed 50103, radius 1.18 m and height
4.2 m, `geometryBytes` includes component ranges and all indexed buffers.
The opt-in LOD0 / 1 / 2 cost 648 / 132 / 66 triangles and
73,298 / 14,648 / 7,318 bytes, down from 650 / 148 / 72 triangles
and 83,888 / 16,946 / 7,760 bytes. At LOD1 the 18 ranges (formerly 10) do cost more metadata, but 304 vertices instead of 378 cover that
increase even on the signed writer's larger headers. The saturated
8×8 block in the probe uses 941,806 bytes including header and native
positions and indices, under the woodland half (1,536 KiB) of a 3 MiB
block. This is a transfer budget, not a claim about CPU time or heap.

In the isolated Chromium software WebGL2 review, the folded masses
removed the thin fins from the middle tier. Omitting nine branches
still exposed the central stem on the far side elevations. The distant
leader now aggregates their inner mass within its three existing sectors
and preserves the terminal position. Across the eight plants below, the
first-hit distance on 12 directions × 19 sampled heights per plant gave
2–10 exposed upper-bark hits per plant before compensation and none after.
The crowns still read as faceted in close shots, especially at LOD2.
The far stream remains a distant silhouette, never the native authority.

To reproduce the isolated comparison, lay out four local plants at
X = −5.1, −1.7, 1.7, 5.1 m (Y=Z=0). Left to right the (form, seed,
height, radius) tuples are spruce 50103 4.2/1.18, spruce 725791 8.4/1.31,
fir 385412674 7.25/1.54, fir 50103 4.2/1.18. Use the site leaf and wood
PBR finishes and lights above. In a 960×540 right-handed canvas target
(0,4.18,0); face from +Z with a 16×9 m orthographic window, rotating
each stem by quarter turns. Then look down from (0,18,0.005) and switch
to a perspective eye at (0.4,1.42,12.7), vertical FOV 0.8 rad and stem
yaw 0.37 rad. Compare the original LOD1 and the three opt-in tiers.
These are fixed plant inputs, not screenshots of a specific generated valley.

For the independent LOD1 holdout, alternate tall, narrow (seed 844640823,
7.91/0.92 m) and short, broad (seed 0xfffff323, 2.74/1.46 m) conifers
in the order spruce, fir, spruce, fir. Compare the front, side and
perspective with the same rig. These are a silhouette study, not a
throughput measurement on a phone or proof of photorealistic needles.

## Measured frontages

![Babylon.js close view of the three-storey building across a signed page seam](site-split-frontage.jpg)

The optional split-frontage reader reconstructs this real three-storey building from two chunk fragments. The Babylon.js frame shows the same signed World output used by the geometry check, not a fully built-up city.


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

## Layered dry descents

A separate optional [folded route](descent/README.md) reaches another
level under its own upper shelf. It reuses the same open graded collar,
not a teleport, an overlay or a change to earlier single-level cuts.

## Two daylight portals

A [dry traverse](through/README.md) winds between two independently
sampled openings. The original back court remains inside the graded
ring. The [opposed edition](through/README.md#two-public-approaches)
adds two distinct public landing leases. Its reader derives actual
bends and checks the swept walking strip up to both dry rims.

## Branching dry cuts

The [optional network supplier](../../specialists/site/karst.ts) needs at least
five by seven **odd** station counts and 25 × 35 m of dry ground, plus a
free approach. It uses the same seam, dry survey and ownership checks as
a single gallery. It does **not** append rooms behind a closed cap.
[The collar](cavern.ts) hands its open final section to the next sweep. The
offered installation has its own lock; existing hollow recipes never opt in.

- [Partition](karst-plan.ts) the usable aperture into 2–5 destinations
  limited by 3.2 m transverse and 2.2 m axial budgets. After one turning
  hall, recursively divide the ordered intervals at different depths.
  Topology and terminal locations do not depend on render detail.
- [Stitch](karst-sweep.ts) paired floor and roof rails from the same parent
  ring. Siblings share a split edge, then leave a rib of solid rock between
  them. The passage ID records ancestry: each descendant of `r` appends
  `a` or `b`. Floor, vault, west/east walls and terminal caps are attributed
  separately under the same owner. Each owner has at most nine passages.
- [Read back](karst-check.ts) untrusted buffers without access to a seed or
  solver graph. Pair the directed edges, check material and surface claims
  against actual triangles, then measure support and cover on both shoulders.
  Clip all nearby triangles against each full walking prism, even if none of
  their corners lie inside it. Allow 18 mm of cross-fall at a turn and
  require at least 30 cm of overburden in the covered probes. A sealed
  obstruction across the torso must fail; this does not replace live contact.

Run `npm exec -- vitest run tests/integration/settlement/karst.test.ts tests/integration/settlement/karst-geometry.test.ts`.
[Five real generations](../../../../tests/integration/settlement/karst.test.ts)
(50107, 88031, 44791, 2933 and 908912) exercise cold restore, near and far
worker transfer and all four orientations, including flat ground. On the
near meshes a single [grounded actor](../../../../tests/integration/settlement/karst-walk.ts)
per survey visits each terminal, sees the attributed floor, roof and endwall,
is blocked by the cap and returns to unmodified ground. That is 17 terminals
and 7,152 accepted ticks across the surveys. A wet pad or four flooded
approaches leave revision zero. The [geometry checks](../../../../tests/integration/settlement/karst-geometry.test.ts)
also freeze the old single-gallery bytes across 60 builds.

For an isolated source inspection, call `materializeSiteKarst` with owner
`deep`, 9 × 13 stations at 3 m, and **survey** seeds 95485182 and 1015996319.
The two-terminal cut costs 403 / 1,297 / 4,473 triangles and 50,778 / 163,422 /
563,598 bytes of typed arrays at detail 8 / 16 / 32. The five-terminal cut
costs 779 / 2,657 / 9,625 triangles and 98,154 / 334,782 / 1,212,750 bytes,
respectively. Excludes metadata (19 / 46 ranges), native cooks and GPU
copies. Only 8 and 16 are normal far and near builds. Inspection is bounded
at 10,752 faces; never substitute a far cook beneath a live actor.

Use 640 × 360 Chromium with software WebGL, the lighting above, a 1.08 rad
vertical field of view and x = 4.68 / 7.488 m respectively. Six eye → target
pairs per seed and detail: (−27,19,35) → (0,−2,1), (0,−0.31,9) → (0,−2,−1.1),
(0,−2.68,−1.2) → (0,−3.18,−14), (x,−2.81,−5.5) → (x,−3.31,−14.6),
(x,−2.74,−13) → (x,−3,−3.6), (0,−2.78,−4.65) → (0,−1.9,1).
All 36 views showed an open approach, covered branches and visible daylight
on return. The broad lip remains angular, the dark ribs nearly vertical
and the earthen floor too regular. This is a bounded dry tree, not a loop,
a multi-level network, flowing water, a field test on a phone or a default
gallery change.

### Branches inside a Standard watershed

The [catchment brief](../../../../tests/integration/player/p20-karst-input.ts)
uses `karst:UndergroundNetwork` with `explore`, not a named builder or a list
of tunnels. It keeps the entire footprint inside the hillside outline and at
least two stations from the generated river, alongside a 42-cell forest and
a 24-cell scree field. The service already ships in Standard. It is a dry
network inside one graded parcel, not a claim that an unqualified `explore`
request always needs branching or that these tunnels extend into other chunks.

[Cold player checks](../../../../tests/integration/player/p20-karst.test.ts)
use the normal installed World command and recover by exact catalog lock.
They transfer both survey levels through local worker scheduling. At one
section common to every exit, the [independent probe](../../../../tests/integration/player/p20-karst-probe.ts)
casts against the received triangles to find the floor, ceiling, cover,
cap and both walls. It requires measurable rock between neighbouring
passages. On the native near cook one player walks from unmodified land
through the shared entrance into **every** branch, pushes against each
closed end and retraces the route. There is no reset inside the cave.
A 24 m wide lease or water at a required dry centre leaves the journal
unchanged. Neither case silently substitutes a single chamber.

| World seed | Pitch | Opening | Terminals | Measured fall to sampled floors | Near / far cave faces | Accepted ticks |
| --- | --- | --- | --- | --- | --- | --- |
| 239709 | 4 m | north | 2 | 4.418 m | 1,297 / 403 | 1,008 |
| 830159 | 3.6 m | west | 4 | 4.584 m | 2,273 / 675 | 1,718 |

![Four dry branches seen from inside the common passage](karst-standard-fork.jpg)

Cold Chromium WebGL2 / Babylon capture of the second World, 1180 × 780.
Run `outwash(3.6)` through the [player path](../../../../tests/integration/player/montane-author.ts)
with seed 830159. Use the recovered unpaged near survey with
[openSiteView](../../../../apps/client/rendering/site/index.ts), eye
(16.9, 1.82, 5.4), target (29.2, 1.52, 5.4), vertical FOV 1.06 radians,
near clip 0.03 m. Five material batches, 79,616 triangles in this view.
The upright ribs and level floor still suggest a quarry. This image
does not establish multi-storey traversal or performance on a device.

### Eroded ribs on the same cut

![The same four-way junction after the rock has been undercut](karst-eroded-fork.jpg)

The [1.1 installation](../../specialists/site/karst.ts) replaces the 1.0
`karst` provider **on a new lock only**. It inherits the same service,
25 × 35 m dry footprint minimum, orientation, radius, approach, split rules
and part addresses. There is no style switch, encoded graph or scene
name. Pass `"eroded/v1"` as the last argument to [the local builder](karst.ts)
and [its reader](karst-check.ts) to inspect that edition at detail 8, 16 or
32. Omitting the argument retains 1.0. The actual installation chooses
the edition, not camera distance. The near triangles remain the physical
source; the far stream is for display only.

[Rock sections](karst-mineral.ts) derive a common bedding phase, notch
height, side cut and vein colour from the signed owner seed, real section
pitch, depth and first exposed joint. The [sweep](karst-sweep.ts)
transports each fork's exact vertices to both daughters. A rolled crest
and re-partitioned lintel keep the dry perimeter at grade. Fewer
collinear samples on the inspection floor pay for the new wall rail.
Colour and normals share vertices only within a single part, with a
crease at sharp changes. A transfer patch has at most 32 corners and
180 indices. No shader, translucent proxy, new material or hidden
collision wall is involved.

**What if the exit on the left belongs to another branch?** The
[side reader](karst-ribs.ts) does not know the seed or construction
sections. It checks the projected wall sheets, then measures separating
rock at foot, waist and head height at the terminal survey section.
It rejects even a swap of east/west annotations on geometrically valid
stone. This supplements full-route body clipping and support checks.
It is not an arbitrary solid-intersection or flooded-cave solver.

The [paired cold test](../../../../tests/integration/settlement/eroded-karst.test.ts)
installs the two versions separately alongside the same district, cavern
and contour providers. The recovered plan and every non-cave triangle
(including normals and colours) agree at both survey levels. The wall
contacts change, but not the measured falls or the player's route. The
following numbers are **whole-survey typed-array transfers** through
local worker scheduling. The test also checks for no growth in material
batches, page count or native contact bytes on these two inputs.

| Seed | Terminals | 1.1 cave faces, near / far | Near bytes, 1.0 → 1.1 | Far bytes, 1.0 → 1.1 | Native ticks |
| --- | --- | --- | --- | --- | --- |
| 239709 | 2 | 1,491 / 501 | 7,174,308 → 7,070,352 | 5,319,840 → 5,289,188 | 1,008 |
| 830159 | 4 | 2,575 / 825 | 5,630,896 → 5,452,668 | 3,866,644 → 3,815,904 | 1,718 |

The image uses the same cold player setup, eye and target as the 1.0
image above, changing only the installed `karst` namespace to
`erodedKarstSitePack`. Chromium WebGL2 / Babylon, five direct material
batches and 79,918 near triangles. The floor and distribution axes still
read as regular. The isolated matrix covers 84 combinations of seven
pitches, four worlds and three detail levels under the existing 10,752
face ceiling. Only the near interior has been visually compared here;
this is not a full multi-angle visual gate, device benchmark or cross-chunk
excavation proof.

### Independent grades inside the same dry lease

The [incised 1.2 section](incision/README.md) varies the signed bed per
route after the common landing. Inspector and worker use measured ramp
support and real ceiling clearance on both survey tiers; native walking
still uses the near surfaces. See the [same camera with sloping channels](incision/fork.jpg)
and the [paired measurements and remaining limits](incision/README.md#evidence-and-limits).
The earlier silhouettes and their exact contracts remain available.

## Grading a connected interior threshold

The opt-in [workroom edition](../../specialists/site/venue.ts) physically joins the last dry [road arm](landscape.ts) and the [shell](shell.ts). The ownership seam is not a change of slope. The run starts at the level hub rim, continues across the parcel boundary and ends at the plinth lip. Interpolating a single plane over both spans removes the old 45 mm step. The [half-stride limit](../../site/road-profile.ts) includes normal lift of the capsule on an incline: a height field suitable for a point can still trap the actor. A pitch too small for that bound does not receive the offer.

The route and directed interior contact authorize the joint, not a stock name. Planning and cold replay derive that fact from the same inputs; the survey checker independently requires the bay owner and the real route. Other shells retain their historical geometry. [Indexed readback](../../../../tests/integration/settlement/venue-mesh.ts) checks the two sides of the actual seam, support under each occupant and the old triangles after an extension.

The signed [frontier writer](frontier.ts) also accepts an explicit group
budget. It divides the allowance before construction and charges each face
conservatively through the existing [surface writer](stream.ts). The
returned array contains all original ordered owners or no result. A page
with an unknown tail must never be interpreted as all-retained ground.
This option changes neither the station sampler nor the geometry edition.

### Indexed exterior street support

For a separately authorized transverse street, [its required panels](avenue-support.ts)
are determined by the issued route and the original dry outlet, not by the
arriving mesh. The two distinct IDs at a real junction are connected. Two
other routes sharing a block do not become neighbours by that fact alone.

The [panel reader](feeder-support.ts) verifies the old mouth hub, the dry
local links incident to it, the old exterior road, every issued branch
station and the signed half of each relevant landing. A level hub requires
both triangles. Each half-arm requires two full lanes. The visual evidence
is opaque solid path material, and the independent contact evidence must
belong to the actual ground owner. In both streams a rectangle needs two
complementary indexed triangles at the required projected corners. A
shoulder across the page cut cannot cover a different owner's notch.
This test runs during preparation, never per render frame. It is not a
substitute for placing the resulting shapes and checking actual travel.

### Versioned highlands and measured resident foliage

The [habitat providers](../../specialists/site/habitat.ts) offer **one**
landscape per installation. `highlandSitePack` (1.4.0, woodland/v3)
retains its original compact folds. `subalpineSitePack` (1.5.0,
woodland/v4) preserves its ridge field, moisture-driven station selection,
signed identifiers, exclusions, exact surveyed samples and distant plants.
Only inspection and resident crowns change. New installs must explicitly
select this grant; recovering an old catalogue must not silently upgrade it.

[Nature growth](../../../nature/builders/tree/growth/README.md) supplies
the mesh for each addressed tree. [The adapter](nature.ts) also seats real
boulders, shrubs and curled blades on the triangulated ground. Its scale
fits measured root-relative height and radial extent; the corresponding
inverse transpose maps normals before yaw. The [woodland field](woodland.ts)
reserves each disc independently of load order. Signed pages and retained
rows use the same sampler. No cover is added to a hard zero, road or pad.
Bright crowns are optical but do not cook as solid posts.

A close bough's two rings of five lobes share twelve corners across twenty
triangles. [The page writer](stream.ts) charges positions, normals, paint,
worst-case indices and slot headers before admitting a whole indexed patch.
At most 32 corners and 60 triangles are admitted per patch; a partial
feature cannot advance a resume cursor. Legacy fans keep their exact old
ordering. [Focused tests](../../../../tests/integration/settlement/highland.test.ts)
compare far meshes, check restored dry walks, reverse dispatch of distant
cells, and reassemble a row using 4 KiB pages. The signed 8 × 8 test
charges actual contact buffers against a combined 1.5 MiB sample budget.

![Cold restored signed highland river](canopy-river.jpg)
![Low-poly resident crowns from inside the watershed](canopy-east.jpg)

These are local Chromium WebGL2 captures after a World commit and cold
recovery, not a performance measurement. Recreate the second view with
the helper flow from the focused test: seed 175127, size 30, pitch 4.9 m,
relief 36 m, vegetation 0.97, one river, no lakes, placements or pins.
Use the near mesh and a camera at (-53,36,52), target (4,8,-17), FOV 0.72.
The full retained sample had 165,873 triangles over five material batches.
The crowns remain stylised aggregates: no atlas, wind, instanced canopy,
woody fracture or mobile frame-time guarantee is implied. The [measured
descent](descent/README.md) is a separate offer, not forced by the biome.

### Dry saddle contours

For a **new** survey install [contourSitePack](../../specialists/site/habitat.ts)
(habitat 1.8) in place of `plumeSitePack` (1.7). Leave each archived
World on its original installation. The station survey remains identical.
The physical dry surface *between* stations changes in both near and far
draws; the near mesh alone still authorizes contact. The far boundary
does not move. This is not a cosmetic renderer option.

On twisted slopes the [contour field](contour.ts) moves the centre of
the old diagonal towards the average of the four recorded heights. The
installed strength `contour` spans 0 (original diagonal) to 1, with a
smooth slope and twist response and an absolute ceiling of 19% of station
spacing. Four triangles share five vertices; each original edge is intact.
Each jittered plant or rock reads the same piecewise planar grade, not
a second bilinear estimate. An untreated collar protects water, roads,
clearings, foundations, cave cuts and survey rims. The existing signed
halo suffices. Exposed steep slopes show more of the underlying mineral
colour. This does not round every rock or remove the low-poly silhouette.

![Habitat 1.7, old dry diagonals](plumes-after.jpg)
![Habitat 1.8, dry contour fans and exposed shoulders](contour-after.jpg)

Both are cold Chromium WebGL2/Babylon views. Use seed 737341, the
[brief and camera below](#open-woodland-sprays) and the same unpaged
near draw for each installation. In the [cold worker checks](../../../../tests/integration/settlement/contour.test.ts)
each tier still sent two nonempty packets and nine material batches.
The bytes below count transferred typed arrays, not a GPU or phone budget.

| Seed | Near triangles 1.7 → 1.8 | Near bytes 1.7 → 1.8 | Far triangles 1.7 → 1.8 | Far bytes 1.7 → 1.8 |
| --- | --- | --- | --- | --- |
| 737341 | 96,007 → 96,717 | 6,436,562 → 6,426,622 | 37,051 → 37,761 | 4,592,426 → 4,582,486 |
| 812439 | 128,664 → 129,288 | 7,273,584 → 7,264,848 | 42,590 → 43,214 | 5,278,500 → 5,269,764 |

The largest measured 1.7 → 1.8 vertical changes were 0.86831 and 0.72771 m
(rounded up). Native input sizes stayed at 828,594 and 728,154 bytes,
respectively, **not** the same triangle digests. Each new ground triangle
matches its native input exactly. Across 64 cooked Havok ray samples the
largest measured discrepancy was 1.846 mm. Root collar error stayed below
0.011 mm across both LODs for 277 and 439 trees. On nine distant signed
blocks, the largest charged packet plus contact input was 729,704 bytes
under a 1.5 MiB allowance. All 12 internal seams agreed on positions,
normals and colours. These are measured fixtures, not worst-case guarantees.

### Open woodland sprays

Install [plumeSitePack](../../specialists/site/habitat.ts) (habitat 1.7,
`woodland/v5`) **instead of** `cascadeSitePack` (1.6, `woodland/v4`) to
change the near stand. Do not swap editions on a recovered World. Both
use the same highlands, streams, cascades, exclusion tests, canopy
envelope and rooted [Nature specimens](../../../nature/builders/tree/growth/resident.ts).
The survey accepts colour and normals but no alpha-tested leaf atlas.
Closing every shoot into an opaque pentagonal lobe in 1.6 made it look
like a solid cone, even when the underlying tree had ten distinct limbs.

Each new spray spends the same 20 triangles on paired folds with gaps
between them. A camera or optical ray can see through to the actual
geometry behind the branch. Pigment on the root collar and leaf faces
is independent of contact. [Indexing](nature.ts) only shares existing
wood vertices within each part. It preserves woody face order, winding,
ownership and optical addresses, and pays for the five extra vertices
per spray. At site LOD1 this saves 960 transfer bytes on each 244-face
tree. Inspection LOD0 costs 4,000 bytes more per 712-face tree and is
not used by the survey. LOD2 retains the 64-face silhouette byte for byte.

![Habitat 1.6, closed shoots at the river bend](plumes-before.jpg)
![Habitat 1.7, perforated shoots from the same position](plumes-after.jpg)

Chromium WebGL2 / Babylon, 1180 × 780, world seed 737341,
[natureBrief](../../../../tests/integration/player/p20-nature-input.ts)
(0.94, 4.57, 34.25). Commit and cold reopen each edition separately.
Pass the installed stock and seed to [openSiteView](../../../../apps/client/rendering/site/index.ts)
with the restored near survey. Camera (−53, 36, 52), target (4, 8, −17),
vertical field of view 0.72 radians. The unpaged captures use five material
batches. The foreground still reads as angular clumps, not individual twigs.

[Cold transfer and native sightline checks](../../../../tests/integration/settlement/plumes.test.ts)
use two paid packets and nine material batches per level in each edition.
Occupied stations include rock and undergrowth. Bytes count the actual
transferred typed arrays, not GPU allocations, textures or frame time.

| Seed   | Occupied / trees | Near faces | Near bytes 1.6 → 1.7  | Near contact input bytes 1.6 → 1.7 | Far faces / unchanged bytes |
| ------ | ---------------- | ---------- | --------------------- | ---------------------------------- | --------------------------- |
| 737341 | 655 / 277        | 96,007     | 6,702,482 → 6,436,562 | 1,230,408 → 828,594                | 37,051 / 4,592,426          |
| 812439 | 703 / 439        | 128,664    | 7,695,024 → 7,273,584 | 1,280,280 → 728,154                | 42,590 / 5,278,500          |

[Signed-block and page controls](../../../../tests/integration/settlement/highland.test.ts)
check the 1.5 MiB signed block allowance including native contacts,
reverse delivery and exact reconstruction through 4 KiB pages. Run
`npm exec -- vitest run tests/integration/settlement/plumes.test.ts tests/integration/settlement/highland.test.ts`.

### Rock contact beside clipped water

[Shore habitat 1.15](../../specialists/site/habitat.ts) is an opt-in addition
to [dry mineral beds](#measured-mineral-beds). The station right above the
river is dry, but its surrounding surface is **not** the dry two-triangle
diagonal. It can include bank clipping, exposed lips and a waterfall.
In 1.14 the whole rock cluster stayed horizontal here. Omitting a chip
before fitting the distant cluster could also change the boulder's scale.

[The bearing reader](bank-mineral.ts) measures the four incident quads
with the production [clipping function](terrain-surface.ts), using only
the existing local halo. A station qualifies only when the entire square
enclosing both shells, plus a rounding margin, clears every wet polygon
bound. The [fit](mineral-bed.ts) seats 28% of each centre chord below
its own dry triangle. Horizontal near coordinates, pigment, part keys,
ground and water stay fixed. Both tiers fit the full cluster **before**
dropping the distant chip. The primary then has identical near, far and
native triangles, not just the same anchor. There is still one static land
body; the small near chip does not become a simulated object.

![Matched CPU projection and two unscaled vertical sections of a riverbank boulder and its detached chip](bank-sections.png)

Top: CPU orthographic projection of the near indexed land, water and
mineral triangles of A, vertex colours and normals with simple diffuse
lighting. Camera centred at (26.13, 2.38, 11.86) m, width 4.50 m,
azimuth 110° from +Z towards +X, elevation 13°. No plants, PBR or
Babylon capture. Below: actual cuts through the two horizontal vertex
centroids, with the submitted earth profile filled down to the frame.
A compares the near section with the dashed far boulder. In B the old
chip's lower centre was 2.306 m above its support. The same vertical
line now passes through 22 mm of stone below the slope.

[Two cold surveys](../../../../tests/integration/settlement/bank-mineral.test.ts)
use opposite river **axes**, 35.5 m relief and an unplaced 52-station
rock demand within two cells of the river. Counts are unchanged across
editions. The ordered native input **digest** changes, not its byte count.

| Seed | Newly fitted shells | Max old primary near/far shift → new | Near / far faces | Draws | Wire bytes near / far | Native input bytes |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 231647 | 14 | 54.45 mm → 0 | 38,646 / 21,338 | 5 / 5 | 3,550,510 / 2,507,158 | 455,586 |
| 176639 | 34 | 26.62 mm → 0 | 54,920 / 28,600 | 10 / 5 | 4,855,868 / 3,383,718 | 650,508 |

At eight unobstructed bearings the optical and native land hits track
the correct shells in both editions (peak Havok height error 1.25 mm).
Five displaced chips also clear their old overhead probe segment.
Two distant 5 × 5 signed windows at approximately 654 km and 465 km
cover another 46 fitted shells. The receiver checks both tiers, reversed
reconstruction and adjacent supports. Peak signed packet including
contact input: 513,026 B. No mobile or timing claim.

Rims, divided seams, roads, bridge seats, exclusions, clearings and
uncertain wet bounds keep the original cluster frame. A legacy gap can
remain in these cases. This is not a guarantee of stability under gravity
or a replacement for the installed Standard or Highland Brook catalog.

### Grass roots on dry slopes

[Rooted habitat 1.14](../../specialists/site/habitat.ts) is opt-in. The
old clump-wide soil plane could suspend the downhill grass and bury
the uphill side. [The blade seat](blade-seat.ts) now moves each eligible
[Nature ribbon](../../../nature/builders/understory/grass/README.md)
vertically as a unit. Its actual basal edge, after scaling and yaw, must
meet the terrain at the midpoint and at least one endpoint. The second
witness matters when the rail straddles a ridge. Only Y changes; this
does not give a blade a rigid body, opaque vision or a new station.

![CPU projection: the near downhill blade loses a 179 mm gap and the far uphill blade emerges from the same slope](grass-facet.png)

This is an orthographic **CPU section**, not a Babylon screenshot.
The actual near and far grass triangles above one measured facet are
projected along the contour. The shaded half-plane extends that facet
to the frame. Each row marks one blade before and after: near ordinal 20,
far ordinal 24. Heights are relative to the soil at the basal midpoint.
The two detail levels keep their own strip selection and silhouettes.

[Cold no-placement requests](../../../../tests/integration/settlement/alpine-slope.test.ts)
use two 29 × 29 fields, 3.875 m pitch, 34.75 m relief, common 55-station
forest and 39-station rock demands and three height pins. Both contain
spruce, fir, oak, birch, shrubs, tufted grass and stone on both tiers.

- River and lake (9241637): 229 trees, 25 shrubs, 299 tufts, 41 rocks.
  Of 1,680 eligible near blades, 450 had every indexed vertex more than
  5 mm above the ground before, zero after. Far: 177 → 0 of 840.
  Near/far: 85,109 / 33,872 faces, 10 / 5 draws, 6,568,488 / 4,394,024 B.
- Dry uplands (6129481): 307 trees, 18 shrubs, 227 tufts, 186 rocks.
  Near: 439 → 0 of 1,496, far: 190 → 0 of 748.
  Near/far: 103,810 / 39,736 faces, 8 / 8 draws, 7,244,684 / 4,978,794 B.

Draws, wire bytes, triangle counts and digests of the ordered native
contact faces equal the 1.13 controls. Twenty-four Havok soil rays
had less than 4 mm perpendicular residual. At roughly 534 km along
the outlet, all 40 shared boundaries in a 5 × 5 window agree at both
tiers. The [independent receiver](../../../../tests/integration/settlement/blade-read.ts)
also checked 238 X and 361 Z blade bearings over a neighbouring owner.
Peak signed page plus contact input: 705,626 B, not RSS or a mobile budget result.

Only a fully dry fan qualifies. Survey rims, divided seams, wet or road
neighbours, clearings, excluded support and basal points beyond 0.37 pitch
retain the old placement. Across both retained surveys, 176 near and
82 far strips in protected areas still have all vertices more than 5 mm
above the ground. A seated base does not guarantee a visible tip or an
unobstructed silhouette on every slope. No mobile timing or live promotion.

### Measured mineral beds

[Bedded habitat 1.13](../../specialists/site/habitat.ts) is an opt-in replacement
for 1.12, **not** a change to saved Worlds. Previously [Nature rock](../../../nature/builders/understory/rock/README.md)
and its detached chip shared a horizontal planting frame. On a steep bank
the chip could sit metres above its own bearing, or disappear underground.

[Woodland](woodland.ts) admits a bed only on a complete dry fan. Survey
edges, split authority, water, roads, bridge seats and cleared or excluded
neighbours keep the original projection. Each [closed shell](mineral-bed.ts)
intersects its own vertical centreline. A fraction `rockBurial` (default
0.28, sealed range 0.10–0.45) of that chord goes below the measured facet.
Two central secants tilt the shell in Y, limited to 0.85 rise/run and 72%
of chord thickness. The transform preserves signed volume, adjusts normals
and moves **no near X/Z vertex**. The samples stay within 0.37 pitch of
the station, inside the [cliff cut exclusion](#dry-cliff-runnels).
The far reader now normalises the same cluster before omitting the chip.
Eligible primary rocks therefore match the near triangles even at distance.
There is still only one native land body, not a separate rigid body per chip.

[Two cold comparisons](../../../../tests/integration/settlement/mineral-bed.test.ts)
pin both old render streams and the old directed contact digest. The counts
below are per **central chord**, not a claim that every chip is unobstructed.

| Survey | Fitted / all shells | Old fitted chips >5 mm above / entirely below grade | Peak fitted depth error |
| --- | ---: | ---: | ---: |
| Paired lakes 356093 | 164 / 176 | 51 / 22 | 0.0026 mm |
| River valley 812439 | 62 / 76 | 24 / 6 | 0.0047 mm |

On 11 unobstructed paired probes, optics and Havok found the old overhead
chips and real gaps, then no stale overhead hit and a new land contact above
grade. At `outcrop:24:8:spall-1` the old gap was 2.425 m. Peak mineral
hit residual was 1.10 mm. The Native input byte **counts**, both draw
counts and both packet sizes are unchanged, not the vertex digests.
A [separate signed window](../../../../tests/integration/settlement/runnel-window.ts)
527.5 km away checked 54 fitted shells in 25 pages (12 X and one Z
cross-owner tangent footprints) against independent substrate rays.
Peak wire plus contact input: 773,892 B. Extra support strips are read
by the test afterwards, not requested by the page producer.

This is static embedment, not a simulation of rolling or mutual stability.
Overhangs, rounded silhouettes and covered parts are possible. The protected
neighbourhoods still use the old cluster frame. No measured mobile cost or
visual sign-off is implied.

### Dry cliff runnels

Install [runnelSitePack](../../specialists/site/habitat.ts) **instead of**
the 1.11 terrain supplier in a fresh survey. The opt-in 1.12 reader cuts
actual recesses in otherwise broad smooth slopes. It does not paint a
normal map, add detached boulders, change the station survey or claim
that an eroded rock wall is walkable.

[The incision](runnel.ts) uses the same [dry saddle](#dry-saddle-contours)
on both retained and signed terrain. Only complete four-triangle fans
with a clear 4×4 stencil qualify. No water, road, cleared footprint or
split rim gains an extra seam. At most two opposite facets follow the
dominant downhill axis. Within each eligible facet, two fixed lip points
and one lowered interior point give seven triangles. The original perimeter
and centre never move. The changed subtriangle stays at least 0.372 pitch
along the edge from either end, outside every station jitter and even
the rock reservation of 0.08 + 0.29 pitch. The original crown envelope
remains a safe upper bound, not a replacement for the final support mesh.

**Why not cut every face?** On a parent of grade `g` between 1 and 4.5,
lowering a point by `h` changes the gradient of each wall by `h / d`,
where `d` is that point's horizontal distance from the wall's opposite
edge. Limit the lowering by the smallest distance times
`min(g − 0.70, 4.50 − g)`, by 0.15 pitch and by the lowest parent
height. The measured walker permits 0.58. A weaker installed
`runnel` value in [0,1] scales the cut; depths below 0.01 pitch are
omitted. A zero grant reproduces the old geometry but has its own lock.
One seed and absolute station address choose lip offsets and groove
depth. A patch uses at most 11 vertices and 16 indexed faces (632
geometry bytes at 32-bit indices, plus existing part metadata). No
new slots, draws, collision proxies or extra page neighbours are needed.

[Cold comparisons](../../../../tests/integration/settlement/runnel.test.ts)
read the original 1.11 packet under its own lock and re-open the new
World independently. The [partition check](../../../../tests/integration/settlement/runnel-read.ts)
measures each child against its actual old parent, including winding,
area, elevation, unchanged edges and grade. Every land face in each
tier matches the near native contact input. Far geometry never acquires
its own physical authority. Havok and direct optical queries agree at
48 cut faces; the grounded controller refused all 48 for grade.

| World seed | Cuts / max lowering | Near / far triangles | Extra transfer per tier | Extra near native input |
| --- | ---: | ---: | ---: | ---: |
| Paired lakes 356093 | 419 / 0.5574 m | 86,262 / 32,978 | 65,364 B | 30,168 B |
| Pinned gorge and bridge 7341097 | 244 / 0.4255 m | 116,746 / 42,308 | 38,064 B | 17,568 B |

The bridge and return took 136 actual ticks at the same endpoint heights
under both locks. A [separate descent](../../../../tests/integration/settlement/contour.test.ts)
still walks both ways. The [signed river window](../../../../tests/integration/settlement/runnel-window.ts)
137,729 stations (486.2 km) from the outlet verified 25 pages in alternating
order, 1,028 cuts and 155 wet seam intervals. Measured peak transfer
with native input: 836,944 B under the existing 1.5 MiB ceiling. Largest
increase on one wire page: 14,040 B. No mobile timing was collected.

**Same camera as [1.11](shoulder-growth.jpg)**: restored 1.12 near
geometry in Chromium Babylon SiteView, WebGL2 SwiftShader, 1,000 × 680,
eye (−9, 51, −80), target (0, 10, 3), FOV 0.77, ten draws. The left wall
shows the shallow cuts best. At this distance the improvement is modest:
unaffected slopes still read as planes and detached rounded stone shapes
still need work. The test frame is not visual sign-off or a Standard change.

![Paired lakes with dry wall notches in the same view](runnel.jpg)

### Connected understory on dry facets

The optional [1.18 habitat](../../specialists/site/habitat.ts) extends
the existing dry fan to Nature shrubs. An ordinary shrub can still have
a seated root but push a whole blade into a hill. Moving each corner
vertically would detach blades from straight, coarse branches.

[Woodland](woodland.ts) keeps its signed address, draw, height, yaw and
root. [Brush fitting](brush.ts) uses the eight incident ground gradients
to measure rise across the reserved radius, as a fraction of the leader
height. From 0.20 to 0.78 it raises the first leaf sites (0.16 to 0.70),
angles their tips upward (0.39 to 0.75) and reduces outer suppression
(0.39 to 0.10), using the ordinary Nature controls. A tip radius ratio
of 0.48 and a shallow 0.08 fold keep the coarse attachments connected.

Along the steepest direction, the initial spread limits uphill rise to
72% of the leader. Across the slope it retains as much width as the
remaining facets allow. Every submitted optical blade must then clear
every linear rise bound by 12 mm before rounding. The maximum of these
directional rises bounds the integral along a segment from the seated
root, including across sector edges. A dry runnel can only lower that
envelope away from the intact collar. A single additional width factor
can tighten the whole tier. The common map preserves contacts, transforms
normals by its inverse transpose and keeps the same addressed face ranges.

No projection is emitted below a quarter of the admitted spread in
either direction. Exceptional spikes keep the complete previous
specimen, which may still clip. So do interrupted fans on the extended
survey half-lines, banks, roads, bare pads and other protected collars.
There is no new authority to clear a station, move a root or use distant
geometry as live collision. Wood remains solid under the land owner;
leaves remain opaque but non-rigid. No default or prior save changes.

![Same near shrub: a traced blade formerly behind the slope now clears it](thicket.png)

CPU depth diagnostic, **not** a Babylon screenshot. Seed 971033,
`plant:7:6:shrub:cane-2-leaf-0`, near indexed ground and that shrub
only. The tracked leaf's highest corner is 814 mm below its own ground
column before fitting and 693 mm above its new column afterwards. Its
dashed footprint is a diagnostic overlay on the old occluded triangle
projection; gold is an inspection colour. Both views are orthographic
(2.65 m wide, 58° azimuth from +Z towards +X, 16° elevation, centred
0.72 m above the unchanged collar). Vertex tints and normals use simple
diffuse shading. Three sparse stems still read as a low-cost projection;
this is attachment evidence, not validation of dense foliage or PBR.

[Paired checks](../../../../tests/integration/settlement/thicket.test.ts)
cover two remote river orientations and a retained lake slope using the
same geometry path. They do not establish a mobile performance result.

### Directional growth on dry slopes

[Optional habitat 1.11](../../specialists/site/habitat.ts) keeps the same
trees and dry contacts as 1.10, but a high bank no longer lifts an entire
branch tier equally. [Woodland](woodland.ts) reads the eight half-cell
endpoints incident to the planted station. [Nature](../../../nature/landscape/shoulder.ts)
uses those measured planes to lift the uphill limbs while leaving room
for a fuller downhill skirt. The bottom ring stays on its measured support.
The deformation applies to wood **and** optical foliage. Its inverse-transpose
adjusts normals; [front-face checks](fitted-winding.ts) use the final
Float32 triangles without changing their identity or count. The existing
water, road, survey edge and split-owner stencils retain the 1.10 response.

[Two cold comparisons](../../../../tests/integration/settlement/shoulder.test.ts)
inspect only trees with leaf face centres over both rising and falling
ground in both editions for each measurement below. The numerator counts
skirts lowered by **more than 25 cm** at the lowest leaf face centre. None
of the measured leaf vertices or face centres across all trees went below
the delivered ground or water by more than 1 mm.

| Request | Near / far lower skirts | Mean downhill centre drop, near / far | Near / far transfer, either edition |
| --- | ---: | ---: | ---: |
| Paired lakes, 4.25 m pitch | 139/221 · 135/220 | 0.75 / 0.75 m | 5,226,288 / 3,693,624 B |
| Lake and outlet, 2.91 m pitch | 112/219 · 105/211 | 0.45 / 0.48 m | 5,961,074 / 4,360,622 B |

Transfer sizes, draw counts and native input sizes are unchanged in these
pairs, not the contact digests or cost of generating a branch. The same
two 5×5 [signed windows](../../../../tests/integration/settlement/slope-range.ts)
described below retain wet seams and measured coverage. [Babylon rays](../../../../tests/integration/settlement/shoulder-pick.ts)
pick the displaced low face at both tiers through the real inspector; Havok
checks the near paired basin, not every far tree.

**Same viewpoint:** [archived 1.10](hillside-after.jpg) and 1.11 below.
Both near packets were recovered through World with their own locks,
then displayed by Babylon SiteView in Chromium WebGL2 (SwiftShader),
1,000 × 680, seed 356093, eye (−9, 51, −80), target (0, 10, 3), FOV 0.77.
Both submit 83,748 triangles in ten draws. The low central conifers
have visibly longer downhill skirts. Some trees on the right still
have thin stems; the bare slopes remain angular. This is not a complete
intersection proof, photographic-quality claim or mobile benchmark.

![Directional crowns over the same paired lakes](shoulder-growth.jpg)

**What if the pin is still too severe?** On the two former
[hard sink refusals](../../../../tests/integration/settlement/shoulder-guard.test.ts),
7918357 now reopens with its original terrain and tree. In 7918353 the
near leaves still intersect by 30.4 cm, so the request remains unsupported.
The assessment must match its installed contour and directional profile.
Neither archived saves nor Standard opt into this edition implicitly.

### Signed canopy CPU audit

[Two additional cold surveys](../../../../tests/integration/settlement/shoulder-cost.test.ts)
follow a river outlet 91,037 stations away and check nine adjacent signed
pages, not the intervening map. The windows held 375 / 256 trees and
94 / 179 grass tufts. Both include a wooded bank, a grass bank and at
least one dry page with over 25 m of relief. A separate
[Landscape cover control](../../../../tests/integration/nature/ground-worker.test.ts)
checks real sedge on mixed water and tree cells. Site tufts are not a
claim of that cover protocol.

The resident [tree writer](../../../nature/builders/tree/growth/mesh.ts)
now evaluates winding without allocating two closures per triangle.
[Projection](nature.ts) consumes one set of slope derivatives at a time
and uses a single first-use table per indexed plant instead of a Map
per part. All eight facets, normal derivatives and final face checks
remain. The fingerprints of 72 page/tier/edition outputs cover positions,
normals, colours, indices and optical ranges from the original readers.

**Local CPU sample, not a gate.** Node 22.16, Linux cloud. Matched
`buildFrontierBlock` calls from two esbuild Node 22 bundles, before and
after this change, against both installed editions in the same process.
Each round rotated the four variants in balanced order. Discard four
warm-up rounds, then measure 16 process CPU deltas (user + system,
including GC) per variant divided by nine pages. Times are medians in
ms/page. Ratios are medians of matched pairs, not ratios of medians.

| Survey / tier | 1.11 before → after | After / before | Optimised 1.11 / 1.10 |
| --- | ---: | ---: | ---: |
| 906733 near | 19.28 → 17.42 | 0.905 | 1.043 |
| 906733 far | 9.44 → 8.35 | 0.868 | 0.988 |
| 2557793 near | 17.34 → 15.69 | 0.913 | 1.081 |
| 2557793 far | 7.81 → 7.71 | 0.977 | 1.081 |

Small differences, especially on the second far window, are within
run-to-run noise. No inference about worker latency, native cooking,
rendering or mobile performance follows from these measurements.
To compare the two currently installed readers locally, use
`SCENURGY_REPORT_SETTLEMENT=1 npm exec -- vitest run tests/integration/settlement/shoulder-cost.test.ts --pool=forks --maxWorkers=1 --minWorkers=1`.
This lighter repeat uses five warm-up pairs and 13 alternating pairs;
the ordinary test checks geometry without measuring time.

### Measured uphill crowns

**Optional, not the default.** The [1.10 habitat](../../specialists/site/habitat.ts)
places the same specimens as 1.9. It measures the rise within each tree's
unadapted reservation on the local ground before calling [Nature's growth
response](../../../nature/landscape/hillside.ts). The centre station, four
corners, axes and incident fan diagonals matter: a jittered trunk can be on
the lee side of a summit higher than all four corners. This does not move
a root, choose another species, consume a new random draw or alter the
shoreline. The guard is on **growth**, not on water or on site selection.

[Independent ray checks](../../../../tests/integration/settlement/slope.test.ts)
recover both catalogues through World, inspect actual indexed leaf vertices
against the delivered ground and water, and pin the previous streams. Counts
below mean trees with a vertex deeper than 5 cm, near / far, in 1.9. All
three 1.10 surveys had **zero vertex intrusions beyond 1 mm** at either tier.
They are not proofs of every triangle interior or of wind clearance.

| Cold survey | Trees | Buried before | Conifers in low / high quartile | Near triangles / bytes / draws, either lock |
| --- | ---: | ---: | ---: | ---: |
| Paired lakes, 4.25 m pitch | 257 | 87 / 66 | 36 / 57 of 64 | 83,748 / 5,226,288 / 10 |
| Lake and north outlet, 3.29 m | 382 | 81 / 68 | 50 / 72 of 95 | 123,458 / 7,626,388 / 10 |
| Lake and west outlet, 3.70 m | 359 | 29 / 25 | 20 / 27 of 89 | 116,955 / 7,289,850 / 10 |

Actual Babylon WebGL2, Chromium software rendering, 1,000 × 680. Same seed
356093 and same camera at (−9, 51, −80), target (0, 10, 3), FOV 0.77.
These are unedited outputs of the paired near packets, not gallery models.

![Before: low limbs merge into steep ground](hillside-before.jpg)
![Optional hillside growth: exposed trunks and lifted lower limbs](hillside-after.jpg)

**Visual limitation:** some stems on very steep slopes look too tall and
thin. Avoid claiming realistic cliffs. The [directional alternative](#directional-growth-on-dry-slopes) keeps
more of the low, downhill foliage on uncut dry slopes. Woody collision changes with the measured
growth; ground contacts and tree identities stay fixed. A separate near
Havok/vision probe checks six surface classes, including sight through
non-solid foliage, not native cooking of every distant tree.

**What if the outlet is far away?** The [signed test](../../../../tests/integration/settlement/slope-range.ts)
follows the two outward river ports to 5×5 windows 79,037 stations
beyond the surveyed rim (about 260 and 292 km). It does not
generate the intervening pages. Both tiers match in height and wet/dry
membership at every endpoint of every shared affine cut, including edges
split differently by their neighbours. Thirty-one transverse sections per
window vary in both width and centre. A full outer ring provides grade for
the interior 3×3; on 1.9, 50/226 and 29/330 near crowns intruded there.
None did at either 1.10 tier. Peak near transfer plus native input was
857,774 B under the unchanged 1.5 MiB ceiling. These are extended channels,
not evidence of new remote lake discovery or a mobile benchmark.

**What if a hard forest pin sits at the bottom of a one-station, 40 m
sink?** The [1.10 survey check](../../specialists/site/hillside.ts) inspects
up to 64 extreme uncut dry pockets, both tiers, and supplies a station,
tier and measured depth via `hillsideIssue`. [Counterexamples](../../../../tests/integration/settlement/slope-guard.test.ts)
fail as `Unsupported` before commit on a buried near crown and on a far-only
intrusion. Exhaustion is not a negative geometric proof. The check never
relocates a pin or suppresses a tree. It is bounded to severe retained dry
grades, not a general contact proof on cuts, survey rims or unseen pages.

Run `npm exec -- vitest run tests/integration/settlement/slope.test.ts tests/integration/settlement/slope-guard.test.ts --maxWorkers=1 --minWorkers=1`.

### Two lakes and signed root support

The [basin brief](../../../../tests/integration/player/p20-basin-input.ts)
asks for two independently constrained lakes, a connected forest of 73
stations within two pitches of the western lake, 46 scree stations and
a 19-station clearing. Seven field pins at four stations preserve a ridge,
a dry opening and strong and weak forest pressure. The director supplies
neither a species nor an object list. The remainder is chosen by the
installed Nature resident builders, not by a second scene generator.

These are [measured Standard results](../../../../tests/integration/player/p20-basin.test.ts)
after **World.Generate**, checkpoint recovery and worker transfer under
local scheduling. Vegetation is pressure, not an object count. Each cliff
facet contributes once to the steepness counts, not in proportion to its area.

| Seed | Pitch / uplift (m) | Cover | Lake stations | Spruce / fir / oak / birch | Shrubs / tufts / rocks | Gentle / steep / total land faces |
| --- | --- | --- | --- | --- | --- | --- |
| 356093 | 4.25 / 36.8 | 0.80 | 32 + 35 | 87 / 93 / 54 / 23 | 22 / 190 / 88 | 1,132 / 1,122 / 3,438 |
| 975041 | 3.73 / 31.4 | 0.59 | 32 + 28 | 60 / 58 / 118 / 59 | 10 / 222 / 72 | 1,039 / 987 / 3,222 |

Here gentle means grade below 0.12 and steep means above 1.0, measured
on the indexed ground and bank faces. Both levels resolve the same
occupants. Only near geometry supplies physical contacts.

**Uplift at exterior cuts.** The low station owns a signed quad, which
can carry a neighbour's plant. Four grid lines at −½ and *N*−½ in both
axes split those quads to meet the survey, including their extensions
past the corners. A cut gets the actual sampled height, **not** the average
of the two endpoints. Sampling a jittered tree on the original diagonal
can therefore put its collar above or below the ground by decimetres.

For new Standard worlds, [seatedSitePack 1.9](../../specialists/site/habitat.ts)
seals `rootSeat: "halves/v1"`. For each jittered resident on a cut quad the
[signed builder](frontier.ts) selects the incident half (or quarter at the
two-axis split), normalizes its XZ coordinates to [0,1] and interpolates
the three heights on the rendered diagonal. This applies to Nature trees,
shrubs, grass and rocks, not to a named species. No halo grows, no neighbour
is generated on demand by this operation and no draw is added. Unsplit
slopes still take the original diagonal and dry contour correction. Wet or
road neighbours already force roots to station centres. Catalogue 1.8 keeps
its original interpretation, including the error; an older World cannot
acquire the new seat through a camera toggle or substituted worker.

The [perimeter check](../../../../tests/integration/player/p20-basin-edges.ts)
compares 112 directed edge pairs in each World, including both half-edges
at every corner. Heights, normals and colour match exactly; the two local
Float32 coordinate frames agree within 0.01 mm. Across 16 signed pages per
World, the pre-fix hashes still match the 1.8 reader. In 1.9 only cover Y
may differ: checked topology, labels, XZ, material, tints, normals and solid
ground are unchanged. Peak transferred page plus native input was 770,626 B
against 1.5 MiB, not a GPU memory or mobile timing measurement.

The [independent contact test](../../../../tests/integration/player/p20-basin-ring.ts)
reconstructs 1,251 trunk centres per tier in the two 5×5 windows. It omits
the outermost low row and column whose support may lie outside the window.
Previously 34 collars missed by over 0.25 mm (worst: 306.3 mm). Both
new tiers stay within 0.01 mm of the actual facets; 46 roots sit on another
page. Of 67 changed or cross-owner near candidates, 61 native Havok rays
hit the expected owner within 2.1 mm of the visible collar and six correctly
report incomplete coverage inside the one-station exclusion apron. This
does not establish walkability of arbitrary steep slopes.

Run `npm exec -- vitest run tests/integration/player/p20-basin.test.ts --maxWorkers=1 --minWorkers=1`.

### Forest pressure across a river and a scree field

[This held-out brief](../../../../tests/integration/player/p20-nature-input.ts)
describes a through-river, a connected 76-station forest within three cells of
its course, 43 scree stations and a clearing of 23. The outlines overlap.
Four painted stations constrain individual fields. There are no specimen
IDs, placement lists or object counts. A patch controls **land cover**, not
one guaranteed trunk or boulder per cell.

The [player test](../../../../tests/integration/player/p20-nature.test.ts)
uses installed Standard, commits a World and reopens its checkpoint by lock.
It inspects both mesh tiers after transfer under local worker scheduling.
Every indexed plant and rock corner stays inside its station. Only near
geometry can supply native contacts. [Face probes](../../../../tests/integration/player/p20-nature-probe.ts)
compare actual Havok segments and optical readback on stems, shrub canes,
boulders, grass, crowns and bare ground. A 4 × 4 ridge cannot accommodate
43 cells: that command remains unresolved and leaves the journal unchanged.

The following counts are observations, not targets. They include one
boulder per occupied outcrop regardless of how many chips it emits.

| World seed | Pitch / relief (m) | Vegetation | Spruce / fir / oak / birch | Shrubs / grass tufts / rocks | Occupied out of 784 | Near triangles |
| --- | --- | --- | --- | --- | --- | --- |
| 737341 | 4.57 / 34.25 | 0.21 | 37 / 38 / 8 / 3 | 37 / 144 / 115 | 382 | 43,186 |
| 737341 | 4.57 / 34.25 | 0.94 | 113 / 108 / 35 / 21 | 74 / 207 / 97 | 655 | 95,329 |
| 812439 | 3.83 / 28.4 | 0.52 | 100 / 103 / 140 / 96 | 18 / 208 / 38 | 703 | 128,018 |

Changing only overall vegetation leaves elevations, rock pressure, river and
patch cells unchanged. The foreground occupancy can change at a competing
plant/rock station. The screenshots below use the recovered near mesh in the
local Chromium WebGL2 viewer, five material draws, without extra dressing.
The first two share camera (85,53,11), target (2,9,9), FOV 0.83.

![Sparse cover, alpine course](pressure-sparse.jpg)
![Same course and painted stations, stronger vegetation](pressure-dense.jpg)

The other seed uses camera (13,56,-77), target (3,10,5), FOV 0.77.

![Mixed forest in a second watershed](pressure-mixed.jpg)

These are finite local views. The step in the river remains visibly planar,
the crowns are stylised and the outer land section is exposed. Neither
full drainage simulation nor mobile performance is certified here.

### Graded cascades

Install [`cascadeSitePack`](../../specialists/site/habitat.ts) (1.6.0) in
place of `subalpineSitePack` (1.5.0) to opt into `spill/v1`. The field,
paint, resident trees and `headwaters/v2` grades are unchanged. Do not
reinterpret a saved 1.5 catalogue as 1.6, even when its river is flat.

The [hydrograph](../../site/flow.ts) spends 68% of the available head at
an eligible straight reach. The older surface spends this drop within
13% of a pitch. Its two hard rows looked like a single rectangular slab.
The new [sheet](cascade.ts) operates **after** [bank clipping](terrain-surface.ts).
Both sides read one directed frame. Local grade and relative bank height
vary the onset and share of two overlapping smooth descents across the
stream. Only interior wet vertices move vertically. Station heads, XZ
coverage, shared dry edges and the inlet and outlet stay fixed. A rim,
road, secondary wet branch or missing side rules out the whole treatment.
A clipped triangle produces at most 16 faces at either LOD. No additional
scene material, particle system, post-effect or rigid sheet is used.

[Cold checks](../../../../tests/integration/settlement/spill.test.ts)
compare both locks, live and cold output, dry material bytes, projected area,
the full oriented wet boundary, centreline and cross-channel elevations.
[Native and optical queries](../../../../tests/integration/settlement/spill-measure.ts)
hit the drawn cascade but find no walkable water. The additional survey
matrix varies both axes, pitch, height and registered bridges. A separate
river-and-cave case walks the actual narrow descent both ways.

Local Chromium WebGL2 captures use the same recorded
[brief](../../../../tests/integration/player/p20-nature-input.ts) and camera
for each pair, after commit and cold recovery. The measurements below are
for the retained near mesh, not frame-time or mobile performance claims.

| Survey | 1.5 | 1.6 |
| --- | --- | --- |
| Alpine, seed 737341, 6.60 m drop | ![Angular alpine step](spill-alpine-before.jpg) | ![Curved alpine spill](spill-alpine-after.jpg) |
| Forest, seed 812439, 6.02 m drop | ![Flat forest curtain](spill-forest-before.jpg) | ![Graded river surface](spill-forest-after.jpg) |

- Alpine: camera (15.538,9.723,15.218), target (9.14,4.576,11.425),
  FOV 0.97. 95,329 → 96,007 triangles; +86,388 bytes of typed water buffers.
- Forest: camera (−20.069,8.152,−47.186), target (−27.040,5.204,−47.875),
  FOV 0.94. 128,018 → 128,664 triangles; +82,356 bytes of typed water buffers.

The cliff faces deliberately remain steep and stylised. This is a static
interpolation of a verified hydraulic profile, not a simulation of spray,
erosion, discharge or sediment transport.

[One measured placed native lot](placed-stock.ts) reuses the installed
stock constructor with its own independently verified apron/part capture.
No artificial ground is drawn. Complete near and far outputs retain
their original optical and solid ranges under a caller-owned byte budget.
Only the [reviewed regional recipient](../../../../apps/client/composition/site/README.md#reach-an-existing-held-dwelling-from-the-owned-frontage)
may join the actual apron to an authenticated existing frontage, through
a separate verified static body and the installed World writer.

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../../previews/hd/README.md).

**House · Timber gable**

![House, Timber gable, rendered in the asset inspector](../../previews/hd/site-house.jpg)

**Assembly hall · Village hall**

![Assembly hall, Village hall, rendered in the asset inspector](../../previews/hd/site-hall.jpg)

**Lookout tower · Spired lookout**

![Lookout tower, Spired lookout, rendered in the asset inspector](../../previews/hd/site-tower.jpg)

**Canvas tent · Ochre camp tent**

![Canvas tent, Ochre camp tent, rendered in the asset inspector](../../previews/hd/site-tent.jpg)

**Market stall · Harvest stall**

![Market stall, Harvest stall, rendered in the asset inspector](../../previews/hd/site-stall.jpg)

**Landing pad · Apron markers**

![Landing pad, Apron markers, rendered in the asset inspector](../../previews/hd/site-pad.jpg)

**Tree · Broadleaf crown**

![Tree, Broadleaf crown, rendered in the asset inspector](../../previews/hd/site-tree.jpg)

**Street lamp · Caged lantern**

![Street lamp, Caged lantern, rendered in the asset inspector](../../previews/hd/site-lamp.jpg)

**Bench · Park bench**

![Bench, Park bench, rendered in the asset inspector](../../previews/hd/site-bench.jpg)

**Masonry well · Open well**

![Masonry well, Open well, rendered in the asset inspector](../../previews/hd/site-well.jpg)

**Rock outcrop · Broad outcrop**

![Rock outcrop, Broad outcrop, rendered in the asset inspector](../../previews/hd/site-rock.jpg)

**Boat · Sailing skiff**

![Boat, Sailing skiff, rendered in the asset inspector](../../previews/hd/site-boat.jpg)

**Work table · Planked worktop**

![Work table, Planked worktop, rendered in the asset inspector](../../previews/hd/site-table.jpg)

**Side chair · Carpenter’s chair**

![Side chair, Carpenter’s chair, rendered in the asset inspector](../../previews/hd/site-seat.jpg)

**Bed · Timber bedstead**

![Bed, Timber bedstead, rendered in the asset inspector](../../previews/hd/site-bed.jpg)

**Shelving unit · Joiner’s shelf**

![Shelving unit, Joiner’s shelf, rendered in the asset inspector](../../previews/hd/site-shelf.jpg)

**Open room · Timber room**

![Open room, Timber room, rendered in the asset inspector](../../previews/hd/site-room.jpg)

**Cave mouth · Wide grotto**

![Cave mouth, Wide grotto, rendered in the asset inspector](../../previews/hd/site-cave.jpg)
