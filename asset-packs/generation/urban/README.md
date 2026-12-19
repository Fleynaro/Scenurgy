# Street networks and settlement fabric

This module of [Vector World](../README.md) owns local outdoor transport and
frontage geometry. It is not a World installer, a semantic solver or a source
of vehicle content. The author draws points, paths and regions, never provider
recipes or references from one asset to another.

[Workday frontages](workday-frontage.md) covers supply shops and shift cafés
on retained industrial-district walking banks.

[Suburban fringe and detached frontage](suburbs.md) documents how reach,
site admission and the authored no-development veto preserve graded edges.
See the [Urban Worlds review gates](../../../docs/URBAN_WORLDS_PLAN.md)
for the parallel transport, water, landmark and visual review tracks.

[Block-facing policy](block-face.ts) chooses the housing row axis for four-sided, fully painted
modern Russian residential or mixed-use blocks. Mixed-use banks prefer the busier pair, a longer frontage or,
on nearly square sites, a route towards the city centre. Apartment wards
prefer the quieter cross streets and deeper parcels. A balanced case keeps
its seeded orientation. Partial zoning, foreign or sparse districts,
interchanges, signed streets, lot dimensions, doors and all existing ground
and reservation tests retain their original authority. The [native page
regression](../../../tests/integration/vector/russian-ward-frontage.test.ts)
compares two seeds and checks that roads stay in place.

On a city drawn **without painted districts**, the same four surveyed roads
also inform the existing inferred central and panel-housing neighbourhoods.
Two rows face the busier street pair in a central block, or the quieter side
streets in a housing estate; strongly elongated lots can settle a width tie.
An ambiguous nearly square block keeps its seeded choice. Partial land-use
overlays, protected land, private housing, working land and incomplete street
rings are not reclassified or used to grant construction rights. See the
[unpainted-city regression](../../../tests/integration/vector/russian-inferred-block-face.test.ts). The native Babylon viewer shows
[seed 39](inferred-frontage-39.jpg) and [seed 573](inferred-frontage-573.jpg)
using one unpainted city outline, nine visible pages, and the same road network
as with the inference disabled.

**Occupied housing walks.** On qualifying straight neighbourhood walks, the back
of the planted median meets a family bay or a quiet seating area rather than a
second strip of unused turf. The family bay can take a sandpit, carer seating
and, only where the arrival and runout fit, a separate low slide. Both street
entrances and the returning walk remain clear. Existing curved park layouts,
parking, houses, protected ground and neighbouring blocks stay put. Native
Windows Babylon views: [quiet court, seed 39](walk-room-quiet.jpg) and
[family court, seed 138](walk-room-family.jpg). [Contact and clearance
tests](../../../tests/integration/vector/russian-walk-rooms.test.ts) read the
actual mesh in a generated world.

**Neighbourhood institutions.** The fitted Russian city may use an uncommitted
office entrance for a clinic or house of culture when a nearby apartment
catchment lacks an elected hall and the original two-lane street still has
a usable sidewalk on that bank. This reuses the surveyed plot and paving,
not an extra construction quota. Existing shops, parks, nurseries, drawn
objects and working or mixed-region exclusions keep first refusal. This
extension applies only to authored city outlines. The [native regression
cases](../../../tests/integration/vector/russian-authored-local-institutions.test.ts)
check two actual editor maps, three native LODs, the walk seam, and thin
authored exclusions without moving the street.


**Inferred modern wards.** A district can lack both clinics and meeting halls
even when several apartment blocks are already built. The separate default
rule compares existing, uncommitted civic-lobby addresses on actually
surveyed Russian local sidewalks. No eligibility comes just from spare land
or how close a visitor's camera is. Within adjacent catchments, one frontage
wins by usable width, position within the complete row, and the original
centrality signal. Places already served by a local institution and the
existing authored-town rule keep their current behaviour.

A winning model is not enough: the real entrance, waiting roof or meeting
apron, seating and cycle rack or noticeboard must all fit. If a community
room straddles an owner seam, an actual one-sided layout can turn its two
seating rows and upright board onto the same busy bank without losing the
central door or the public sidewalk. A failed offer restores the previous
lobby. Checks in [the native ward fixtures](../../../tests/integration/vector/russian-inferred-local-institutions.test.ts)
cover a clinic and a hall, three detail tiers, real walk contact, competition
between adjacent addresses, and an authored strip veto.

