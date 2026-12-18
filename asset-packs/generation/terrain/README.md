# Vector terrain

This is an observed, page-local geometry source for [Vector World](../README.md), **not**
a new World save or a request to the original site planner. The map is metric XZ, +Y up.
The caller supplies the same intersecting features and bounded halo for every job.

## Relief and water

- Authored polygons use one [signed edge walk](../core/geometry.ts) for
  both Euclidean bank distance and the half-open containment ray. The
  same 0.00000001 m edge tolerance, negative-zero boundary and signed scan
  apply to relief, soil and water. This calculation does not retain
  per-page state or alter authored coordinates. The [freshwater seam suite](../../../tests/integration/vector/freshwater-profile-seam.test.ts)
  checks near-edge classification and concurrent signed owner generation.
- A fixed 4 m absolute lattice defines support at every visual tier. A 128 m page uses
  32 × 32 cells; each cell shares its high-X/low-Z to low-X/high-Z diagonal with
  `groundAt`. Heights are rounded to Float32 **before** interpolation. One stencil sample
  outside the page on every side prevents normal seams. Final positions are local to page min.
- Smooth signed noise, independent domain warps, high-frequency subsidiary ridges and low
  valleys are keyed to world coordinates. Mountain and field polygons modify the elevation
  field independently of tree cover. Dry town and surface-road centres grade at +5 m
  before an opted-in additive urban hill. Natural feathering happens outside the parcel
  and beyond the full road width plus shoulders.
- [Local relief masks](relief-context.ts) are explicit `role: context` or `role: district` polygons with
  their own `urbanRelief` value (0 is a real flat override). A saved District that
  explicitly requested relief now applies it; the editor previously accepted but
  the terrain ignored that value. Maps without an explicit District value do not change.
  These masks must fit entirely inside one authored modern city or settlement, including
  their edges. They never promote an
  inferred town, re-zone land or change a river. Set a local `density` for low-rise terrain,
  or inherit the more general mask, host and map. Strength is unchanged up to 0.47 density,
  fades to zero by 0.58, and still vanishes in the major-road and shore protection bands.
- A mask replaces only the additive hill signal and blends over 88 m **inward**. Priority
  applies broad to narrow at equal rank, including nested zeroes. Conflicting equal-rank
  overlaps that are not nested leave the legacy height. Wet sign, road station fit, 4 m
  owner lattice and exact lot bearing all continue to come from the same surface. No
  opt-in mask means no extra terrain probes. A short or steep lot is still refused by
  [the foundation survey](../urban/terrace.ts).
  [Checks](../../../tests/integration/vector/urban-context-relief.test.ts) reproduce a
  mixed hillside, verify the unmodified surroundings, both region policies, grade,
  bearing, protected water and signed seams. [District relief checks](../../../tests/integration/vector/district-relief.test.ts)
  cover authored Districts, zeros, conflicting/nested Contexts and native support.
- An explicitly drawn zero refuses **optional massif shoulder fill** at every
  lattice knot whose incident terrain triangles could enter the mask. The largest
  required guard is one 4 m diagonal, including when a hand-drawn boundary lies
  between knots. A mask that crosses the city boundary may only withhold
  fill inside the already admitted city/massif overlap, never grant new
  terrain or zoning. The spill exception belongs to Context only; a District
  must first fit entirely inside its authored host, even for zero. A higher-ranked
  admitted positive patch reopens only its complete support triangles. Base relief
  admission and the 88 m grading blend
  stay unchanged. [Physical boundary checks](../../../tests/integration/vector/inland-zero-envelope.test.ts)
  verify exact driver-ground contact across an owner seam.
- A lake uses its polygon, a river its line swept by half the **full** width in metres
  (default 18, minimum 8). Negative signed distance is water. The bank is affine within
  6 m of shore, wider than one lattice diagonal. A wet/dry face therefore shares its
  height-zero contour with the interpolated wet field. `waterAt` returns zero when wet
  and undefined when dry; `wetDistance` is positive on land and +Infinity without sources.
  This is a still-water stage and sampled bed, not fluid dynamics or survey-accurate
  sub-grid shore geometry. Narrow sub-cell details of a polygon can be smoothed.
- Only the wetted polygon of each triangle is emitted. Ground, deposited sediment, rock,
  high snow and vegetation pigments are linear multipliers; lighting and reflections belong
  to the observer. Typed buffers are new per page, with no detached module cache.
- A job touches the nearby authored/derived edges, not the area inside their bounding boxes.
  The maximum uncut soil is 2,048 triangles. Each wet face yields at most two water triangles.
  Work is linear in page knots × active feature edges before broad-phase pruning.

Unengineered, explicitly drawn freshwater margins in modern Russian regions can show open sand and gravel bars or darker organic silts. The visible dry width varies along a shoreline with the inherited substrate, wetness, rock and adjacent forest; a wet margin need not trace the entire lake with one colour. This changes native ground albedo only. It adds no draw, collision surface or art texture and never extends a river, moves a lake vertex or regrades a bank. Saltwater, developed riverfront works, field/road shoulders and winter retain their existing finish. [Freshwater deposit checks](../../../tests/integration/vector/russian-fresh-deposit.test.ts) compare real native/horizon output, local regional overrides and two map seeds.

For a compact dry modern Russian town/settlement without a separately drawn mountain, an explicit `urbanRelief` request on the town, a contained District or a Context mask also permits restoring the low hills suppressed by the grade. Only unleased ground in the low-density inner fringe qualifies; a secondary solver fills from the real natural ground signal, not invented height noise. It retains the existing shared owner/collider/horizon sampler and road/parcel setbacks. No request, a locally authored zero, service/industrial use, American style and uncertain/unsupported occupancies keep the existing surface. [Rolling-fringe checks](../../../tests/integration/vector/russian-rolling-fringe.test.ts) verify two seeds, exact signed owner boundaries and actual driver ground rather than the shape function alone. [District and Context parity](../../../tests/integration/vector/district-rolling-outskirts.test.ts) checks the dry transition, protected street, adjacent ground, water veto and actual terrain vertices.

A distant lake or river no longer disables that opt-in for a separate inland city on the
same drawing. The lowland survey conservatively rejects a city when a freshwater
envelope intersects its bounding box plus a 96 m bank margin. The existing
per-station water, road, and lot checks still apply in the detached dry host.
Same-city water, mountains with freshwater, authored zeroes and unsupported
works keep the existing behavior. This is not a new default hill, and the
same shared surface feeds far ground as well as the driving sampler.
[Freshwater isolation checks](../../../tests/integration/vector/russian-fresh-basin-isolation.test.ts)
compare actual terrain contacts and occupied lots in a two-town drawing.

Run `npm exec -- vitest run tests/integration/vector-terrain.test.ts`. The checks read
the actual indexed surfaces at signed boundaries and independently interpolate random
interiors, including an oblique river meeting a lake and a road that must not dam it.
This slice alone is neither a camera/render validation nor a playable traversal claim.

## Entering the ground

A point with role `cave` denotes the **start** of the open approach. The optional
yaw rotates +Z towards +X in radians; the exact XZ origin is not moved to the
nearest grid point. A cave polygon asks for one placement of the whole portal and
chamber in it. Each placement has at most 64 geometric trials. Authored points
precede areas; synthetic cave regions are optional. Obstructed fixed portals return
a source-specific conflict. An exhausted area search is a budget failure, not
evidence of mathematical impossibility.

The physical leaf is Nature's [graded gallery](../../nature/landscape/caves/README.md).
The supported envelope is **16 m wide × 40 m long**. Height is the provider's vault,
not an authored height. The 16 m launch descends 4.7 m, then the buried 24 m drops
a further 1.1 m. The dry collar starts at +7 m or above. The generator reserves the
whole support prism, checks roads, water, pins and other excavations, removes
soil inside the outer rim and zips its actual lattice vertices to the arch, ramp and
shoulders. The extra rock above the chamber remains; this is one blind gallery,
not a route between separate maps. One shared physical tessellation across display
tiers avoids mismatched seam topology inside the tunnel.

Interior and rim triangles clip into each page that receives them. Local position,
normal and color streams retain per-range **collar, approach, arch, vault, floor and
endwall** attribution. `groundAt` reports the apron/walking strip across the cut,
then the upper land above the buried section. For an underground query, inspect
the actual multi-surface triangles instead of treating a height field as a volume.
Each cave contribution carries its world-space `x`, `y`, `z` and `yaw` in params.

The focused test joins separately generated pages west/east of zero at different
visual tiers. It cancels opposite half-edges, shoots 477 vertical probes across
three travel lanes, and checks low and eye-height rays along both inclines, with
the forward rays hitting the 40 m terminal wall. It separately checks 120 rotated
sub-grid anchors and explicit wet/road conflicts. This is geometric evidence, not
an assertion about simulated character movement or collision response.

## Vegetation

Two world-space strata (8 m for trees, 6 m for ground cover) jitter within
their own cells. The same stand survives page reordering and display-tier
changes; a lower density thins it instead of shuffling unrelated plants.
Elevation, measured slope, shore distance, moisture, neighbouring forest and
field masks determine which sites survive. Roads, city footprints, water,
cave access and prior reservations exclude conflicting sites. Set local
`density: 0` to clear spontaneous cover. An explicit `warmth` is passed to the
native provider without baking climate into the planting lattice.

One page samples at most a 20 m halo for neighbouring canopies. Ownership is
half-open at the root. A nearby crown entering the page requests the owner's
page instead of duplicating its tree. Native meshes keep their soil anchor
rather than being lifted until their lowest root tip touches the ground.
Within one climate, the seed palette shares up to four canopy and two each of
grass, rock, flower and shrub templates per visual tier. Rotation and placement
remain per occurrence. Reservations protect pre-existing structures; this is
not a crown-intersection prohibition or a simulated forest growth model.

Run `npm exec -- vitest run tests/integration/vector/vegetation.test.ts`.
These checks use the package entry, real Nature geometry and actual transfer
buffers. They compare signed neighbours, clipped wet channels, multiple tiers
and a dense forest packet after transferring its buffers. This bounds the
tested fixture, not renderer throughput or a phone memory budget.

## Shoreline shade at the native window edge

A detailed coastal owner may supply parasols, seats, rental booths and a
promenade. The distant survey keeps only the accepted parasol groups in
the existing Skyline draw, on the same strand positions, terrain datum
and native IDs. It keeps the hood and post, not the chair or cloth gores.
The window removes the entire group once a native owner or a clipped
neighbour supplies the object. This avoids disappearance at the handoff;
it does not cross-fade geometry, lighting or shadows.

At most 24 canopies (not 24 groups) fit each signed page. At saturation
the survey visits 32 m cells in rounds so one cluster cannot take every
slot. An otherwise empty Skyline gains no separate draw. The
[coastal transition test](../../../tests/integration/vector/shore-horizon.test.ts)
checks the Beachfront preset and an irregular held-out cove, including a
native overhang across X=0, reversed requests and a quiet district. The
individual measured additions are under 24 KiB; the packet limits are
unchanged. The survey does not add far loungers, terraces, lifeguard
towers or street fittings.

## Long-range and edge cases