Design references, not layout or medical standards: [clinics in Perm's
regional accessibility catalogue](https://bezbarierov.permkrai.ru/node/22306)
and [Samara's district culture centre Pobeda](https://www.culture.ru/institutes/32457/dom-kultury-pobeda).

[Station contract](types.ts): an occurrence is a local road graph, one XZ
origin, one reference elevation and a yaw in radians from +Z towards +X.
Links use **full** physical corridor widths (public strokes 2–30 m including
footways, 7 m by default). The links carry optional signed arc turns and
structural loads. A bridge is an elevated section with foundations; two
projected lines sharing XZ do not imply a junction. A hub trims all incoming
arms, and exposed lane sockets are the only joins to neighbouring owners.
Occurrence-space geometry stays near the origin even when the owner page is
hundreds of kilometres from (0, 0).

The types describe transport geometry, not proof of clearance. Acceptance
requires a measured continuous road surface, dry fitted approach, positive
under-deck space, legal approach grade and independently checked crossings.
Density likewise refers to occupied native ground area in a gross land window,
not the number of proposed buildings, floors or parcels.

[Tram corridors and measured review](transit.md) describe in-street and
elevated rails, platforms and overhead supply.

[Short boulevard foot links](boulevard-foot/README.md) match a real neighbourhood
sidewalk to hard paving on a wider planted public street. Private land, planted heels
and the vehicle route stay intact; these links do not infer a new motor drive.

## Adjacent public courts

[The focus policy](court-focus.ts) observes the full signed bank before page
clipping. Two eligible, physically adjacent inferred Russian play courts do
not need identical swinging and climbing equipment. The first keeps play;
alternate duplicate focuses use one low round planted island and a facing
seat. Missing stations, other regions, authored fields, play obligations and
explicit park-path contexts break the run. No contours, positions of buildings,
gates, walkway geometry, terrain, vegetation masks or utility routes change.
No detached or unoccupied garden is reclassified as public land. Check the
[signed integration probes](../../../tests/integration/vector/russian-court-focus.test.ts)
before changing eligible programme or measured fit.

[Street-facing parish compounds](parish/README.md) retain the issued church and
replace its broad slab only after the indexed public sidewalk and foundation seat
both pass the same signed owner. The two flanking railing wings keep the central
entry open; plants and optional seating do not occupy the path.

## Native transport projection

[Crossings](interchange.ts) take two physical block pitches (79–84 m
across, 111–115 m along), slip-lane turn (8–15°) and grade separation
(6.40–6.48 m). The two raised and two lower hubs connect via four curved
one-way motor ramps. Each hub has a climb or descent out and a return link
in. Two links ascend and two descend. The collector keeps both its local
cross streets and its through lanes; the elevated arterial has its own
through lanes. Eight external sockets continue into the neighbouring road
network. The perpendicular through roads have no shared central vertex.

The **5.6 m** ramp deck carries one 4 m driving lane and 0.8 m of paved
shoulder on each side, not a pair of sidewalks. With 13 cm edge paint the
clear gap between the lines is 3.701 m. The adapter refuses a motor transfer
without a receiving street, a directed return route, or space for at least
one 3.6 m lane and both 0.6 m margins. This does not widen narrow authored
streets. Direction arrows follow the trimmed arc and grade in all native
LODs. They share the stripe batch, never the wheel-contact mesh. The
skyline proxy keeps the corridor footprint but omits the paint as well
as other fine geometry. These are directed physical connections, not
vehicle simulation, traffic lights or swept-turn certification.

Evenly paired supports under the upper road deliberately miss the lower
lane. These dimensions leave room for the actual, trimmed cubic approaches;
they are not a library of pre-built exchanges.

[Projection](projection.ts) allocates sealed kerb-to-kerb sections, pavement,
line markings, bridge beams, bearings and columns via the native
[Routes interchange](../../routes/roadway/interchange/README.md). Native LOD
changes trim and paint detail without changing contacts. No UI actions,
persistent World rules, renderer or actors live here. Local endpoints
and geometry are measured before accepting the assembly: reject mouths
without continuous support, aliased crossing geometry, peak inner-edge grade
above 10%, or a vehicle passage below 4.5 m free height. Inputs are not
widened to make a course fit.

[Modern Russian street finishes](street-finish.ts) distinguish the allocated
carriageway from its full property width. Ordinary single lanes receive dusty
asphalt; tight residential pairs use aged gray. Neither needs continuous edge
or centre paint. A surveyed crossing still has its bars and short approach.
Two through lanes of at least 3 m use a single 9 cm centre stripe, retaining
edge treatment on open low-density roads and decks. Trunks, ramps and wider
streets retain full stripes; only four or more lanes use paired dividers.
This is visual classification, not a legal traffic determination. At a
ground-level T, two nearly opposed mouths with matching section types keep
their common wearing course through the apron, so the third arm cannot paint
a rectangular patch across the through street. Other junctions use the
highest-order motor arm. Mixed corners do not add orphan edge lines.
One seed selects binder pigment by role, not by page or frame. Rolled asphalt's
muted broad binder and smaller, filtered grit replace the coarse visual
stock only on Russian modern road and repair faces. Neither LOD nor the
material sampler changes route surfaces, ruts or tyre contact.
The [skyline](skyline.ts) receives the same base pigments and dampening without
adding paint draws. [Native probes](../../../tests/integration/vector/street-finishes.test.ts)
cover all detail levels, mixed approaches, expected paint, support and transfer.

A relief-enabled drawing is not necessarily sloped at every street. On a
wet, worn modern Russian local street the [terrain fit](street-lift.ts)
keeps a native horizontal rut fill **only** if the owner stays at its
original height and every indexed carriageway vertex retains both height
and slope. A single lifted verge-side lane drains the whole owner. The
water itself never participates in the fit, grade statistic or tyre surface.
This exception does not apply to major streets (17 m or wider), banks,
turn heads, rail, bridge or intersection pieces. Routes still owns all
wear, lane clearance and moisture thresholds. Within the measured waterline,
four small seeded inward notches break out the profile of each optical fill.
It remains one opaque draw per road; the client uses its existing lighting
plus sky-coloured, view-dependent sheen without a reflection camera. See the
[signed page and support tests](../../../tests/integration/vector/region-road-surface.test.ts).

Run `npm exec vitest run tests/unit/vector-urban.test.ts`. The
[probes](../../../tests/unit/vector-urban.test.ts) trace the native
optical triangles, test the through routes with and without the ramps,
vary LOD and dimensions, and sweep 101 different widths. They also measure
lane and shoulder widths, the clear gap between the painted boundaries
and arrow orientation from indexed triangles, trace directed reachability
from every local station, and reject narrow, orphan and uphill-only slips.
This verifies a bounded physical building block. Another probe assembles eight signed
pages, matches physical road-mouth centres, widths and opposed tangents, then
traces a route from both town fabrics through the same skew river crossing.
This is not a promise that every incomplete drawing forms one connected graph.

## Bounded routing

[District frames](district.ts) evaluate signed block coordinates around the
requested page. A warped collector is made of shared knots; all four adjacent
blocks evaluate exactly the same corner. [Stroke stitching](strokes.ts)
takes the actual prescribed road ends into compatible street hubs and gives
them precedence over free service lanes. [Network assembly](network.ts)
trims incident arms against a metric angular setback, owns each remaining
interval by its midpoint and analytically skips all intervals outside the
active window. Native decks continue through both dry approaches. The
signed distance of the hydraulic centreline, not the expanded shoulder box,
distinguishes crossings from roads near a bank.

An [interrupted local street](local-reconnect.ts) may recover a short native
T onto an existing four-lane Director avenue if the existing route is
materially longer. This never treats missing survey data as an isolated
district or extends an intentional dead end. The original avenue must
retain four allocated lanes and a full-width clear approach on both sides;
the native trim, wet setbacks and protected land still have the final say.
Rail, motorway/deck lips and non-four-lane stock are not included in this
extension. Both authored directions and their existing footway stock remain
the same width. [Native regression cases](../../../tests/integration/vector/russian-street-reconnect.test.ts)
measure all four traffic lanes, local sidewalks, both turning directions and
signed owner consistency across two different districts and all three LODs.

[Local river bridges](river.ts) tie two **existing** dry street networks in
one city together. A station on the full authored river surveys both banks
once, without requesting another generated page. It ranks short, nearly
perpendicular alignments by detour and continuity, checks host junction trims,
neighbouring roads, fixed sites, protected districts, tram beds and depots.

An authored terminal can also claim a maintenance campus **inside the
city**. [`depot-campus.ts`](depot-campus.ts) surveys the whole side plot,
rail approach and motor apron against explicit service/industrial land,
required stock, dry bearing and protected rights of way. A separate
6.4 m motor leg needs a same-grade T with real tangent room on a connected
local motor road; proximity to an isolated strip is insufficient. Neither
an existing Director street nor a primary avenue is replaced. Route
only eligible inferred local streets around the signed plot;
its terminal may not acquire a competing inferred outlet from the public
tram street. A plot with no safe campus fit gets the prior shed-only
survey and normal optional road planning. Existing exterior site and
rail-head datums are unchanged. The editable **Industrial tram campus**
and **Tram service yard** examples cover the urban and exterior cases
through the normal vector request path.
Each candidate needs at least five connected dry knots on **each** bank.
The two dry approaches reuse the signed socket cuts; the intervening native
deck has one continuous bearing rhythm rather than a new pier pattern at
every 108 m street interval.

* The local class accepts channels up to 80 m, with short open decks.
* The district class in [the river survey](river.ts) covers widths above 80 m
  through 144 m. Its coarser site pitch, two dry landings checked across their
  width, near-normal approach and 320 m mouth-to-mouth limit apply **before**
  choosing the 12.2 m street. At 128 m on the diagonal regression, three
  168–173 m spans use 3.6 m side trusses, five longitudinal beams, and six
  pairs of shafts, leaving the deck centre free. The terrain is not raised
  to support a failed approach. No supports are added to the dry approaches.
* 160 m is a valid river, but exceeds both inferred classes. 192 m is outside
  the editor's accepted input range. Neither rule imposes the automatic
  class limit on explicitly surveyed roads or trams.

This is not a suspension bridge planner, a lake causeway or a guarantee that
every channel gets a crossing. A nearby prescribed road or independent
streetcar crossing takes precedence. The planner never rewrites those
paths or retrofits an independent road bridge with a tram. A [city service](transit.md)
can propose its own crossing first. Shared running is the default. A
[separate tram deck](rail-deck.ts) requires a surveyed, independent two-way
road connection reachable from both bridgeheads.
[Integration witnesses](../../../tests/integration/vector/river-transport.test.ts)
follow actual sockets on land, measure both shoulders, inspect the supports
and rail heads in indexed geometry, and reverse the page requests.

[buildUrban](build.ts) returns native instances through the
[registered adapter](provider.ts), short ground reservations and non-recursive
owner demand. The service is not a traffic simulator. It declines crowding
that cannot fit the trimmed mouths; area and arm budgets prevent unbounded
work. The tests cover wet versus bank-parallel courses and identical stations
on overlapping signed pages of a two-million-metre stroke.


## Page-stable blocks and pavement

An exchange is one assembly owned at its central station. An observer on
one approach can be too far away to see a road or water cut blocking the
opposite approach. For nearby assemblies each observer reads the **same
owner source window** for that decision, never calling another page build
or waiting for it. Beyond 540 m no such lookup is necessary. The absolute
street pitch depends on the zone, not whether this exchange was admitted.

[Frontage allocation](frontage.ts) bisects opposing edges of each block.
Shallow hamlets instead use a single row with a rear setback. Skew lots
must fit the four half-planes, surveyed channel and native street margins,
required object reservations and sampled foundation elevation. A narrower
or shallower building can fill a residual wedge. [Infill](infill.ts)
selects ranked sets of public classes from cost, culture, use, distance to
the centre, available space and seed. A residential fringe is not just
shorter versions of office towers. Optional planted pockets, pedestrian
courts, street lights, fences, services and street seating reserve their
own local envelopes. Satellite pieces and cross-page buildings are requested
by their actual ownership points; no neighbour is generated recursively.

Modern [paving](forecourt.ts) spans from the native building to the back of
the sidewalk. Only matching at-grade collinear edges may touch. Preserve
clearance at a curve, on a bridge or at a hard obstruction; these can leave
a narrower forecourt. The inner four ramp blocks never get upper-deck
driveways. A physical triangle probe checks both sides of the lower collector
2 cm either side of the kerb, not just nominal route heights.

The urban generator supplies pavement and usable frontages, not pedestrians,
traffic, a parcel title system, or guaranteed reachability for every entrance.
An authored conflict is reported rather than moving a hard pin or loosening
the specified road width. Narrow strips and unusable lots can remain empty.

## Trees at the survey boundary

The sector survey keeps the **same planting**, not a second procedural
forest. Street and park slots come from the same parcel division and
supplier seeds as native infill, even when the tree's root belongs to the
next page. Wild trees use the same climate nursery, seed and graft. The
worker caches at most 64 local portraits per map. For the street fit it
measures native LOD 2/3/4 positions without building their atlases or
retaining index buffers. A portrait is only a distant silhouette, not a
playable asset, a collider, a reservation or a shadow baked into the map.

Each portrait has its own occurrence run in the existing opaque skyline
draw, so a foreground tree removes the entire matching silhouette. See
[the sector tests](../../../tests/integration/vector/horizon.test.ts) for
placement, tip heights, deterministic replay, mesh budgets and displacement.

## Kerb service and pedestrian priority

[Measured furnishing bays](pockets.ts) reserve 1.9 m along the facade plus
an independent 4.4 m clear approach at the centre. The native pavement
next to the road is additional. Stations follow signed corridor and plot
addresses, not the order of accepted neighbours. Validate the rotated stock
envelope after fitting. A tree socket and its tree survive or fail together.
An optional bench faces the walking line; its bin occupies a separate bay.
A commercial front can take cycle stands instead. A shelter only occurs on
a served, flush collector frontage, with a road-facing bench and an upstream
stop marker. This is a stop-spacing policy, not a timetable or a bus route.
A small group may be split across owners. It must be unchanged on replay.

[Junction control](traffic.ts) reads physical, at-grade incidents, not
intersections inferred from a screen image. Major four-arm hubs with traffic
demand use paired, opposing initial phases. Lesser controlled intersections
use direction-specific priority, yield or pedestrian indications. The native
route projection owns the zebra. A sign faces the incoming driver; no post is
placed in the crossing. Skip ramps, flyovers, skew forks, and medieval streets.
These are initial signal states, not a running traffic clock.

An [acute arterial apron](acute-apron.ts) keeps a connected three-arm fork
or four-arm crossing where an editor's unequal-width approaches can fit.
Using the single widest half-section at every corner can overestimate the
necessary radius and leave a hole across both roads. On eligible flat, dry
modern Russian layouts the signed adjacent half-widths determine a smaller
candidate. Inner and outer cut margins remain the ordinary 1.25 m and
4.1 m; the total hub radius is still less than 110 m. Verify every native
sidewalk, lane socket and separate road clearance, and exclude the exact
filled sectors from frontage regardless of lane count. If the stock cannot
fit (including a separate occupied street), report an unsupported authored
junction instead of silently abandoning its hub. Do not move an authored
line, fit a crossing over water, or widen a lane or the streaming budget.
The [native probes](../../../tests/integration/vector/russian-acute-arterials.test.ts)
measure both wheels of a real 6/4-lane crossing and 4/2-lane fork, signed
ownership, and the original frame and approach widths.

For ordinary T and four-arm junctions, test each signed approach separately.
An automatic zebra and its pedestrian indication need **two** walking banks
of at least 1.25 m, the native landing threshold. A one-sided street keeps
its continuous raised walk. Priority, yield and signal posts still face
incoming traffic, using the opposite walk if only it has 0.5 m of support.
No pavement is added to hold a sign. Both regional styles use this rule;
paired approaches and unsigned sections keep their original treatment.

A constrained **staggered T** keeps its ordinary surveyed three-arm
paving. On Russian and American level streets, a 60–75° local feeder
on a nearly straight, matched four-lane pair may have its zebra on the
short feeder only. Both signed footways must supply 1.25 m at that mouth
for the existing paired lowered-kerb stock, in either region.
Indication posts require an actual 0.5 m incoming-side walk; a missing
bank is not synthesized. Junction geometry, authored route lengths,
sign style selection, and through-lane dividers remain in the regular
route provider. The special choice skips raised/elevated, rail, uneven,
medieval, forked and four-arm routes. It neither moves the approaches
nor promises a turn pocket, live vehicle controls, bicycle lane,
marked arterial crossing nearby, or a real-road design approval.

The editable **Mixed city · Staggered market junctions** example
(seed **36107**) joins separate north and south feeds **78.6 m** apart.
Use **New World → Example**. The two T centres are around **(−44,0)** on
the Russian side and **(34,10)** on the American side.
Inspect from **Aerial** on signed pages **−1:0** and **0:0**, or
use a wider survey to see both mouths along the same 18 m route.
Its original editable strokes remain independent of that paint choice.
[Offset T drawings in the FHWA intersection guide](https://ops.fhwa.dot.gov/publications/fhwahop08024/chapter10.htm#10.4)
are a reference for the graph; these shape bounds are game-rendering
conditions, not road-safety guidance.

[Integration probes](../../../tests/integration/vector/street-context.test.ts)
measure bay separation and verify crossing geometry, exclusions, traffic
orientation, and a platform straddling the 256 m page line in opposite load
orders and at two levels of detail.

## Ground use, connected plots and the city edge

The signed distance to each drawn ring feeds one continuous
[urbanity field](../terrain/fields.ts). Its shoulder scales with the actual
district (32–146 m, including the soft outer margin); overlapping influences
take their maximum. The terrain uses it to blend mineral yards into soil.
The nursery reuses it for natural establishment in unreserved gaps. The
frontage pass thins optional plots, favours homes and attenuates building
heights towards the physical edge, including concave notches. All addresses
are absolute. An explicit request, fixed footprint, water cut or surveyed
road has precedence. Hard reservations are not resized or moved.

[Ground programming](garden.ts) precedes infill. A viable collector, an
active shopfront and a quiet residential court are different contexts. A
ground-floor role travels into the building request, not the renderer.
A quiet frontage may lose internal depth for a garden boundary, interrupted
at the actual approach. A service gate leaves a broader gap. Public land
takes a real plot out of the building supply, rather than attempting to
decorate the same space after a tower has been built. A slender pocket
connects to a seat bay, a tree walk has two paths joined at the end, a civic
plaza has a clear perimeter around a destination, and a play court has a
protected approach and benches facing the play space.

The same cell partition cuts the [paving and planted beds](forecourt.ts)
and places the native stock. The entrance strip and explicit paths contain
no installations. The signed site address owns the design, the physical
pivot owns each occurrence. This does not yet establish citywide pedestrian
routing or service on roads which fail the at-grade frontage test. See the
[site tests](../../../tests/integration/vector/gardens.test.ts) for contiguous
walk widths, land balance, site exclusions, replay and boundary probes.

Where a terminal pedestrian court meets a retained at-grade street, the
end plot can also own a 1.9 m lateral walk. Intersect both outer corners
independently with the surveyed sidewalk; the resulting tapered end meets
the kerb without crossing it. Reject the whole return if it intersects a
reservation, unsupported patch, second corridor, flyover or wet edge.
The bare walking surface has no end kerb or bevel. At neighbourhood LOD
the internal paving courses also omit hidden bevels, while the exposed
kerb keeps its rounded edge. This is a geometry budget, not fewer plots.

A [court walk](court-walk.md) can close a short break in an existing pedestrian
apron, including one in front of an occupied apartment. A through sidewalk on
the opposite side of the road does not qualify as a connection.

### Sports precincts

A separately [authored public court](sports/README.md) is a compact neighbourhood use,
not a stadium fallback or an automatic conversion of a playground.

[Venue siting](venue-siting.ts) can offer one regional sports square beside an
existing authored surface collector in a suitable modern Russian city. The
editable **District sports square** and **Metropolitan sports esplanade**
drawings demonstrate 12 m and 16 m receiving mouths, each flaring from a real
4 m stadium gate. The sports bowl is the independent shared stadium builder.
City size, local density, era, exposure, protected use, native street and the
seeded venue opportunity all constrain the offer; a small town does not pay
for a regional arena, and an explicitly pinned stadium remains under the
director's control. Explicit Industrial or Service paint may not cut the automatic bowl or the full walking approach. The compact retry is surveyed in its own shape and may still fit when only a wide shoulder is blocked. See the [native land-use regression](../../../tests/integration/vector/urban-civic-land-use.test.ts).

[Native entry fitting](venue-access.ts) measures both signed walk edges,
keeps every native section break, and admits the plaza atomically before
local lot and planting leases can occupy the space. The surface and bearing
shell are generated in world metres with no baked lighting. A broad offer
with no connected native receiving path falls back to the original short
approach when that site fits; a grade, bridge, other road, river, authored
green use or unsupported sidewalk never becomes a painted link. The area
and contacts in the two layouts are exercised through the production worker
entry by [the sports-precinct regression](../../../tests/integration/vector/russian-sports-precinct.test.ts).

The seed-152 fixture replans one inferred neighbourhood loop behind the arena:
the new north connection is farther west, but all 134 common nodes stay in
their previous connected component and no new dead end appears in the
12 surveyed owner pages. The six native spans of the authored 18 m boulevard
keep identical geometry inputs. This is a residential-scale stadium, not a
professional match-day or crowd simulation.

The precinct planning reference is the documented pedestrian
[axes and esplanades at Luzhniki](https://www.mos.ru/upload/documents/files/6234/AktHoroshevskoeshosse24052024g.pdf#page=26),
not a reproduction of that venue or its plan.

### Metropolitan avenue

In a dense modern Russian city, one wider central diagonal can use six
3.25 m through lanes (24 m including shoulders and 2 m walks). The planner
checks a fixed five-block window before clipping to a page. Only the centre
three arms widen; at either end the existing four-lane road continues and a
real pair of collector legs serves the junction. The same clearance check
protects authored roads and reservations. Parcel admission uses the actual
paved gateway corners as well as radial sweeps, so no worksite fence can
occupy the widened footway. Small towns, steep and wet cuts,
and older neighbourhoods keep their existing streets and bridge approaches.
The editable **Russian city · Capital avenue** example exposes this hierarchy.

### Bank widths on four- and six-lane avenues

The [wide-bank survey](avenue-walks.ts) only runs on the existing inferred
18 m and 24 m diagonal, after normal checks have admitted the whole block.
On an offset alignment with two available frontages, the bank facing the
city pole receives a 2.4 m sidewalk and the other keeps 1.6 m. Consistently
busier mixed or housing frontage facing a quieter bank can earn 2.6 m
against 1.4 m, even on the opposite side of the road. Five signed samples
must agree. A central approach or divided demand keeps both old walks.
Authored road or walk choices, slope, shore, protected uses, other regions
and tram/deck installations retain their existing priority.

The full footway still uses 4 m: four 3.375 m or six 3.25 m lanes, both
shoulders, corridor boundary and original intersections remain in place.
Native junction mouths read the same signed banks as the straight piece
with the correct reversal. The carriageway's small lateral shift stays
inside the old reserve; no lane or access is removed. The [native avenue
regression](../../../tests/integration/vector/russian-avenue-walks.test.ts)
drives the indexed surfaces through both real junction mouths and checks
both curb banks in independent editor layouts and signed observation windows.

The distinction between major-avenue walking space and active frontages
takes cues from the [Perm territorial planning institute's Komsomolsky
Prospekt concept](https://www.permgenplan.ru/portfolio/concept/%D0%BA%D0%BE%D0%BD%D1%86%D0%B5%D0%BF%D1%86%D0%B8%D1%8F-%D0%BF%D0%BE-%D0%BF%D1%80%D0%B5%D0%BE%D0%B1%D1%80%D0%B0%D0%B7%D0%BE%D0%B2%D0%B0%D0%BD%D0%B8%D1%8E-%D0%BA%D0%BE%D0%BC%D1%81%D0%BE%D0%BC%D0%BE%D0%BB%D1%8C%D1%81)
and [Samara's municipal street programme](https://dbe-samara.ru/glavnaya/remont-ulichno-dorozhnoj-seti2025/),
which distinguish full-route and side-by-side sidewalk work. The widths in
this generator are game geometry, not local design standards or reproductions.

### Bridgehead walks

A [high-bank landing](riverside.ts) requires two connected native street
pieces: an inferred public bridge with a sidewalk and an uninterrupted
at-grade continuation large enough to serve the whole entrance. The walk
starts 2.1 m past the parapet. A 3.2 m clear route runs on the **water**
side, never on the car lane. Its perimeter, the adjacent lookout pads and
their planted bays must share the 5.00 m bearing plane of the street and
city fill, with the same 0.23 m finished height as the sidewalk. This is
not a retaining wall, a floating quay or a stair down to low water.

The [infill pass](infill.ts) allocates existing public paving, lawns,
street trees and seating after ordinary leases, planting and civic plots.
Shade, direction of seats, group tables, bay lengths and service fittings
vary with the street address and climate. A restrictive bank or a previously
allocated plot can shorten the run or remove the landing outright. No stock
is promised around a highway, tram deck, undeveloped bank, protected parcel,
medieval settlement or a city with urbanDetail=0. This does not establish
a continuous path along the entire river.

[Verification](../../../tests/integration/vector/river-bank.test.ts)
uses actual terrain support, both sides of the water, public curb stations,
opposite page orders, physical stock vertices and native Near/Far positions.

### Streets across eras

[The route survey](network.ts) checks the swept street intervals before owner
clipping. A crossing piece receives one continuous unmarked stone finish in
both native and skyline projection. A modern parcel whose apron would enter
protected land is omitted; adjacent legal stock stays modern. Residential
historical stock uses native houses and inns, with optional non-powered
water points. This does not turn an opt-in district into an indoor layout.

### Timber streets

[Guild fronts](guild.ts) extend legal plots along the solved straight portions
of user-drawn lanes, including those too narrow for modern mixed-use ribbons.
They consume neither a junction mouth nor an elevated approach. Existing
reservations win. Competing angled lots resolve by address, not request order.
[Property division](trade.ts) works in local metres with +Z towards the street.
It pays for a wider forecourt before offering a stall opposite the door side.
The inn reserves its side passage and rear yard. Detail zero removes optional
booths, not the approach. The [distant projection](skyline.ts) follows each
lease's measured frame, direction and ridge rather than filling the yard with
one giant block. It omits low trading furniture.

### Connected planted sidewalks

[Promenade admission](promenade.ts) gives existing roads, property, industry,
coastal reservations, surveyed park returns and authored exclusions first
refusal. In a modern Russian residential or civic catchment, eligible level
road intervals can widen their continuous footway into a small avenue.
Population density below 0.54 or urban detail below 0.38 suppresses the
programme; the public footway on the host road remains. This pass does not
invent a crossing, connect arbitrary streets across unsurveyed property or
take over a drawn river bank. Grades, tramways, narrow sidewalks, ramps and
junction aprons are deliberately excluded. There is no requirement to add a
promenade to every street.

[Walk geometry](promenade-paving.ts) samples a common longitudinal station
phase and turns the soil heel back only where the run really ends.
The walking surface meets the outside street edge at the native kerb datum
along its entire frontage, with 2.05 m of added clear width. A rest bay
occupies the planted side, not the existing through lane.
[Planting](promenade-stock.ts) uses measured native deciduous stock and
shorter understory in warmer months, not a synthetic canopy. Climate and
winter use the common tree resolver. One 32 m reservation halo excludes
later ambient vegetation; each individual root still has exactly one owner.

[Verification](../../../tests/integration/vector/russian-promenade.test.ts)
checks trimmed road alignment, vetoes and actual indexed stock in a worker
packet. A signed width is not an FPS claim or proof of a continuous park path
between different blocks.


### Match planted street banks to the exposed soil

The raised, planted verge on a Russian street still bears the same trees,
pedestrian edge and graded heel. At the exposed bank and at real terminals
its pigment and UV follow the actual ground. Only the sheltered/tended
interior changes with seed, moisture, warmth and snow. Connected lawns
retain the same pigment through their shared seam. Native Near, Mid and
Far packets share the existing soil atlas; the coarse turf no longer
becomes an untextured green cut-out. Low riverside walks, buildings and the
underlying terrain are unchanged.
See the [street lawn contact and colour checks](../../../tests/integration/vector/russian-promenade-turf.test.ts).

### Developed high-bank walks

[River approaches](river-promenade.ts) are a separate use of the same public
walk kit. They require a **drawn** river, a positive **context polygon** with
`riverfront`, and a modern Russian city or its existing graded fringe.
A world default, a lake, or a road that merely looks parallel is not enough.
Both banks are evaluated independently. The water-side toe is 23.75 metres
from the river edge, beyond the 18 m terrace work and a full diagonal of
the four-metre terrain grid. Its corresponding lower shelf must also be
authorized. No terrain, bridge, stage or wet mask changes.

The wet side has a 4 cm finish with a 50 cm bevel to the native grade, rather
than the 23 cm street kerb. Keep the full clear walk behind the bevel, and
move seating and privet with the lawn edge. Two or more adjacent panels
make a stretch. Approaches, older parcels, rails, terrain and withdrawn
permission can interrupt it. A terminal [access ramp](quay-access.ts) can join a trimmed, unraised
street sidewalk when every cross-section has dry bearing and is free of
roads, rail and earlier claims. Its 1.92 m usable width remains outside the
host road, while the finish rises continuously from 0.04 to 0.23 m.
Terminal alternatives not certified to meet the street round into a
turning bay on their own parcel instead. This does **not** claim a continuous
loop, access at every end, or a grade-separated stair to the low terrace.
The distant silhouette chooses the first fitting crown from the same
ordered tree nursery as the detailed page; it does not reproduce paving.

The only reservation exemption is the exact zero-area joint at the donor
walk and the outside of the measured receiver kerb; no connector may
consume a positive area of either. Clearance at other plots uses the
sampled curves, not just their bounding boxes. Tests also compare both
signed page observers of a shared approach, including neighbouring lots.

### Soil continuity at Russian panel-block entrances

The signed entrance plan is still a load-bearing strip assembly: kerb, lane,
public walk, stair connections and the building pad. Only the planting bays
between the connections receive the [underlying terrain finish](garden-edge.ts).
Their vertices sample the two actual land triangles at the four-metre pitch.
Near and Mid reuse one page-local pigment sheet with matching world phase;
Far only carries the corresponding average tint and vertex colours. This
does not change support heights or contacts, remove an entrance path, or
paint over a plinth. Engineered graded platforms retain their own solver.

[Panel sward](panel-sward.ts) preserves the existing shallow blade cards,
but in deeper summer beds moves one or two clump groups toward the kerb.
The world's seed picks different depths on either side of the entry instead
of arranging all tufts next to the wall. Keep the rest mown; a narrow or
intentionally sparse bed, winter and snow do not get redistributed. Each
shift is rechecked against the original seating, lamp and access clearance;
otherwise the tuft remains at its already eligible position. Near and Mid
share the relocated roots. Existing card totals and material streams are
retained, and private or graded slabs are not treated as ordinary entrance soil.

[Panel sward tests](../../../tests/integration/vector/russian-panel-sward.test.ts)
check the native provider against installed courses. The [river-town
check](../../../tests/integration/vector/russian-yard-margin.test.ts)
also compares the five-storey entrance beds to independent summer and winter
terrain vertices. This is not an overhaul of all public or industrial yards.

### Terraced garden homes on the Russian fringe

A modern Russian garden that occupies a surveyed bench uses the same soil
phase on its **crown** before [grading](terrace.ts). Near and Mid share
the terrain aggregate rather than using a separate dark grass print for
each plot. Far keeps the mean tint. The solver still defines every grade
and retaining edge: do not lower the house, ramp or walk to hide a seam.
At the outside edges, measure the exposed rise above the native triangular
soil, not the depth of the buried toe. Carry the crown pigment and grain
over low turf lips (up to 25 cm). The finish fades back to stone by 38 cm;
steeper cuts and internal retaining returns keep their own mineral colour
and side UVs. Shading does not change winding, support or the collision grid.
Street ownership, non-Russian plots and placement are unchanged.

On bare modern Russian garden margins the drainage strip between the inner
walk and kerb has three splayed leaves per tuft. The same signed planting
centres, seasonal controls and single garden atlas remain in force. These
permanent stems belong to the flora draw, not the paving collider. They
supplement, rather than replace, the camera's short-range blade batches.

### Private walking bays beside surveyed Russian streets

A signed graded garden has two different routes: the public footway along
the street, and a private crossing along the fence from the gate to the
drive. On a modern Russian frontage with a qualifying public walk, station
zero ends at local +X, the final station at −X. At either junction setback
we return the blind private paving to the swale, never shorten the public
footway. The gate-to-garage lane and the crossing to the pavement keep
their original width and slope. A lone or narrowed lease with no legal
through seam at either edge serves its own gate only. Both paving and
vegetation read the same optional signed `gardenEnd` / `isolatedWalk`
reservation. Ownership uses the unsliced street, not the visible page.

### Physical access behind returned masonry blocks

The street, corner pavilion and rear wing of an inferred Stalinka are
three closed native solids, not one block across the open elbow. The
[shared Drive and City contact reader](../../../apps/client/games/drive/returned-block-contact.ts)
requires all three indexed foundations and all registered wing surfaces
before it uses separate collision envelopes. The original stair and
street-wall policies remain in force; authored pins and incomplete
stock keep their previous conservative contact. The route from the
signed service head to the existing pedestrian yard stays open without
adding a through lane, parking stalls, a second road cut or new paving.
[Native movement checks](../../../tests/integration/vector/russian-returned-court-drive.test.ts)
span four real street parcels, plus an explicitly pinned building.

### Parking off a returned masonry service head

An admitted Russian Stalinka can use surveyed, otherwise empty soil beside
its existing reversing head. A short asphalt branch and one marked berth
fit a compact car's wheel sweep. The branch does not take the original stone
crosswalk or introduce a second kerb cut, traffic spawn or any parked cars.
Its mouth and paving are admitted together; a missing supplier, property
edge, planted or edited reservation, wetness or unsuitable ground leaves
the prior intact court. Weathering comes from the same material controls
as other motor paving; Near and Mid show the marks without adding baked
lighting. [Native checks](../../../tests/integration/vector/russian-masonry-rear-parking.test.ts)
trace real wheels, solid bodies, and feet through several actual layouts.

### Five- and six-car parking in wider returned courts

The [parking lease](estate-parking.ts) surveys the entire dry re-entrant
footprint beside a retained full-depth masonry service lane. Read the actual
solid footing and separate household footway first. No additional curb cut,
neighboring land, lawn with an explicit low-detail mask, parked vehicle or
playground budget is used. A narrow or blocked site cannot masquerade as an
off-street car park: it falls back to the existing courtyard and its former
compact option. At the wide site, two banks of three 2.68 × 5.12 m bays run
along a 6.04 m driving aisle; a shorter measured lease omits the last bay on
one side to keep a full-size terminal. The old household crossing remains
below and separate from the new branch. Weather and paint are procedural.

The [native deck](estate-parking-paving.ts) emits mirrored contact slabs and
explicit line fragments. Provider refusal leaves its old adjacent turf in
place. Parking paint has no separate wheel or foot contact. The same scheme
works across Near/Mid/Far; Far uses simpler strip splits, not a smaller bay.
[Native driveway, stall and terminal checks](../../../tests/integration/vector/russian-masonry-estate-parking.test.ts)
use the vector generator and shared game ground. The certified maneuver is
for a compact car; it is not evidence that a van, emergency truck or full
user-driven parking traffic system has been staged in the yard. A technical
CPU review of seed 162, Page (0,−2), shows all six spaces and the separate
approach. It is not a Babylon lighting or performance check.

### Long residential estates with ten places

The [long court plan](long-residential-court.ts) independently fits two
flanking apartment bars, four native entrance ways, an outer pedestrian
loop and a sheltered family yard. The [yard fit](long-estate-yard.ts) keeps
both apartment entries on the same raised pedestrian flank: the 1.94 m
branch reaches a rubber play pad, a separate caregiver seat recess and a
living lawn without walking across asphalt. The site can support a slide
with a clear landing or a low climber and sandpit; clear space, local cost
and seeded variation determine which fits. The landscape and play stock
must resolve natively before any part of the ten-space group can be leased.
If neither flank can support that shared yard, keep the smaller original
programme rather than replacing it with parking alone. Some eligible street ends
also expose a deeper half-block lease from [frontage](frontage.ts), but the
usual frontage depth and its earlier yard remain unless every member of the
larger programme is valid. An authored land mask, smaller site, existing
park/work use or missing public bank vetoes the whole motor estate. Where
a route is owned by an adjacent page, both owners certify the same installed
native pieces before they register one curb cut; no duplicate approach.

The [planted soft edge](estate-soft-edge.ts) finishes the two already
admitted leisure beds without occupying new land. A tapered, slightly
lobed soil patch sits on the existing grade and uses the same terrain
pigment at its perimeter. The smaller footway-side niche may have either
two low crowns or three uneven crowns, with occasional seasonal buds;
it does not install a uniform potted hedge. Both shapes stay in the
original signed footprints near the play recess. No asphalt, pedestrian
course, stair or play geometry is reassigned. Far uses pigment and compact
crowns rather than a detached image atlas. An incompatible climate or stock
keeps the original supported finish. Coverage: [estate soft edge](../../../tests/integration/vector/estate-soft-edge.test.ts)
and the existing protected-route and wheel-contact integration cases.

The shared [parking deck](estate-parking-paving.ts) uses five 2.68 × 5.12 m
places on each side, a 6.04 m aisle, and an unpainted turning head. An
existing same-bank at-grade public route receives its 3.80 m motor mouth;
separate raised household paths remain passable during parking. Seed 162
page (0,−2) yields a 32.65 × 11.40 m slab between two native apartment bars;
seed 273 page (0,−1), local cost 0.26, exercises the neighboring road owner.
The smaller six-bay-and-compact variants remain independent layouts where
a full estate is not available. Ordinary long courts can use unmarked
asphalt with the same ten spaces and wheel contact. The
[continuous drive and pocket profile](long-estate-pockets.ts) lets the
main residential lane read separately from the repaired granular shoulders.
It releases real planting soil at the entry and bent return, rather than
painting grass over a full slab. The toe and interrupted low curbs go
only outside the swept body; shoulder changes remain flush within bumper
overhangs. At the narrow entry, a true granular batter falls from the
unchanged road lip to each signed pocket's soil. It replaces only the two
near-vertical neck faces; the public walk table, curb and drive stay in place.
Climate, available run and the stable parcel seed vary the beds
and their non-colliding tuft layer. Native checks exercise both turn hands
and clearance to the actual raised curb triangles, without marking the
individual bays. Marking is only a contextual finish (`parkingMarkings`: 0 bare, 1 painted); it does not
change the occupied ground or a car's turning radius. No vehicle actors
are generated.

A **shared block court** can be planned before subdividing two adjacent
ordinary residential parcels. The pair must have an existing, uncut local
street on its own side, real sidewalk, same signed owner, measured level
dry ground, and two compatible apartment briefs. Existing named play areas,
commercial or industrial frontage, construction and separate driveways are
not consumed. Housing is rearranged before construction: family, number
of floors and entrance count are carried forward, not each wall position.
The two car banks and their one street entrance only commit together with
all original entrance-count equivalents, a continuous footway and an
independent play/lawn/rest court. In tight blocks the family court fits
between two door spurs; it never takes the car aisle. The optional native
configuration fits 6, 8, 10 or 12 full stalls from the real depth and demand.
That count is capacity, not a claim that every dwelling has a space.
The old full ten-space deck remains the fallback shape where already used.
[Native checks](../../../tests/integration/vector/russian-shared-block-court.test.ts)
exercise eight stall footprints, all five door paths and a finite-radius
turn with occupied stall envelopes in the existing Panel Estates editor
example, with paint enabled and disabled. No parked cars are generated.

[Demand estimation](estate-parking-demand.ts) groups only the actual served
homes, counts native entrance cores rather than door leaves, uses residential
floor counts and provider-specific flats per landing, and marks weaker
metadata fallback. Cost, centrality and retained transit influence the soft
design target; zero accessible supply leaves unmet demand, never a fake
parking node. An installed house or lot carries a separate `parking`
receipt with estimated dwellings, target, capacity, placed, unmet and
evidence quality, not a statutory quota or builder argument. The sample's 60 estimated flats
produce 26 target places, ten supplied, sixteen unfilled. Native tests exercise
compact-car wheel, body, walking and occupancy under both road ownerships.
[Family-yard checks](../../../tests/integration/vector/long-estate-yard.test.ts)
sample the real routes from household stairs across all three geometric
LODs, including default marked and bare asphalt, and check that ten spaces
remain reachable without entering the play area. A separate technical CPU
overview shows the preceding parking geometry only; no current Windows/
Babylon or vehicle animation result is claimed for the complete yard.
[Household entrance beds](estate-door-beds.ts) add small ground-rooted
clusters where there is unused space between a supported facade and its
private sidewalk. Each of the two stair-facing bars must already have its
own native set of certified footways and entrance spurs. A real foundation
and path bound the strip in width, and the actual stair spurs cut it into
separate intervals. The entry and its first 0.53 m beyond each side stay
clear. Choose at most two short, uneven beds per frontage without enclosing
it or replacing paths, walls, curbs, entrances or drive geometry. A mapped
bare patch, unsuitable season, protected land, insufficient gap or unproved
entrance vetoes the affected bed only. Ground and small shrubs keep the
same footprint at all LODs; the denser leaf stock is only Near/Mid.
[Native two-district checks](../../../tests/integration/vector/estate-door-beds.test.ts)
measure support and clearance at the actual four approaches, and verify
that a locally authored bare bed does not move any building or path.

### Staggered family estates with larger open lengths

A [room-first alternative](roomy-estate-layout.ts) checks a continuous
roughly 10 × 11 m sheltered family corner before choosing the positions of
its two existing-size apartment bars. It widens the longitudinal outdoor
space, not the cadastral plot or the distance between the parking rows.
The genuine curb cut, all ten stalls, rear crossing and both 1.94 m walk
courses stay in the same station. Positive reservations allow the native
seat-side lawn to continue on the same soil while preserving the separately
fitted play, sand or slide activity and adult seat. A hard pin, another land
use, unsuitable grade, an owner edge or a blocked strip retains the
ordinary long estate rather than stealing street or play rights.

[Native comparisons](../../../tests/integration/vector/russian-roomy-estate-layout.test.ts)
exercise seeds 162 and 273, including a neighboring road owner. No houses
are resized and no car is instantiated. The actual opposite-face overlap
falls by about ten metres, giving the existing pocket and rest area more
unopposed space. The transverse minimum is unchanged.

### Graded apartment lawns

The terraced apartment court uses the same terrain-colour lattice as
the flat court. Apply it before grading, not after: only the grass tops
carry that colour; cut faces retain stone. The pigment pass does not change
the surface or the vertices of any paths, steps or building pads.
Near and Mid share the soil swatch; Far retains only its mean tint.
Test camera: **Russian city · Kama hillside gardens**, Page X 1, Z 1;
look east at the apartment beds around (231.27, 147.43).

[Terrace trees](terrace-tree.ts) reserve at most one compact deciduous
crown per admitted apartment. A world-seeded opening and the lesser of
`plantCover` and `urbanDetail` leave other beds clear. Do not fit an
undersized substitute onto a narrow bed or an authored route. The native
trunk rests on the actual triangular top, not a bilinear grade or the
pre-construction hillside. Keep the whole measured canopy inside the lawn,
at least 21 cm short of the approach and kerb. Neighbouring stair cores
retain clear routes to the public walk. The two habits can share a neutral
bark chart without losing their separate silhouettes or foliage colours.

[Native checks](../../../tests/integration/vector/russian-terrace-tree.test.ts)
sample the occupied grass faces, compare all three native tiers and
Horizon stem centres, and exercise winter loss of foliage and an explicit
zero-plant control. In the same Kama case, inspect the upright by
(226.40, 140.51). This planting is specific to graded apartment fronts;
it does not extend flat courts or populate empty parcels indiscriminately.

### Planted edges at graded apartment entrances

[Panel terraces](panel-terrace.ts) on a surveyed modern Russian street
have a pedestrian connection, **not** a driveway. Where planting is
allowed, the optional `frontWalk` reserves 1.90 m along the public edge
(2.35 m on streets over 10 m wide). Keep each 2.40 m spur centred on
the real stair, right through to that walk. Return only the surplus on
either side to grass. Maintain the same grade break and trimmed ends at
skew junctions; do not extend over a corner or add a kerb across a spur.

An explicit zero `plantCover` or authored `parkPaths` setting keeps the
original paved layout. This rule does not repurpose a driving lane, change
a private gate or alter an ordinary flat panel court. [Contact tests](../../../tests/integration/vector/russian-panel-grade.test.ts)
sample both edges of each spur and the public join against the actual
road or junction, including an adjacent page owner.

### Rest turns beside a surveyed apartment entrance

[The landing rule](landing-rest.ts) nominates at most one middle address
per side of a block before clipping by page. A rejected address stays
empty. In particular, an authored park path network, zero plant cover,
a mixed-style boundary cutting the bay, a direct land reservation,
or insufficient sightline/grade can leave a whole row without a bench.

A free width of at least 4.10 m **beside** the outer stair path and a
released depth of at least 3.10 m are required. The actual occupied turn
measures only 3.50 × 1.95 m. It replaces a corner of the lower verge;
the full 2.40 m entrance route, public walk and upstream tree socket
stay in place. A continuous wood seat and sometimes a separate bin
share the native paving plane. The seat faces the public walk, not the
nearest window. The front strip stays planted rather than extending the
turn out to the street. Neither a vehicle bay nor an extra door is implied.

[Native contact tests](../../../tests/integration/vector/russian-terrace-rest.test.ts)
check the real foot and access triangles at three LODs, not the nominal
seat box. A seat may have a different **page** owner than the terrace;
its stable address remains the same.

### Screened crosswise apartment courts

A deep, narrower dry residential station can install two offset bars facing
across a common court, instead of requiring a vehicle bay or repeating the
longitudinal pair. [Screened court planning](screened-court.ts) leaves a 2.18 m
side entry past the front screen, ties it to the owned street apron and lays
one transverse walk feeding the four measured native stairs. The crosswalk
shifts away from the children's bay to make that bay deeper without narrowing
any approach. Sand play fits shallow courts; a larger clear envelope allows
active climbing. A separate seat addresses the same walk from the opposite
side. Both pads remove real corners where they can return unpaved ground
without taking the wheelchair arrival or equipment footprint.

This is strictly a pedestrian layout. It cannot consume a signed vehicle
approach, existing planned estate activity, L-court, protected land, return,
public programme, or manually drawn stock. The offset mouth must fall on a
retained at-grade span with at least 1.40 m of **actual sidewalk on the
receiving bank**. An apron alone, a shoulder or a walk on the far side is
not a pedestrian connection. Service, explicit zero detail, unsuitable
terrain and compact or split-owned receiving sites keep their original layouts. Whole camera-spanning geometry and unchanged street
ownership are not cropped at the page boundary. An unresolved apartment or
facility restores the original plan atomically. No cars, garages or animals
are implied by this lease. Follow the [native multi-seed contacts and refusal
suite](../../../tests/integration/vector/russian-screened-estates.test.ts).

A completed [screened court can plant its leftover ground](screened-planting.ts).
The full parcel still excludes the world vegetation sampler. Only the
original same-owner court can offer small irregular thickets and grass
tufts against its certified paths, stairs, foundations and activity
reservations. Author-owned, wet, steep, snowy or context-disabled bands
stay unchanged. Native World Near/Mid can add one atlas-free draw under
the remaining wire budget after earlier facade leases; cropped or Far
owners and refused offers retain the original result. It adds no collision
surface, vehicle stand, pavement or altered approach. The [signed packet
and placement checks](../../../tests/integration/vector/russian-screened-planting.test.ts)
compare three differently furnished blocks and the unchanged original mesh
and backing graph.

Native desktop image review and mobile timing are separate checks.

### Civic gardens, squares and play grounds

A modern Russian public garden inherits the surrounding soil across its
planted strips. Vertex colours sample the actual two triangles beneath
that point, including seasonal cover. Near and Mid use the terrain's 4 m
map phase; Far retains vertex pigment without an image map. The native
provider still has its own fallback finish outside a surveyed world.

This applies only to the soil of `play`, `square`, `pocket` and `walk`.
The cut under one of these lots and the swept paths, safety surface,
rest areas and approaches remain physical. The parcel is still a land
reservation, not a visible boundary drawn on the lawn. See the
[site checks](../../../tests/integration/vector/russian-yard-margin.test.ts).

### A planted loop between two public entrances

On a retained modern Russian footway the `walk` programme may curve around
a central stand of trees. This needs at least 32.5 m across the plot and
27 m behind the approach. It does not convert a ramp, through path,
cross-street return, pocket or play yard. Low-detail or explicitly cleared
sites keep their straight walks.

- `leftBow` and `rightBow` are local lateral distances in metres, resolved
  independently from the same address and capped by run and planting space.
- `leftSeat` and `rightSeat` are normalized stops measured from the back
  cross-path. Zero means no turnout. A passing bay follows an existing
  table; it is not a request to add another table or move the rear seats.

Entrances remain 2.45 m wide. The two paths, three soil beds and fitted
shade envelopes share twelve longitudinal spans, identical at all LODs.
The slab owner keeps the whole cross-section even when a tree is on the
next page. See [native sections and owner checks](../../../tests/integration/vector/russian-grove-loop.test.ts).

In temperate, planted loop gardens the native park trees can form small
groups of compact spreading or upright deciduous crowns. They share a
bark texture, not a pigment. Each varied root position stays with its
original page and the fitted crown must stay within its original cell.
Native tier fallback still applies where a crown would overhang.

An eligible median may carry two offset shrub drifts. They fit the
narrowest crossed sections and leave the centre clear for the roots.
These are one non-blocking occurrence on the real planted surface at
Near and Mid, not a new support. Far, snow-covered and fully dormant
gardens omit this understorey. Seating and table stops are independent.

### Opposed service garages

Only an already admitted modern Russian cooperative on an unencumbered
level street can turn inward. Six or eight existing doors become two
numbered banks without adding new cells. The pavement, banks and road
must have the same owner; ambiguous ownership, insufficient ground,
posts at the mouth or a missing street keep the ordinary solution.
Private cottage garages and short rows keep their existing plan.
An authored industrial or service reservation cannot share either bank,
its working deck, or its only motor approach: refuse all three together
before registering the cut. The land survey uses the actual tapered motor
outline, not the rectangular bounds of the apron. It leaves adjoining
soft soil and unrelated public walk shoulders, ordinary residential/mixed
zoning, and deliberately authored garages alone.

In the paired layout the central reversing strip allows 5.5 m of straight
backing from each door. A 5.6 m approach leads to a 3.8 m lowered opening.
The 1.9 m internal through-walk crosses that approach at the existing
landing level. It is not a change in public footway width. Beyond it,
the signed street builder lowers only the kerb; neither the driving lane
nor street graph moves. A street cut does not create a new traffic route.

[Contact checks](../../../tests/integration/vector/russian-service-court.test.ts)
measure the actual three native tiers in the two stock towns. On owner
(0, 1) the sealed top in seed 176 drops from 1,372.05 to 565.60 m²,
and the six-bay site in 101 from 876.88 to 450.34 m². Both install a
1.4 m public ramp rising 0.15 m. Door sweeps are surveyed against the
existing garage hinge model, not an assertion of interactive city doors.
Seasonal pigments and procedural stock are independent of gate clearance.

The garden sharing the first page still has its own exact mesh checks.
Before the garage change at `e7318a81`, its Mid/Near owner measured
8,212,228 / 10,996,644 bytes. Afterwards it measured 8,166,218 /
10,926,742. The unaffected seed 138 retained both owner snapshots
(7,257,838 and 8,916,432 Mid, 15,182,354 and 11,896,502 Near). Packet
lengths describe these fixtures, not a claim about frame rate.

### Surveyed filling-station approach

Existing filling stations are retained. A modern Russian automatic
forecourt can receive one driveway only when a retained ordinary road
and the actual pump aisle meet on the same owner. Reject hidden wedges,
wet or sloping support, utility conflicts, uncertain walk allocation and
nearby access reservations. The existing public footway keeps its width
and upper edge. The 3.8 m cut lowers the inner kerb, with a continuous
2.3 m pedestrian table behind it. Tram-front sites are not re-sited or
silently removed by this rule. Authored stations do not enter this
automatic socket survey.

AutoSim reads only the surveyed floor triangles and solid part ranges
for the complete, known filling-station provider. Bays remain open while
the island kerbs, columns, dispensers, kiosk, overhead canopy and price
sign remain real blockers. Incomplete station inventory and unrelated
providers keep their prior conservative envelope. Slab triangles do not
register a road or spawn lane.

For the existing ordinary-road location in seed 176, the cut meets
the 1.85 m native public walk, with a 150 mm rise from the road
to the court. The pump floor is 15 mm above that landing. The
[geometry tests](../../../tests/integration/vector/russian-fuel-mouth.test.ts)
verify actual contacts in all three native tiers and exact retained
tram-owner packets. The separate [Drive checks](../../../tests/integration/vector/russian-fuel-drive.test.ts)
span the road to a real dispenser bay with a 1.96 × 4.5 m chassis,
and exercise occupied volumes and fallback on separately authored stock.
These are deterministic contact tests, not a frame-rate or a whole-city
driving claim.


### Wide boulevards and walk banks

The [street survey](district.ts) uses the [existing selected diagonal](fabric.ts),
not a second road layout, to serve busier large districts with one wider
boulevard. Where real land, adjoining reservations or a drawn street rule
out its 18 m clearance, that leg retains its former collector width. The
same original stations lead into the native junction builder; a 10.6 m
collector, a two-lane neighbourhood road and a four-lane boulevard remain
distinct programmes. Four lanes here have a painted separating pair, not
a simulated island, and ordinary regional finishes supply the line colours.
An explicit Director route retains its own width. The shipped mixed city
example illustrates the 18 m cross-town section on both sides of its
regional seam.

[The signed walk survey](local-walks.ts) is shared by modern Russian and
American streets on supported flat ground. Low-use town edges may keep
one raised side; inside denser blocks both pedestrian landings remain
continuous. Cross-sections still reserve the exact original total width.
Authored routes, mixed-profile seams, slopes, railbeds and decks keep their
prior physical adapters. The shape and corner treatment remain the
existing measured [Routes stock](../../routes/roadway/README.md).


The role-based split takes inspiration from the [DOM.RF / Strelka
street typology](https://asi.ru/library/dom-rf-standart/198974/);
these are game profiles, not certified infrastructure standards.
More junction families, raised planted medians and graded walk pairing
require their own templates and continuity checks and are not implied here.

### Occupied-bank hillside walks

A surviving inferred **terrace passage** can give more sidewalk width to the
gentler bank with higher inferred residential frontage demand, without opening
a new road. The planner reads density, centrality and cost context: it does not
count occupied houses or read who lives there. [Terrace bank fit](local-walks.ts)
runs after [the signed hillside swap](weave.ts) picks its physical receiving
junction. It uses the same [2 m vertical postfit lattice](street-lift.ts) as
the actual road and curb. Five measured frontage stations respond to the
existing regional, residential and terrain context; a one-off high-demand
station, an authored bank setting, water, a protected site or a steep approach
leaves the original cross-section in place.

The approved stock remains 8.8 m across overall: 1.80/1.40 m sidewalks, two
2.55 m motor lanes and two 0.25 m shoulders. The receiving side never loses
the 1.40 m court/driveway landing. Roads, junction ownership, rail and bridge
cross-sections, the published grade, and user-drawn strokes remain on their
existing adapters. This is a game street profile, not real infrastructure
design guidance.

Inspect **Kama hillside gardens**, signed page **2:-2**, and compare with the
authored North-road and the **Western hillside quarter**. The [stock integration
test](../../../tests/integration/vector/russian-terrace-sidewalk.test.ts) checks
road and adjacent junction contacts on both sides of each signed mouth at the
three native levels of detail.

### Compact private garden boundaries

[Private boundaries](private-boundary.ts) can close the side and rear
edges of an automatic compact modern Russian house that already has its
two front fence sections and a measured [kerb-to-door path](village-gates.ts).
The existing opening remains fully usable; the feature never changes public
sidewalks, driveways, houses or terrain. Existing solid sheet or timber fronts
provide the two outer pier sockets. Lighter wood palings or open metal bars
return along the two sides and the rear using the native [fence
supplier](../../streetscape/fence/README.md). Every join has one upright
owner, including corners and native five-bay course breaks. Mid uses
[solid square rail and paling sections](private-fence-stock.ts) derived from
the exact extents of their native parts; it neither hides bars nor flattens
the opening into an opaque sheet. Near keeps the bevelled top rails,
original posts and shoes, using square sections only on the thin lower
rails and pickets. The existing front panels and Far remain native stock.

The first eligibility scope is flat, dry, same-page compact plots. Planting
shoulders, mixed reservations, steep ground, another plot or public course,
and missing front/gate stock reject the whole return. Native skirts remain
part of the existing street or paving, not a new foundation. The boundary is
part of generated geometry; no new moving gate control or gameplay collider
is installed here. As with other visual fixtures, built polygon support, not
a map label, is the authority. The slope-hosted detached gardens and actual
welded mesh are outside this increment. See the [native yard
test](../../../tests/integration/vector/russian-private-boundary.test.ts)
for clearance, ownership, crop and LOD evidence.

Both these village returns and the independently split two-home sector use
[straight physical fence courses](private-boundary.ts). Segment at every
actual turn as well as after five bays: an occurrence has one rectangular
movement proxy, so a curved or L-shaped batch would otherwise make empty
interior ground solid. All original stake positions and entrance widths
are retained; the preceding course still owns one shared corner post.
This changes the installed bounds of each generated fence occurrence,
not the placement of the house, parking/garage or public route. An
explicitly authored hinged fence remains its own occurrence. See the
[native resident collision checks](../../../tests/integration/vector/russian-private-fence-turns.test.ts)
for real corners on two district families, a readback of retained solid
rails, and independent authored access stock.

### Authored park shortcuts at an outer street

An explicitly authored Field with positive `parkPaths` may retain the optional
park-facing sidewalk of an 8.8 m local street. The street survey must see the
same allowed park at two adjacent stations along the complete run. It does not
reserve a new road or change a Director's explicit zero. Established dual-sided,
American and unmarked streets keep their existing selection rules and width limits.

A through shortcut still needs two real, signed **facing** walks. The bank across
the carriageway is irrelevant. If a deliberately marked field instead has exactly
one adjacent drawn street, a shorter curved promenade can leave and return to
two separate sockets on its park-facing sidewalk. It bends inside the available
land, rather than painting a rectangle on the field. The same sidewalk, grade
and parcel checks apply. Where two street sources already bound the field,
removing a facing sidewalk will not produce a substitute loop. No extra editor
control or implicit park is added. Existing protected land and water setbacks still apply,
and explicit industrial or transport-service contours block the occupied trail.
If its requested road connection is unsafe, a park stays unbuilt there rather
than placing a path up to a live lane. Native grading and aggregate finish are
unchanged.

The [River Town regression](../../../tests/integration/vector/russian-park-frontage.test.ts)
exercises the original authored drawing and a second seed with no northern
host, the two real north road sockets, the separate southern path, and the
explicit side-zero override. [Single-frontage checks](../../../tests/integration/vector/russian-park-walk.test.ts)
compare broad and compact drawn parks, sample both physical mouths and preserve
the sidewalk and street bytes.

### Residential front gardens

A private walk-up can use the signed pedestrian bank of a retained local
street, not the opposite sidewalk or a hypothetical future driveway. A short
approach to the corner leaves the end lawn open and tucks the sheltered shrubs
towards the wall. Farther from junctions the bands reverse, leaving pockets
around seats. A service cut, through corridor, industrial reservation or
unserved address gives no planting rights. These are pedestrian front gardens,
not off-street parking or replacements for the public walk. On three-stair
fronts, the outer street fittings occupy separate shoulder intervals beyond
the stairs. A tree and its raised planter move as a pair, never leaving a
planter wall across the pedestrian lane.

The [signed entry regression](../../../tests/integration/vector/russian-three-stair.test.ts)
exercises a corner (176), a sheltered local address with a bench (194) and an
unserved frontage (162). Paths, actual native blockers and foliage are tested
separately. The optional Near and Mid understorey shares the existing brush
material and is non-colliding. Far, winter dormancy and zero-detail or bare
planting masks retain the original pavement.

## Raised neighbourhood feeder crossings

An automatically generated, dry Russian 10.6/10.6/8.8 metre T can carry a
pedestrian-priority table on its narrow existing feeder. This is not a different
topology: all original corridors, tyre widths, collector junction stock and
sidewalk elevations are retained. First require the ordinary feeder crossing,
then verify its two walking banks, an actual straight feeder, neighbourhood
context, and one owner for both the receiving road and departing zebra. Include
signed existing driveway, street utility, authored feature, terrain and rail
vetoes; don't move them to fit. Where the feeder is unsupported, keep the same
ordinary lowered crossing.

The actual wearing surface rises 0.15 m to the retained walking datum. Two
smooth native ramps preserve the untouched sockets. Paint uses the same
indexed wearing surface, and a successful replacement physically removes the
old feeder zebra and lowered pads. Resolve the replacement provider before
changing the old junction; a declined build leaves both entirely intact.
Through arms or protected junctions that never qualified are unchanged.
The native acceptance fixture covers two real editable maps and an independently
authored control. It checks old route ports, physical tyres and both walking
banks at every geometry LOD rather than relying on markings or a flat decal.

### Walking edge between homes and a workyard

On an inferred, flat modern Russian local street, an explicitly residential frontage opposite a continuous industrial or service frontage can put the existing walking space where residents will use it. A compact lane with one footway turns it toward the homes; an already shared lane remains shared. On paired streets the work side retains a raised band, while the housing bank receives the balance of the same total pavement. The two sides can mirror. Lane count, vehicle width, shoulders and outer street envelope are unchanged. This is not a sidewalk design standard, a new crossing, or a driveway.

Both land uses must own continuous six-metre-deep strips between the turning mouths. A site touching one corner is insufficient. Authored roads, explicit walking demands, other regions, park frontages, slopes and protected land do not opt in. Regional context: [Motovilikha in the Perm Museum of Local Lore](https://old.museumperm.ru/exhibition/61/) and [Samara State Technical University research on the residential quarters of Bezymyanka](https://journals.eco-vector.com/2542-0151/article/view/54053); the measured widths in this planner are a gameplay allocation, not widths taken from either reference. The geometry is checked on generated settlement/service and city/industrial sites, with both orientations, signed owner and neighbour plans, and the actual road/footway contacts in a Mid-LOD owner packet (no image claim).


### Reusing a clipped industrial corner

A flat Russian urban block sometimes keeps two perpendicular local street banks,
but a single depth axis leaves the properly signed industrial corner vacant. The
ordinary plan keeps its priority. Only a completely covered industrial site with
no existing building, park, woodland, hard pin, crossing, or authored zero-density
mask can receive one compact warehouse or workshop. Use the retained street and
the ordinary light-workyard street table: just one kerb and sidewalk splice, with
no carriageway, rail or new street. The physical block owns the decision once;
no neighbour can subdivide the same corner differently. Width, position and
stock depend on the measured surviving approaches and the town seed.
See the [native contacts and exclusions](../../../tests/integration/vector/russian-corner-workyards.test.ts).

### An inhabited border on a wide inward court

A certified inner apartment courtyard can place two or three low resident
planters on the outboard side of its play slab, when a continuous inside foot
strip remains and the planter boxes clear the full reserved play volume, the
bench, existing lights and the approach. Wider shoulders permit another
separate bed. Courts choose length, offset and timber or masonry stock; dormant
planting retains the same bed footprints. Check the original owner, protected
sites, dry level support and actual native planter triangles. If any bed does
not fit, keep the already installed facilities: the garden is never a reason
to reroute or narrow the approach or the signed motor yard. No new paving or
parking is produced by these beds.


### Footways on reclaimed street mouths

A generated residential feeder that survives as a shorter link to a drawn
avenue keeps its original physical walking bank, even when its bearing is
reversed to reach the new T. This also keeps the wider side of a pair and
holds any zero-width bank at zero. The change concerns only an existing
inferred connection to a Director road inside a modern Russian context.
Macro corridors keep their existing frontage recipe. It does not reserve a
new tap, move the Director's avenue, narrow traffic lanes, or change the
existing rules for crosswalks, water, rail and protected land.

The [signed feeder regression](../../../tests/integration/vector/russian-feeder-walk-orientation.test.ts)
uses two editable city layouts with distinct avenues and opposite old walking
banks. It compares owner and neighbour recipes and checks both real pavement
sockets in the native results at Near, Mid and Far.

On level modern Russian blocks, a recovered [side street](access.ts) cannot
pass through a drawn collector or parallel frontage street to reach a more
distant road. Activate this rule where its original chord meets distinct
Director-drawn roads at least 8.8 m wide, including a pair of ordinary
collectors without a boulevard. Width still governs the actual junction
setback, not whether a reachable kerb may be overpaved. Resolve each end
independently to the first actual corridor; then
apply the normal dry-bank, minimum length, clearance, retained-lattice and
tap spacing checks, together with a sweep of the whole new arm against other
corridors. If the nearest route cannot support a real mouth, omit the
optional recovery at that end instead of paving a phantom junction.
Authored centre lines and lane allocations never move. Elevated rail and
mixed-style boundaries keep the existing constraints. A single authored
street, sloped layouts and other regions retain the normal recovery rules.
The [layered road access checks](../../../tests/integration/vector/russian-layered-road-access.test.ts)
measure both tyre tracks through the genuine turns and through lanes across
signed owners, and keep the original walking kerb where a second mouth
cannot fit.


### Quay splices keep existing collector clearance

A neighbourhood diagonal near the shore must leave enough length for both
original street sockets. The planner indexes all admitted base streets at their
actual widths, then checks the junctions changed by a direct arm or fitted T.
Narrow approaches contribute their true angles. For a fitted T, both new
halves of the receiving street count. Leave the old route if any new piece
cannot fit or a previously viable connection would fall below the normal
two-metre minimum.
The ordinary water, frontage, reserved land and trim checks are unchanged.
The [shore stitch regression](../../../tests/integration/vector/shore-stitch.test.ts)
measures a retained inland collector, both native sockets and unchanged shore
path connections across signed observers and geometry LODs.

### Walkable green gaps in residential rows

A vacant Russian residential frontage already reserved as a spinney can
receive a quiet gravel walk. This does not turn a private yard, an authored
park, a shoreline, or a gap at the edge of buildable land into a park. Use
the same retained frontage apron, a level real street with at least 1.45 m
of facing footway and a surveyed dry foundation. A work-zone overlap, a
hard pin, significant relief, no planting, low detail and authored park
control (including zero) all take precedence. Existing roads, trees and
parcel ownership remain in place; only the grass fans that could cross
the new walked space are trimmed after the provider succeeds.

The [grove survey and stock](grove-path.ts) fit a 1.95 m compact turning
route or a 2.45 m longer approach leading to an off-centre wooded room,
depending on the available physical depth, width and stem clearance.
Only the entry is at public sidewalk level; the main walk drops to
7.5 cm above the existing ground, preserving the planting on both sides.
Inspiration: the smaller green spaces and path networks in [Perm's
municipal photo archive](https://book.gorodperm.ru/parks), not dimensions
or layouts copied from a specific park. There is no through drive or
second cut. Geometry uses procedural gravel and one draw at all LODs.

[Native contact checks](../../../tests/integration/vector/russian-grove-trail.test.ts)
use two different seed layouts of the editable Hillside Homes drawing
with Russian region and level ground, comparing actual native road and
apron joins, turning depth and bench contact, plant exclusion and a
local editor veto. The test-specific seeds do not occur in the planner.

### Authored T junctions before optional approaches

In a modern Russian context, a drawn road ending at the subdividable interior
of another drawn road already has a receiving junction. The optional approach
pass leaves that terminal in place instead of adding a fourth arm, which could
consume the adjacent avenue spans through the normal junction setback. This
uses the native segment intersection and signed station checks, not overlapping
road widths. Free ends, explicit four-way junctions, the American rules and
physical diagnostics for genuinely too-close junctions are unchanged.
The [authored avenue regression](../../../tests/integration/vector/russian-authored-avenue-terminal.test.ts)
checks the actual editor road geometry and native wheel contact on 12, 18 and
24 metre avenues crossing contrasting neighbourhoods.

Free ends can still seek a nearby generated junction. A voluntary continuation
of a drawn modern Russian road may cross another fixed corridor only if
the crossing has a real junction and the proposed extension still has room
for both of its original junctions. A sidewall graze or a competing cut is
refused; the planner may still choose another generated node. This never moves,
widens or reduces an authored street, or suppresses an authored crossing.
[District terminal regression](../../../tests/integration/vector/district-terminal-clearance.test.ts)
exercises both surviving authored streets from River town and a moved terminal
in the editor's mixed district using installed native wheel-bearing surfaces.

When two opposed local connections create adjacent T junctions, the same
bounded longitudinal allowance applies to an existing four- or six-lane
through section. The ordinary 2.025 m join and 0.28 m maximum per-mouth
recovery are unchanged. The two sides may neither consume the same
clearance nor shorten a third competing approach. Nearby waterways,
protected land, steep or foreign banks, rail, and genuine insufficient
spacing remain refusals. Only the contact station changes, not the
editor's geometry or the allocated lane/sidewalk width. See the
[six-lane native regression](../../../tests/integration/vector/six-lane-staggered-access.test.ts)
for real tread and footway contact, opposite-side/rotated editor layouts
and the preserved refusal states.

### A turn at a true neighbourhood road end

When the centred turning fan at an actual straight, level modern Russian dead
end would intersect a retained road, a splayed throat can shift the *same* 6.2 m
turning radius to the available flank, by 1.2 or 2.4 m. The existing motor and
walking mouths do not move. The planner also needs clear flat bearing and a
physical verge to any nearby retained carriageway; a protected park, required
placement or already accepted centred turnaround is never evicted. It does not
connect roads or cross railway/bridge reservations to obtain more room. Only
matched, usable footways share this stock, and no traffic spawn is added inside.

The [admission](turn-head.ts) and native/Horizon graphics use the same local
contour and stock. The [native road-end checks](../../../tests/integration/vector/russian-turn-head.test.ts)
measure both types of socket, tyre and walking contact in industrial seed 39
and the mixed market drawing, including a nearby reserved-green rejection.

### Walking across a whole civic green block

A broader authored `Field` with positive `parkPaths` may connect its two
distinct drawn, at-grade streets with a metre-scale public spine. The two
facing sidewalks must exist: nearby road centre lines, private driveways,
steep terraces, crossings and tram alignments cannot receive the passage.
An existing short shortcut, a true single-frontage return, and all
protected or reserved uses take precedence. No new editor control is
needed. The spine is not an implicit park in an unmarked lot.

The [survey](park-walk.ts) considers an opposing pair on a field up to
112 m across. Mouths are 30–63 m apart, with the curved passage capped at
68 m. Larger areas retain the established short-path planning. Long parallel frontage can support a direct
3.2 m civic route. A narrow, skewed arrival uses the 2.4 m curved route
instead. The interior of each swept course stays inside the authored
field, including along a concave edge. Only the small public-mouth
transitions can extend to the real kerb. Industrial, Service, zero-walk
or region overlays, existing leases, wet ground or exposed cuts can
refuse the whole route, never just one half.

[Native procedural gravel](park-walk-paving.ts) uses one mesh with 24
sections at all three LODs, on the dry ground. There is no wide
terrain slab, plaza prop package or new roadway crossing. The visual
reference is the use of green public circulation in the [Perm municipal
parks photo archive](https://book.gorodperm.ru/parks); these are measured
engine fit values, not copied park plans or engineering code dimensions.

[Generation and physical checks](../../../tests/integration/vector/russian-park-spine.test.ts)
compare parallel and oblique authored blocks, both existing street
meshes, all three LODs, seam ownership and work/quiet/sidewalk vetoes.

### Furnished recesses outside a long park spine

An equipped authored green block (`parkPaths >= 0.82` and at least 0.65
resolved detail) can reserve one or two off-line resting places. It
keeps the plain spine if the public programme, available ground, or
surrounding uses cannot receive a bay. A 34 m minimum chord leaves room
for two separate interior station bands, well away from the street
mouths. Seeded station addresses and side preferences choose staggered
positions; the actual perimeter can refuse one or force the other side.
Quiet greens and shorter primary connections keep their unobstructed
plain deck, not a row of unauthorised furniture.

The [bay courses](park-spine-bays.ts) flare 2.45 m outside the existing
2.4 or 3.2 m through band. Each supported pad brings a native bench and
bin, with the paved standing space facing the through band. The public
mouths, original route ID, anchor and page owner stay fixed. No bay
releases land from another park lease, changes the sidewalk or changes
the terrain. The entire widened ribbon is re-surveyed against existing
uses, water, protected land, cross-lot vetoes and actual bearing before
the two provider slots are laid. The geometry is replayed from the same
compact parameters at each LOD without an extra paving mesh.
Contemporary references include the walk and rest areas in
[Perm's municipal parks archive](https://book.gorodperm.ru/parks) and
[Samara's Dubovaya Roshcha square](https://visit-samara.ru/places/square-oak-grove).
These are circulation ideas, not site plans or prescriptive dimensions.

### Planted riverfront reaches and open outlooks

An admitted authored river promenade keeps its clear width, curbs, gates
and lower grade contacts. The [river nursery](promenade-bank-stock.ts)
composes young stands, taller shade trees, irregular copses and open
outlooks from corridor addresses, plant cover and season. The same
[native course profile](promenade-paving.ts) signs both the pavement and
the root footprint. The existing supplier fits the actual canopy from
quantized stock, above the unobstructed through way. Street-side
boulevard planting is unchanged.

The [dry riparian shoulder](../terrain/river-shoulder.ts) adds
landscape-scale soil variation and small native sedge and brush clusters
between the two terraces. It may not occupy the lower walking shelf,
road, upper path or water. Explicit vegetation and riverfront opt-outs,
protected uses and winter remain authoritative. Neither system changes
the grade, roads, terrain topology, or waterfront zoning.

[Perm's parks archive](https://book.gorodperm.ru/parks) and
[Samara's planted Dubovaya Roshcha square](https://visit-samara.ru/places/square-oak-grove)
inform the alternation of shade and open passages, not dimensions or a
copied city layout. [Native checks](../../../tests/integration/vector/russian-river-promenade.test.ts)
inspect the vegetation, sidewalks and the underlying terrace together.

### Seating under a public square canopy

A square already assigned a fountain can instead become a shaded meeting
place when the public approach is certified. The compact court has a
one-bay open trellis with one bench and a free side. A deeper district
court gets a two-bay room with seats facing each other. Both have a
2.2 m open aisle from the gate into and through the room. No additional
land, car access, private bench reservation or park ownership is implied.

The [survey](square-retreat.ts) checks both tips of the parcel's own
lateral return on the real sidewalk bank. Unserved or directly road-facing
squares keep their original programme, as do protected, graded or wet
land and a locally quiet strip. Terrain grades and other square stock
stay as before. The trellis reuses the native public space provider.
Its square has the same slab outline but adjacent walking courses share
their top edge: two Near bevels would make a small unsupported notch.
Planting and the outside kerb retain their existing construction. A
missing roof, bench or floor restores the earlier fountain, never a
partial room. Civic statues,
terraces, and squares in other regions keep their earlier options.

The [Pushkin Square municipal concept](https://sgpress.ru/wp-content/uploads/2024/03/62_30032024.pdf#page=21)
provides a reference for an open public trellis close to a paved pedestrian
approach. This generator's dimensions are surveyed game-space fit values,
not a copy of that design. The [native tests](../../../tests/integration/vector/russian-square-retreat.test.ts)
check the real aisle, both doorway layouts, access across signed page
owners and a narrow author override.


### Raised planting beds beside bridge approaches

The existing high-bank walks keep their structural 23 cm height. Only
the exposed landward long edge of a Russian bridge-bank planting bed
inherits the nearby soil albedo, with a seeded transition about a metre
inside the bed. The inland vegetation and plaza furniture remain
where the signed bank survey placed them. The 3.2 m through walk, bridge,
rail, water, spill protection and banks of other regions are unchanged.
The finish uses the same procedural verge sampler as a service yard,
with no additional mesh and at most 4 KiB of albedo per Far bed.
[Native comparisons](../../../tests/integration/vector/russian-turf-contact-tint.test.ts)
check actual sampled colours and physical bearing on both signed banks.

### Family fittings for a zoned roomy estate

An explicitly authored modern Russian residential or mixed-use district
can give a certified roomy estate a second play approach from its existing
1.94 m walk. Affluence ranks two complete fittings: a swing and sandpit
or a slide with a shaded recess. Usable land, bearing, clearance and the
door-side opening decide what can actually fit; seed and viewer LOD do
not select the programme. The alternative preserves the position of the gate, existing seat, planting, useful lawn, parking, doors and street connection. The original play surface, approach and sitting pad are regraded together with the new fittings. Sweep reserves stay clear; only the real fittings, landings
and new path fragments get narrow native surfacing. This preserves a
continuous strip of turf at least 1.25 × 4.2 m rather than raising the full
garden. A 2.85 m ramp connects the original 23 cm walking bank to a 3.5 cm
inset surface. Exposed corners soften toward the ground; edges against
other floor fragments keep their exact shared bearing line. Walking,
quiet seating, sand and fall surfaces share that grade, not their finish.
Mesh colours describe aggregate and edge wear only, never baked light. A denied or incomplete fit leaves the original play stock intact.

[Planner bounds](../../../tests/integration/vector/estate-family-kit.test.ts)
measure the real stock at all LODs, including its swing envelope.
[Native owner tests](../../../tests/integration/vector/estate-family-installed.test.ts)
cover both district programmes and read bearings and connections from
the game ground sampler, a neighboring owner, the compact fallback and a
roomy estate without authored zoning. No visual or vehicle test is implied.

## Destinations inside retained woodland

[The local grove planner](grove-destination.ts) considers the actual
existing green, its trees and its street access. It may connect two
independent native sidewalks when the measured new route materially
shortens the real detour. A kerb, roadway or nominal mapped width is
not an exit. It never sends both ends back to the same sidewalk.

Elsewhere a wide wooded site can support several resting places. The
planner fits the bench footprints under retained mature crowns, keeps
the 1.82 m walking strip clear and may face benches inward across a
real turning area. The end of a grouped walk is trimmed immediately
past the occupied clearing; there is no unused strip just for a
shape. An inward-facing pair uses only the supported paved extension
its actual feet require. Tighter areas may instead have a single
compact rest or two small irregular shoulders, and unfit areas remain
natural. None of these outcomes is forced by a seed or a fixed count.

Signed world-space sections preserve the existing road and every
woody plant. The path meets inspected sidewalk triangles, comes down
from the native kerb lip within the checked maximum five-percent
slope, and provides a flat base before any seat. Only intersecting
grass tufts may be removed once the complete optional packet is
accepted. Streets and flows, authored parks/private/work leases and
woods, existing accesses, grades, wet ground, protected land and the
owner boundary remain prior claims on the land.

One continuous indexed aggregate path has 192 triangles on compact
routes, up to 336 for longer woodland walks. Each wood bench uses its
native mesh provider's 1,312 / 640 / 320 triangle LODs and shares the
same geometry buffers with the other benches. No lighting is baked.
In the original River Town drawing, the 38.88 m route links three
occupied rests, six bench poses and a terminal opposed pair across
a proper turning space. The independent Mill drawing fits five and
uses an opposite pair in another orientation. Unsupported plots do not
receive a bench or a return loop.

[Native coverage](../../../tests/integration/vector/street-grove-pocket.test.ts)
tests both whole-woodland plans at all three LODs, their genuine sitting
and turning floors, a separate sidewalk route, the narrow-side access
denial, explicit park controls, a compact site and an actual small
settlement. Existing roads and native stock are compared against the
same map without the optional feature. The signed service-court
replay at 8,594,960 transport bytes is identical either way, separately
from the live 16 MiB page bound. QA can compare a known baseline with
`openVectorGeneration(map, { groveDestinations: false })`.

### A quiet residential pocket drawn inside a larger city

A local density of 0.32–0.53 can request a row of ordinary small plots without
changing the parent city's measured block spacing. An existing quiet local
street still owns its native cross-section. An explicitly quieter Russian
frontage can make the previously lost residential allowance without another
row, any wider lot, or a street grid redraw. The same seeded vacancy lottery
retains open gaps and the usual occasional one-storey corner service.
Unspecified density, absolute zero, industrial and service land, foreign or
historical compounds and the outer countryside keep their existing rules.

A new offer must fit throughout its complete lease and any street lip.
The same exact area survey as the other signed planning controls catches
a narrow or fully enclosed different-density or regional override that
four corner samples would miss. The existing wet, road clearance and
reserved-site checks still apply. No new garage, parking or Builder option is
specified here. [Native tests](../../../tests/integration/vector/russian-authored-private-density.test.ts)
cover two existing signed Russian worlds, two LODs, real road sidedness
and nested opt-outs.

## Four-lane collector fallback

The modern Russian street survey can enlarge one existing two-lane collector when a city has
no built wide avenue or interchange and the existing graph can sustain the extra capacity.
The complete signed catchment selects one unbroken run of three to five retained blocks.
Each end must already feed at least two continuing streets, including a collector. The centreline
and graph are unchanged; 18 m native stock widens the driving surface and keeps raised walks.

This is not a new road or a local viewport-width override. The derived pavement and junction
mouths must avoid every protected lease, shore and rail approach; every neighbouring mouth
keeps its usable clearance. A functioning native filling-station entrance protected by the old
driveway survey causes a reroute of the capacity choice, not removal of the business.
The reallocated section feeds parcel siting as well as mesh projection, so new kerbs do not
reject all the existing frontage candidates by continuing to measure against a stale width. Historical land, relief, small settlements, existing wide authored
or inferred routes and unfit local layouts keep their original sections. A local admission cache
records the exact reservation signatures from the full city catchment, not just the camera tile.
Native World tests verify wheel contact in both directions, including 2↔4 transitions on two
unmodified city seeds whose selected corridors cross different signed page boundaries.

## Grocery collection and café terraces on a genuine local street

[Neighbourhood errands](neighbourhood-errands.md) divides oversized plain
forecourts into purpose-built arrival and activity space in established
residential catchments. The original storefront and road remain intact.

## District park rooms with separate play and activity areas

[Park rooms](park-rooms.md) can give a deliberately equipped modern Russian
park a real family court or a larger ball-practice and recovery compound.
Both connect to the already admitted promenade without changing its route
or borrowing land from an adjoining residential plot.

### Walk-in houses on the edge of a dense ward

Some small homes survive just across a local street from taller apartment
blocks. The previously selected **house** keeps its signed address and
land envelope; the new work is strictly for the plot and its actual footway.
Only an unpainted, inferred low-rise bank near the apartment fabric can
replace its generic paved pad with the native garden pad, front gate,
fence, and eligible plantings. Allow either timber or metal, leave no
motor opening, and keep the existing frontage path from the porch straight
to the correct sidewalk. The road and any already signed parking lease
always win. Native contact is regression-checked on both sides of page
ownership, not just visually in the editor.

![Seed 138, before: a detached house stranded on a generic paved pad](estate-edge-before.jpg)
![Seed 138, Mid/HD: the same private address in context, with its own gate and sidewalk connection](estate-edge-138.jpg)
![Seed 573, Mid/HD: a different home with its planted edge, across the local street from mid-rise housing](estate-edge-573.jpg)

### A use for the back of private yards

For some enclosed, walk-in houses in an editor-drawn Russian city, a
short walk from the existing gate can continue around the quieter side
of the house. The entire signed passage is checked against the real
surfaces and envelopes of the fences, house and existing plantings in
all three geometry tiers. Parking, vehicle entrances and the main
street are not moved.

Smaller growing yards can take a two-bay greenhouse or a trellis. Wider
gardens can take a longer greenhouse and three beds facing a common
landing. With less cultivation a wide enough yard can use a simple
person-scale tool store instead; other parcels keep a seat or stay
open. These are fitted options, not a row of required props, and the
editor's authored land use remains in charge.

![Seed 138, wider kitchen garden and the pedestrian approach around the house](rear-walk-138.jpg)
![Seed 176, several of the smaller gardens among different private houses](rear-walk-176.jpg)
![Seed 138 at lower cultivation, the same address with a tool store and wheelbarrow](rear-tool-138.jpg)