The public entry creates one lazy `prepareExcavations(map, featuresFor)`
per immutable revision and supplies it to every `surfaceFor` call. Filters
and blockers are queried at the candidate's own signed address. Authored
sites compete before local inferred ones, and only active source issues are
surfaced. The reference test crosses a border after a wet rejection more
than 300 km away within the same 640 × 640 km polygon. No page enumeration
or page-order dependency is needed. A separate crown-edge test uses an
isolated test provider to distinguish a branch crossing a page corner from
an empty visual bounding-box corner, with no in-page vertices in either.

## Visible ground and stone

The entrance now uses the graded provider's real lip profile and a broken
crest, with an unchanged dry walking strip. Both the top-height query and
renderer consume one indexed angular stitch to the outer land ring. The
slope follows the passage axis; the square cut only controls which lattice
faces to retire, never the final soil height or colour. A warped sediment
stock uses a 128² repeating sheet shared by the natural surface, collar and
approach. One additional bank draw at the entrance continues its normals,
colour and UV phase exactly. Rock gets a 256² mineral stock with a
cylindrical coordinate along the vault, frontal coordinates at the cut
walls, and non-periodic variation in the underground frame. Both request native HD grain. No direct, indirect or
ambient lighting is encoded in either. Warm clay yards or neutral mineral
hardscape follow settlement type and period without changing the bearing
plane or flattening a wet channel. Tests check the actual physical cover,
the queried crest, pigment variance, native material bytes after a real
transfer and the unchanged apron across era controls.

### Share one measured soil image per native owner

The native land draw can carry the same 128² soil image as several strips
of public paving. The [aggregate handoff](aggregate.ts) checks successful
native paving for both producer provenance and exact sampled RGBA bytes.
It also checks wrap, dimensions, coverage, emission and grain; a graded
lawn, lush lawn stock, rock, custom map or altered transparent material
keeps its own texture. Only the image array is shared with the fresh,
page-local ground draw. Each strip keeps its UVs, material, geometry and
contact; neither the worker master nor a cached stock template becomes its
transfer buffer. The receiving renderer's existing identity cache can
then use one mipmapped RawTexture. No global or cross-page texture pool.

On the exact `4faac2e` native census (Capital, Metropolitan Arena,
River Park, winter, panel estates, mixed Western district and Garden Fair;
16 signed owner demands × three LODs), all 48 decoded metadata/geometry/
pixel fingerprints were identical. Twenty-four demands dropped one
65,536-byte transferred buffer each, 65,560 bytes including its counted
view; the other 24, including all Far demands, had unchanged packet charge.
The [soil stock gate](../../../tests/integration/vector/terrain-soil-stock.test.ts)
actually posts a transfer-list packet and verifies independent owners,
then submits the representative Mid land-and-lawn pair via the Babylon installer:
one fewer texture and 87,380 fewer charged mip bytes, two draws unchanged.
This is transfer and upload accounting, not an FPS or GPU VRAM benchmark.
Run `npm exec -- vitest run tests/integration/vector/terrain-soil-stock.test.ts`.

### Native surface to distant survey

Survey sectors and the coarse apron omit the UV payload and 128² soil
bitmap. They now use the mean RGB of **only the omitted aggregate** as
their material tint, not white. This is a per-worker, per-stock constant,
computed on first use from the immutable byte source in [aggregate](aggregate.ts).
The [viewer](../../../apps/client/generation/materials.ts) samples a
gamma-tagged texture in ordinary RGBA8 storage: filtering precedes the
shader's linear conversion. The fallback material colour goes through an
equivalent conversion once before multiplying the unmodified linear vertex
colours. Alpine ice, warm river sediment, grass and hardscape therefore
retain their distinct local pigments. This approximates the coarsest mip;
it does not replace detailed texture, grain or dynamic shadowing at distance.

Run `npm exec -- vitest run tests/integration/vector-terrain.test.ts tests/integration/vector/horizon.test.ts`
for the albedo and shared-lattice gates. Water is a separate material.
This correction does not change tree proxies or remove geometric LOD jumps.

In a Chromium 134 / SwiftShader check on Metropolis 321 (HD, extent 1,
geometry 2, horizon 5, Aerial from page −1:0, fourth buffered Shift+D
handoff), both 900 × 409 copies were at (1280, 243.9462, −247.7), page
9:−2, 631,057 triangles. On this frame the seam crosses rows 206…345
at x = round(800 − 0.094 y), measured from the top left. Averaging RGB
at offsets 2, 3 and 4 pixels on each side, then taking the absolute
difference per row, median channel steps in 8-bit display values fell
from (20.67, 22, 14) to (2, 1.67, 1); p95 fell from (25.33, 26.33, 17.33)
to (6, 5, 3). This measures one grass seam; the integration test also
checks the colour-space contract on generated snow and riverbank samples.

## CLI check: can this lake be represented?

Run `npm exec -- vitest run tests/integration/vector-terrain.test.ts -t 'accountable small water bodies'`.
The 4 m support lattice is common to all LODs. A pond needs a **strictly
interior** sample on that lattice to produce any submerged ground. A
2 m square spanning 65…67 m along both coordinates cannot, whereas the
same square shifted to 67…69 m in each direction can. The generator does
not move, enlarge or reject an outline simply because it is narrow. It
tests crossing intervals of the actual polygon and excludes horizontal
edges and isolated tangencies. If no such point exists after all candidate
rows, the page reports `unsupported` with the lake ID; if a larger search
is inconclusive after 64 rows, it reports `budget`. Only pages crossed by
the source region carry these issues. Another overlapping water feature
cannot mask a missing pond. Smaller shoreline features can still be smoothed;
this is a representability check, not a guarantee of surveyed area fidelity.

## Marine envelope, physical islands and sand

Author an exterior `sea` and one or more **`land` polygons**. A land polygon
restores the actual dry relief, not an urban district. Draw mountains, forest,
farmland (`field`), towns and roads separately. A `land` perimeter alone never
adds urbanity, street grading or resort furniture. An inset town can activate a
nearby real coast; a distant wilderness beach stays undeveloped. Outside the
marine envelope, a land ring has no grading effect.

Drawing a `city` or `settlement` directly on the sea is also valid. Every
authored land or town ring adds to the dry union, independent of source order.
A marina, pond or river can still cross it. Signed metres in
[fields.ts](fields.ts) compose as
`fill=min(land,city,settlement); marine=max(sea,-fill); wet=min(marine,lake,river)`.
Districts, inferred towns, road corridors and the [graded fringe](../core/fringe.ts)
never create land. Optional context density controls activity, not whether the
surveyed land exists. A road between islands is a bridge demand, not fill.

The inner strand eases onto a dry terrace (+1 m) at 10–20 m inland. The beach meets the normal +5 m datum at 28 m, inside the
32 m placement allowance. [Terrain sampling](surface.ts) blends wet sediment into
warm quartz, rejects ordinary forest cover in the wash zone and tints marine
vertices by [effective optical depth](water.ts). A brighter quartz pocket,
short wash below a headland and muted, protected channel all use the same
clipped sheet. Return depends on the wet bed, its sampled normal and the
same exposure fractions that drive the dry shore. In maps with a sea, the
lake basin and river mouth retain a freshwater palette without marine foam;
a river plume gradually yields to saltwater offshore. The existing vertex
alpha channel keeps seawater and the wet lip at 0.86 and smoothly obscures
the substrate between depths of 0.85 and 5.5 metres in freshwater. This
keeps a distant untextured bed from showing through a deep lake.

### Water optics follow the authored source

The [coastal water survey](coastal-water.ts) selects optical stock from
the canonical drawing, not the list of features inside a worker's page
halo. A freshwater source within the local 160 m coastal survey, or
physically linked by another freshwater source to that group, keeps the
established coastal-basin finish over its full outline. An authored island
which completely separates a basin from its shore by more than that range
can certify it as inland; ambiguous overlapping fills preserve coastal
appearance. Segment distances and source envelopes provide this
classification without subdividing a long river or scanning an area
one lattice cell at a time. Inferred water cannot change the membership
of a literal source. True marine/intertidal samples keep the existing
salinity, foam and depth laws as well as their light-responsive renderer.

Disjoint inland sources use the original basin stock even in a map
containing an unrelated sea. A genuinely mixed owner keeps the same
clipped triangles, positions and normals; only the index lists divide by
finish. Both groups share the position/normal transfer buffers. A pure
basin or coastal owner still has one draw. Inland, no-sea basins still
need no RGBA. A connected river may keep coastal depth pigment beyond
the local sea halo, but its salt contribution there is exactly zero.
The classification never creates or extends water, changes a level or
collision, or grants new shoreline occupation.

The [signed optical-profile gate](../../../tests/integration/vector/freshwater-profile-seam.test.ts)
checks a river and lake on either side of the same signed owner border,
all three native LODs, both horizon sectors, an attached inland tributary
and a real mixed owner. Before the fix a sea more than 459 m away changed
the material and raised opacity from 0.860 to 0.998 across 17/18 identical
seam stations. On exact `b612873`, the native Beachfront, Causeway,
River Town, and enclosed coastal-mixed controls were byte-identical across
32 owner/tier demands. Four genuinely mixed demands had the exact original
face set and one added index buffer/material group (+342 packet bytes each);
they still share one position/normal transfer allocation. These
marine/intertidal, physical support and transfer measurements are separate
from a rendered screenshot.

Beyond the inner 4 m zipper, short optical bands fade rather than stretching
over a 64 m apron cell. Once fully filtered (36 m outside the populated
square), a clipped edge reuses its endpoint bank samples instead of running
another 24 m continental exposure stencil. The contour and bed vertices are
unchanged. No new material, texture or geometry buffers. The
[marine finish](../../../apps/client/generation/sea.ts) evaluates wind bands in
the native PBR pass. Each completes an integer number of cycles per rebased
128 m page; grazing angles pick up sky, and the high tier adds shorter ripples.
This is animated optical roughness and wash, not ocean dynamics, ray-traced
reflections or physical tides. Without derivatives the depth colours remain.

The same signed 4 m support grid as inland waters applies; very narrow islands
or coves can be smoothed out, and the outer 64 m apron is a visual proxy. The
surface itself has no detachable props or damage behavior. Run
`npm exec -- vitest run tests/integration/vector-terrain.test.ts -t 'Marine contours'`
for wet/dry probes, literal and inferred polygons, crossing rivers, submerged
cave rejection, and actual colour/height seams at the signed origin.
[Water column tests](../../../tests/integration/vector/water-column.test.ts)
also cover a fractional bank, signed horizon and apron seam and a packet budget.

### Inhabited coastline

[Shore stations](beach.ts) use the local signed-distance gradient, not a preset
name or a fixed map orientation. The swash stays clear. On the dry band, 8–17 m inland,
[editable shade, sports, lookout and rental bays](../../streetscape/beach/README.md)
follow the length of real shoreline edges. Each stretch alternates a
families’ arc at a watch post, a rental pavilion with boards, a cross-shore
volleyball net with spectators' shade at either end, staggered shade gardens,
and a quiet bay. The plan may be mirrored or thinned; the waterline is
always walkable. Lookouts compete across a longer radius. The 3.11 m
[walk and cycle route](promenade.ts) clips the **same terrain triangles** at
17.95–21.06 m so a diagonal shore meets the next signed page exactly. It stops
at prior claims and unsafe approaches; it does not route around obstacles.
Warm coasts add a wind-bent canopy farther up the bank: palm crowns at
25.8–39 m and open broadleaf windbreaks at 39–66 m. The five nursery forms
are reused across individual sites to limit the number of leaf atlases.
Horizon and native surveys share their addresses and tree controls.

Density zero, medieval context, reserved land, freshwater and wild shores
do not get a modern beach installation. Urban detail zero keeps a developed
walk but removes optional equipment. Raising detail progressively admits
more candidates before local clearance tests. Palm nursery stock requires
warmth ≥ 0.65. A shoreline is not a continuous wall of rentable equipment.


The [verge field](meadow.ts) varies both sod colour and the probability
of small clumps rooted between reservations. The dry landward shoulder
can grow straw, broad grasses and shrubs but the clear surf and walk cannot.
Snow reduces exposed grass and flowers monotonically. A fully covered
site has no terrain-generated grass geometry. This never replaces authored
planting inside a building plot.

### Dune crossings and short strokes

The [station pass](shore.ts) simplifies collinear drawing samples at admission
precision **for siting only**. On short curved reaches the spacing clock
carries across consecutive edges. The signed field, water, sand and contour
still use the unmodified polygon. Each legal [access spur](access.ts) runs
diagonally up the crest, flares into a viewing area, and can continue to
a nearby street apron if the whole intervening strip stays clear. A reservation
or an estuary takes precedence. Path shoulders and beach palms share this
survey; the bands are clipped on actual terrain faces in the same paving
batch. This is a walking surface, not an added motor road or a route solver.

Only a [trimmed public sidewalk](../urban/sidewalk.ts), never an
anonymous reservation or road centreline, can receive the upper end of a
dune crossing. Both corners must reach a straight and level strip, away
from a junction, tram track, ramp, deck, private lease or blocked bank.
The complete public path has priority over *optional* subdivisions, not
over authored sites. Horizon and native parcels use the same easement
before splitting the street frontage. The horizon suppresses palms at
its address but does not issue a second copy of the full paving.
The native [paving pass](promenade.ts) cuts the approach on the exact
skew outside edge, blending the last 5.5 m up to the sidewalk surface
without painting the carriageway. The geometry and clearance checks are
in [shore-stitch](../../../tests/integration/vector/shore-stitch.test.ts).

A bay can have a one-sided lookout, a broad paired terrace, or
a shorter tapered garden. The signed walk spine does not move when
the shoulders change. [Fittings](lookout.ts) resolve native street
assets on the flat plateau only: seaward benches, low planted backs,
lighting and bins. Validate actual extents over all LODs and omit any
fitting that would narrow the 2.54 m clear crossing or occupy a private
claim. See [owner and geometry tests](../../../tests/integration/vector/shore-seat.test.ts).

A small island needs an interior sample of the common 4 m grid. The same
bounded witness check as for ponds reports missing islands instead of silently
making tiny polygons disappear. Run
`npm exec -- vitest run tests/integration/vector/island.test.ts` to compare
the actual land and water meshes on one transect from sea across a mountain
shore and through an inland lake.

### Headland, channel and surf profiles

The outer sea and every authored island remain literal. A shared 24 m
absolute stencil measures lateral curvature near the projected waterline,
the opposite bank across three 76 m / 154 m fetch rays and forest/mountain ownership.
Exposed open strands favour quartz; constricted channels retain wet earth
and marsh pigment; projecting capes and mountains expose mineral banks.
These are geographic proxies, **not** a fluid solver. A whole unsuitable
station is rejected before siting a beach or its ramp. A quay can still
continue over a different substrate. Only undeveloped dry capes beyond
the contact band and away from road approaches get a raised rock shelf.
Neither the water mask nor the original ±6 m tidal grade is displaced.
See [contour probes](../../../tests/integration/vector/littoral.test.ts).
Visual references: [NPS on headlands and pocket beaches](https://www.nps.gov/articles/rocky-coast-landforms.htm)
and [NOAA on vegetated bay edges](https://oceanservice.noaa.gov/facts/living-shoreline.html).
The sampling distances above are game-scale choices, not survey standards.

### Farmland and rural access

An authored `field` is naturally open meadow unless the local context opts
into `cultivation` (0–1). Soil and shelterbelts share warped metric parcel
coordinates. The effect fades on steep slopes, at water and forest edges, on
roads and near settlements. A density of zero still excludes voluntary trees.
Planting a field does not create lots. The Sierra example separately requests
two existing industrial stores and two homes via plain editable object pins.
A short facing ray from a declared door plane may connect the gate to a
nearby ground-level road. The two surface meshes at a page seam follow
the same original triangles. Another road, a blocked pad, a stream, excessive
slope or a wrong-way door rejects the whole optional gravel connection.
It is a surface finish: it neither opens a new public traffic route nor
changes the existing road, vehicle controller or building collision.

The outer survey retains a single indexable terrain mesh. In opted-in dry
crop zones the dry samples step down from 64 to 32 m and to 16 m near the
inside of that coarse apron. Shared endpoint rates join neighbouring cells.
The ordinary 4 m perimeter always wins on contact with resident pages. See
[actual yards](../../../tests/integration/vector/cultivation.test.ts) and
[worst-case field apron](../../../tests/integration/vector/crop-apron.test.ts).


### Natural plant cover

`plantCover` in [0, 1] applies to natural, unpinned plant roots inside
`forest` or `field`. Omit it to follow the effective density, including
legacy density-zero clearings. Set it explicitly to zero to omit those
plants, including grass and shrub tufts from the optional natural verge
fallback, not their underlying soil or rock outcrops. Reserve membership is
evaluated for each actual tuft root, so a group at a drawn boundary cannot
replant the bare side. A reserve can combine
`density: 0` with `plantCover: 0.34` without admitting residential infill.
No new role, town grade or hardscape follows from this setting. Existing
terrain, water and reservation checks still apply. The same crown stream
feeds nearby pages and distant silhouettes. Optional verge furniture and
authored objects use their own controls.

#### Explicit open fields inside an occupied city

An intentionally planted Editor Field (`plantCover > 0`) with effective
`density: 0` keeps its development and geometry cleared. On dry, uncultivated
urban soil it now blends native grassy/straw albedo inward from the signed
outline instead of inheriting featureless town aggregate. It does not add
individual plants or make an empty plot into a public venue. Leaving cover
omitted, even if a positive value is inherited from the map, does not declare
a new Field finish. An explicit local zero, including a nested Context, leaves
the original soil, and cultivated ground, water, carriageways, sidewalks and
accepted hard placements stay on their own surfaces. The layer runs below
the existing snow, bank, stone and approved park finishes.

Native bits other than the terrain's pigment are unchanged. An affected
flat Horizon owner uses the existing 16 m display-only interior grid
(+48 vertices, +96 triangles and 2,496 bytes), while keeping every original
4 m boundary knot. Owners outside the opted-in colour and the coarse
landscape apron remain unchanged. [Native Editor checks](../../../tests/integration/vector/editor-authored-field-soil.test.ts)
use two real example cities and signed native/Horizon seams, including a lake,
a street, a paved pin and an explicit nested clearing.

### Inter-block groves

Modern Russian residential gaps use the ordinary signed planting stream, not
a special overlay in one preset. Two reusable tree forms share seeded soil
belts with the short grasses and scrub. Central hardscape is less eligible;
industrial zones, fields and reservations are not planting grants. All three native
tiers and the skyline use the same measured crown and a 20 cm buffer to
public ways, gardens and leases. Winter keeps stems in place while leaf-off
removes the foliage. Deep snow and winter suppress the new ground cover.

### Fringe stems

Summer foliage in modern Russian regions spends part of the existing verge
grass budget on narrow, rooted shoots. The tips lean radially away from the
centre and twist on a second axis. Mid reuses the leading stems of the Near
cluster. Atlas tiles 2–3 contain individual twig cutouts, not a thicket per
plane. Summer and default regional forms share their own immutable swatches;
a mixed page can own both. The stock uses the existing cutout pass; IDs,
signed safety clearances, snow/leaf-off exclusions and Far omission remain.

## Russian winter land cover: deposited snow

The regional winter pass adds physical silhouette, not a second base terrain
or a white covering on the road. It reads the established winter ground,
cleared carriageways and canopy/roof settings. `snow` is the deposited amount;
`winter` still means leaf-off and can be set independently. A higher-priority
local `snow:0` keeps a thawed district, path apron or bank clear without
changing the map's winter stock.

- Plowed heaps follow a settled, straight **footway's actual side**. Empty
  sides, elevated decks, ramps, tram alignment, junction tails and active
  driveway openings receive none. Width, height, grit and spacing vary; the
  meshes start outside the full native pavement and outside other claims.
- The second formation is wind-shaped cover on dry commons and inland river
  terraces. Its rounded lobes and softer colour do not run out into shallow
  stage or across a protected/wet bank. Both shapes use a complete oriented
  terrain-bearing rectangle and fixed wet/season survey at both observer levels.
- Terrain, roofs, active paths and boat-water boundaries keep their positions
  and colliders. Snow's 45 mm buried lip is ornamental, not a new walkable
  plane. The renderer lights the mesh's actual normals and neutral procedural
  pigment. This layer does not change route geometry or travel.
- Caps: 12 plowed and 8 wind piles in at most two batches per page; at most
  3,840 Near or 960 Mid triangles, no Far geometry, no standalone texture atlas.
  At page borders the unbroken ordinary seasonal blanket remains.
  River Town (23041, page 2,0): 4 plowed + 3 wind, 896 Near / 224 Mid triangles.
  `tests/integration/vector/russian-snow-deposition.test.ts` also covers a
  separate mixed city, leaf-off with bare ground, an authored local thaw, the
  active river, unchanged structural roofs and pavement, and collision checks.

## Turf edge contact in public planting strips

The outside of an unserved Russian filling court can border natural land even
without an authored crossing. Its original lawn remains in the middle and at
the drive; only the outer metre blends into sampled soil, with a slight seeded
variation in transition width. A bounded pigment map samples the existing
mowing stock inside the strip (64/16/4 KiB per lawn at Near/Mid/Far). A planted
promenade preserves its original texture and turf crown; only its
already-lowered heel adopts the neighbouring pigment. The drive, through
walk, retained terrain, plant sockets, routes, normals and contact
triangles are unchanged. This is not a removal of legitimate bearing
geometry. [Native colour and contact checks](../../../tests/integration/vector/russian-turf-contact-tint.test.ts)
compare the actual indexed stock, interior, path and exterior at each LOD.

## Small retaining courses in graded private gardens

[Retained private foundations](../urban/retained-foundation.ts) preserve the
existing low-rise terrain survey, street axis, receiving path and all front
garden strips. A wide rear lawn was previously one raised rectangle even
when only the house and a table needed a level surface. The native terrain
already exists below it; this pass uncovers that original, sloping soil
rather than inventing a second ground height. Flat plans and ambiguous
native stock retain the ordinary yard.

A signable candidate uses the actual indexed house foundation, wing slab
and porch deck after the asset has fitted its lot. Roof eaves, lamps and
windows do not define its support envelope. A physically installed table
gets its own small bearing course, measured against one fixed Mid supplier
projection across observer levels. Each footing is at the original door
datum with its toe 125 mm below the lowest native triangle it covers. More
than 1.55 m of exposed rise, unstable water contact, excessive retained
area and a partially occupied envelope leave the entire old deck intact.
The native terrain is still the navigable surface outside the small courses.
Existing fruit trees and visible grass read that same native soil where the
old paving has gone. Traffic, front curbs, entrances and legal plot bounds
keep their existing semantics and mesh bytes.

The extra footing uses 12 triangles; an installed table may add a second
12-triangle course, replacing the single old rear grass box. There are no
new textures, loops over empty city area or additional plots. Same-camera
proofs should be judged by reduced full-width yard walls, not by implying
that every previous curb step has been fixed. Across the measured restored
sites approximately 57–65% of the former rear fill in Kama and 64–73% in the
Western quarter is original soil again. The existing Western right-of-way
seam requires an independent road fix; this pass leaves its geometry exactly
unchanged.

The focused `tests/integration/vector/urban-retained-foundations.test.ts`
checks both authored layouts, old walk/soil contacts in the actual game
surface grid, table/house support, planted roots, fixed Near/Far footprints
and an explicit flat override using the same editable map parameter.

### Graded groves and soil contacts

Urban relief changes elevations, not whether an existing dry, unused grove can
grow. Retain the same world-addressed canopy and understorey invitations in
modern Russian districts. Only on the relief branch, confirm that a real
bearing patch fits: the upright tree's collar seats on the lowest continuous
ground beneath it, and each tuft retains the shared contour grade while its
entire root plane is checked against the native terrain triangles. A steep or
unsupported patch remains bare rather than floating. Far trees share the same
socket; the bounded Far grove projection below uses the same bearing. No road, parcel, water, planting,
season or cultivation permission is created by the relief slider.

Try the South-lanes and Upper-yard-pocket in **Russian city · River town**
(seed 23041). An authored Context covering the same existing neighbourhood,
with its existing density and a nonzero Urban relief, retains the eligible
plants; an explicit 0 keeps the original ungraded stock. **Kama hillside
gardens** uses its existing relief without an extra context. **Western
hillside quarter** remains a separate meadow habitat, not another dense grove.

### Managed meadows and sheltered grass

A dry modern Russian suburban meadow can have a short cut margin and feathered
pockets of uncut grass. The short stock keeps a subset of the same seed-grown
fans (96 Near and 32 Mid triangles) and shortens their tips, not their buried
roots. In a grove, tall seed heads group in sheltered, gently sloped pockets
using the existing high stock, while short grass remains in the breaks. A broad
42 m world-space noise field and a 13 m edge field avoid choosing independently
at each root and do not change when the page is streamed or the camera moves.

This choice sits after the original footprint, reservations, water and bearing
checks. It never places a new clump or changes its address, terrain grade,
collision or the fine native blade admission. Work ground, wet margins,
winter and zero cover keep their prior behaviour. The bounded stock adds at
most one reusable template per grade band; a change to an existing high form
costs at most 28 more triangles Near or 20 Mid per clump. Managed meadow
stock remains Near/Mid only; see the separate native Far woodland rule below.

The editable Western hillside quarter and River Town South-lanes validate
two different silhouettes in both native tiers on actual dry land. The
[grass habitat test](../../../tests/integration/vector/russian-grass-habitats.test.ts)
checks physical height, Near and Mid placement identity, real surface
contact, packet limits, a sparse Far woodland subset and dormant and zero-cover controls.

### Dry verges outside drawn work land

A drawn Russian industrial or service contour can change an existing,
unreserved dry verge (10–46 m beyond its actual boundary) to broken,
low stubble or pockets of taller leaning seed heads. It reuses the
ordinary signed root, slope and leaf swatch, leaving open soil between
plants rather than adding a second scattering pass. A local work-use
override, water, road, existing reservations, managed lawns, groves,
winter, zero cover or Far projection keep their original behavior.
An authored medieval area vetoes a modern dry-verge variant only where it
intersects the plant's existing reserved footprint. A distant medieval
district does not change the modern verge's shape, and a thin protected
overlap keeps the original plant even when its root remains outside.

### Outer-town grass: occupied frontages, rough seed margins and damp pockets

The open modern Russian fringe reuses already admitted native grass and scrub roots, not another scatter layer. Where an actual road and occupied frontage coincide, irregular short-cut grass and low scrub take the place of rougher growth. Out in the verge, signed fresh-bank distance, local wetness and a two-scale continuous exposure field select thin, open stubble, ordinary unspecialized clumps, or fuller tall sprays. The two stock sizes differ in actual height and fan count, not just colour. No extra root, atlas, canopy or Far instance is authorized. An authored planting veto, winter, water, work/historic footprint, private reservation, access cut, established service-edge stock or unsupported grade keeps precedence. Existing paths, protection, collision, interactive vegetation and lighting are unchanged.

[Outer-verge native tests](../../../tests/integration/vector/russian-outer-verge.test.ts) compare original signed positions under independently authored dry/wet weather; inspect root contacts and mesh bounds, and exercise American, service/industrial, winter and zero-cover controls. World Editor or driving captures remain a separate gate.

### Open urban-edge meadow stands

On unoccupied modern Russian town edges the existing signed grass lattice can
hold irregular worn pockets, short turf and dense stands of erect grass with
seed heads. The broad stand field is shared in world metres and frayed by a
smaller field; maintained roadside shoulders do not carry the tall stock.
This reallocates unoccupied grass sites (some grow in, some thin out), not
just the albedo of an existing tuft. The shared foliage atlas stays the same
and the 240-triangle tall Near stock has an exact 80-triangle Mid subset.

It is distinct from a purpose-built park and from woodland. Neither a city
name nor seed authorizes a stand. On dense maps this treatment is available
only where an authored low-density district allows it. Existing road and
pedestrian clearance, parcel or workyard rights, historic protection,
authored water/field/forest, seasonal and planting exclusions, shallow
curvature, and the original full 2.04 m support square all retain priority.
Reduced and replacement grass remains on the original triangulated support.
No geometry LOD changes an admitted band's addresses or grade, and Far
continues to use the original woodland/rural logic. No paint, collision,
new atlas, mapped levels or terrain elevation is added by this policy.

The [native meadow checks](../../../tests/integration/vector/russian-open-meadow.test.ts)
exercise the two editable River Town and Kama hillside scenes, actual drive
contacts, Near/Mid agreement, original Far, excluded contexts and the dense
market-town transport budget.

### Urban dry sward, moisture pockets and tended slopes

A long lawn is not one green rectangle. A [regional sward survey](district-sward.ts)
blends mineral-rich exposed turf, deeper damp growth and shorter tended
grass over the actual native terrain. Surveyed road and bank setbacks,
the slope read from the signed terrain, local weather and occupancy,
and two world-space scales control the result. The seed changes the patch
layout inside the district; LOD, view, page neighbours and worker order do
not. These are linear albedo fractions, not baked light/shadow or a second
overlay mesh. Adjacent feathered lawn edges deliberately inherit the same
pigment, while their support, UVs and hard-surface finish stay intact.

The same survey can choose a shorter cut, sparse stubble or a greener,
more upright cohort for an existing unreserved native meadow root.
It checks the unchanged whole-footprint terrain bearing and excludes
existing special verge programmes. Damp stock exchanges 35 simple fans
for up to 30 rather than increasing the allowed footprint. No new roots,
per-root mesh slots, atlases, or camera blade quota. Far continues to omit close
undergrowth, and existing Eco/Standard/HD/Ultra presentation controls are
unchanged. Authored water/field/forest edges, road corridors, work zones,
winter, zero detail or cover, non-Russian and historic contexts retain
their existing policy. A wetness slider affects growth, never water level,
a road or contact height.

The contextual distinction draws on [Perm's published landscape
maintenance rules](https://m.invest.gorodperm.ru/o-gorode/Pravila%20blagoustroystva/)
and [Samara's municipal before/after survey](https://promadm.ru/allfiles/202207/pr_Kirova-1658474569-VCOLa.pdf);
no source pixels or site layouts are copied. The built-in Kama hillside
and River Town examples show wider natural transitions. Local wetness
and slope can instead be changed in the editable map independently.

The [regional sward gate](../../../tests/integration/vector/russian-district-sward.test.ts)
checks independent wetness, grade and care controls, continuous setbacks,
and the native signed land and live support path. The before/after survey
on `b612873` compared 15 signed demands at all three native LODs; the hard
world and all existing plant addresses matched. On Kama (2,1) and River
Town (1,1), respectively 127/565 and 46/488 conservatively unobstructed
Near lattice stations changed by more than 0.032 linear RGB distance.
Two editable dry and wet controls admitted 31 sparse, 22 damp and 20 cut
near-tier roots among their original undergrowth. The largest resulting
packet was 15,620,864 bytes under the existing limit; none added triangles.
The American and winter controls were exact. Coarser horizon samples
retain their existing tessellation. Desktop visual review is separate
from these native terrain geometry and albedo measurements.

### Preserve ground patches in flat Russian horizon sectors

The populated ground still uses its native 4 m terrain lattice. A flat
horizon owner can otherwise have only one central pigment sample per 128 m:
the existing border fan stretches that colour along long triangles and erases
interior grass, clay and damp ground as the near window recedes. The
[flat land sampler](horizon-ground.ts) replaces that fan only if two actual
native samples differ from it by at least 0.045 in linear RGB. A 16 m internal
lattice restores the large patches, and its zipper keeps the exact 4 m
perimeter coordinates, normals and pigment of the populated page.

This automatic albedo check only affects verified, level, modern Russian urban ground. Owners
with water, coastal ground, authored fields or forests, a different region,
winter, service/industrial programme or an explicit planting/detail opt-out
keep their original survey. Native, sloped and landscape apron paths remain
unchanged. No grass, textured map, collision, picking source, material or
draw is added. An admitted 128 m owner adds 48 vertices, 96 flat triangles
and 2,496 wire bytes (at most 9,984 bytes across a four-owner sector).

[The signed horizon test](../../../tests/integration/vector/russian-flat-horizon-ground.test.ts)
compares the old fan with actual Native colours in River Town, Panel Estates
and Capital Avenue. A separate footprint audit excludes broad occupied
surfaces and shows the remaining exposed-ground colour error (95th
percentile, linear RGB distance) fall from 0.148 to 0.077, 0.152 to 0.086
and 0.098 to 0.081 in their tested owners. This is native packet and pigment
evidence, not a rendered screenshot or GPU performance result.

### Native Far woodland shadow groups

Ordinary Far foreground retains a sparse projection of already approved Russian
grove roots. It requires a fitted group of native canopies and never seeds a
park, residential plot or work apron. Several different existing grass and
shrub heights survive with fewer fans and a shared foliage sheet. Salient
sections rank a bounded selection independently. An isolated tuft cannot
justify opening the shared Far foliage sheet: require five fitted roots.
Close Near/Mid vegetation,
ground palette, vegetation-zero zones and winter/snow controls remain intact.
This is physical cover, not a shifted near-camera billboard or a green sheet.

The expanded [native grove tests](../../../tests/integration/vector/street-grove-pocket.test.ts)
exercise two different drawings, shared LOD roots, actual stem support and
clearance from walking surfaces and seating, packet cost, protected strip,
authored park, leaf-off, snow, dry and non-Russian controls. Babylon preview
remains a separate gate.

See [low-rise neighbourhood-to-park relief](./park-edge-relief.md) for signed park edges, meadow admission and terrain-contact guarantees.
