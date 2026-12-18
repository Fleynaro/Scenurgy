# Streets and tramways

The renderer consumes the same surveyed street reservations at each distance; rail
is a component of a route, not a second independent road layered over it.

- Automatic service is inferred from a bounded survey of the same *retained*
  public collector streets used by ordinary road projection. It prefers
  connected, high-demand districts; it may be closed or open. There is no
  polar template. Authored tram lines override inference. No passengers,
  simulated vehicle or timetable is part of the generator.
- For an exact alignment, draw **one** line of role `tram`. It owns the entire
  street. A second road along the same axis is redundant. Coordinates are metres.
  Repeat the first point as the last to close a circuit. For a through line,
  leave the ends distinct: real open ends receive a reversing crossover where
  length allows. A streaming boundary is never a terminus.
  At grade, use 10.6–24 m total width (default 12), omitting height or giving
  it as zero. To elevate, give a rise of 6.4–9 m and an avenue 18–24 m wide
  (default 20). The line starts and ends on street level. It needs at least
  `40 + 40 × height` metres: two 20 m level tips and two eased approaches of
  20 rises each. More length extends the level central viaduct.
- A junction cuts the physical road but never resets the elevation curve.
  Frame stations are measured on the original polyline. Tangent-matched
  quadratics carry the two 1.435 m gauge pairs through trimmed junctions.
  Spread turns greater than about 43° over several control points. Keep
  intersecting streets on the level portion: low rising cross-sections and
  intersecting overhead decks report issues rather than spawning a column
  in a traffic lane. A change of height is not a rail switch.
- The two rail-head pairs and supporting civil works survive near, mid and far
  representation. Far omits poles and other small fittings; the horizon
  retains the elevated span and both rail traces. The local `urbanDetail` value controls optional
  furniture; the supported curb stop adds a low tactile strip and a flag.
  On a street with one lane per direction shared with the tram, two native
  sidewalk end ports on that side and continuous walk stock from one mouth
  to the other certify access to the stop. Its marker and post must also fit
  outside the signed carriageway on the real sidewalk faces, leaving a clear
  1.2 m walking route beside the real contact-wire mast feet. If a mast
  occupies the default spot, the marker moves along the same curb or is
  omitted if no clear placement fits. This is access to a curb waiting point,
  not passenger boarding or traffic automation. Across an extra motor lane or without a
  certified walk strip, no stop is offered; the rails and road are retained.
  Steel and concrete are separate indexed batches (at most two added draws
  per occurrence before scene batching). Per-part index ranges identify the
  fittings. No emissive scenery, artificial shadows or painted illumination.
- For eligible large downtown crossings, a raised expressway crosses a
  collector without a graph vertex at the intersection. Two or four outer
  directional bypasses connect receiving streets before the climb, preserving
  eight external sockets. A generated service never follows a freeway slip.

### Recover a genuinely missed curb stop

In a flat modern Russian automatic service, a native stop can be missing
even when the following block has a continuous walk and two shared vehicle
lanes. A [bounded signed survey](tram-stop-recovery.ts) verifies the whole
service chain first. It considers the original optional stop intervals
before asking for another waiting point. Only a gap of at least 520 m
between already certified stop pairs can obtain one extra pair, at least
170 m of line distance from the complete neighbouring stop spans.
The most balanced eligible location is selected before owner clipping.
A disconnected survey, short gap, failed curb or a road-owner driveway
keeps the existing service untouched. Nothing changes the original flags,
track geometry, station spacing in already served areas, or authored routes.

The signed owner still re-runs the original exact curb, walking and mast
fit at its actual LOD. The recovery bypasses only the pre-existing
rough spacing phase, not any physical test; both directions must fit
together. Far keeps its ordinary omission of small fittings. A larger
road needs a separately designed boarding facility, not this stock.
The [recovery gate](../../../tests/integration/vector/russian-tram-stop-recovery.test.ts)
checks signed load order, actual contacts, the two legacy neighbours, an
authored cross-river service and a normally served automatic avenue.
The given spacing is an editable world's generation choice, not a real
timetable or claim about official public-transport accessibility standards.

## Scope and verification

`tests/unit/vector-transport.test.ts` probes directed reachability, refusal of
a stranded ramp cycle, terminal count, maximum road grade and clearance at
three LODs. `tests/unit/vector-transport-rail.test.ts` checks signed-page
chainage, rail positions and heights in the actual indexed meshes, the rise
gradient, lower wire and upper girder clearance, separation of piers from
junctions, density/era filtering and rejected line placements. Inspect the
Tram boulevard preset from both deck level and the curb, not only overhead.
`tests/unit/vector-transport-ring.test.ts` reconstructs the connected graph of
both editable and generated rings from the endpoints and incoming tangents of
all pieces over signed pages. It also checks that an open route produces only
two reversing ends. Review both sides of **Market tram ring** and its horizon
projection; the route crosses a through street twice.

This is a visual transport layer for the generator. No timetable simulation,
rail vehicle, NPC, dedicated collision model, powered mechanism or dynamic
damage claim is implied. A station marker is an identification panel, not
a live information feed.

References: Toronto's [King Street public realm](https://www.toronto.ca/services-payments/streets-parking-transportation/transportation-projects/king-street-pilot/public-realm/)
for stopping-space separation and the [Houston NHHIP aerial material](https://www.txdot.gov/content/dam/project-sites/nhhip/docs/appendix-d-other-media.pdf#page=20)
for separated approaches. Geometry is original, not imported from the photos.

## District fabric and service survey

Every prospective intersection has one address. Broad shears over adjacent
bands shift *all* incident streets and the corresponding parcel corners together.
Near an inlet a symmetric, block-scale stencil uses signed shore distance;
on a low-rise hillside the terrain gradient eases the approach around a crest.
The dry-bed and protected-area checks run **after** the shift. Major nodes and
the axes feeding an interchange remain fixed. Residential superblocks filter
some secondary links in a common direction, creating T junctions. A cross-town
avenue can run diagonally between existing nodes when there is enough space.
The survey scores district activity, water and relief; no bypass is required
if none of the competing alignments fits.

An authored road or tram prevents a parallel inferred road from occupying the
same ground. At ordinary wide-angle street crossings, retain only a feasible
approach from a connected neighbour and split the receiving lane at its exact
station. Reject a spur through a protected district, up a viaduct ramp, too
near another mouth or into a wet bank. The authored line remains authoritative.

Transit is surveyed lazily in signed 1,040 m catchments with a margin for
junctions. Each generation session caches at most 48 positive or negative plans.
A dense modern city can have multiple services. Search operates on genuine
dry collectors after hard streets and protected land have taken precedence.
Peel dead ends before seeking a circuit through distinct demand centres.
When a return cannot be routed without retracing or crossing an obstacle,
or the city is narrow, try an open line through the component. Short, sparse
or disconnected fragments can have **no** service. An open line can also
lack a shed: it needs an unused bearing, a 31 m approach, and flat, dry,
unoccupied land for a 26 × 34 m building. Where admitted the builder faces its
two doors toward the projected siding. The approach is not a second
independent route; head spacing is ±1.54 m, gauge 1.435 m, rail tops 33 mm
above the street. A real endpoint keeps its reversing switch; no stop plate
is installed across the garage entrance.

### Reproducible checks

Run `tests/unit/vector-transport-service.test.ts` as well as the ring, rail,
access and native street suites. The new tests exercise seeds 231 and 55 with
different circuits, seed 39 with an open line and an actual depot instance on
page (3, −4), a bay at 927, a density-zero protected area at 992, elongated
city 721 and an intentionally sparse refusal. The bay is queried in reverse
owner order and independent curve probes check protected land. This is
transport infrastructure only, not vehicle routing or physical simulation.

Historical **access-only** CPU check before district/service changes:
482aa5332c54d43acfc84f4ffb3235d4f6788dd2 with the 1169 preset correction,
compared to the street access change, 25 signed pages per city (x,z = −2…2)
for seeds 418, 1169, 273 and 1807. Nine paired passes after two warm-ups:
median process CPU per road-plan query 2.86 → 3.50 ms, 4,113 → 4,848 street
pieces per 100 calls (about 18% more, including overlapping halos).
This is a cost for extra connectivity, not an FPS result. It excludes native
mesh builds, rendering and the newer transit survey.

A second paired check (same scope, separate process; access-only vs.
the additional service/contour survey) measured medians of 2.96 → 4.21 ms
for 4,848 → 4,787 pieces per 100 queries. It is **not** free; keep planning
off the render loop. The measurement uses the same LandSurface within a
map and includes no asset providers or GPU calls. CPU timings vary under
shared host load and are not a promise for any specific device.

### Mixed compositor acceptance

Run `SCENURGY_URBAN_COST=1 npx vitest run tests/integration/vector/urban-cost.test.ts`
when changing either densities or route construction. The combined farm,
suburban margin, copse, tram and contour pass (including the follow-on
coordinate memoization) tested the **same** nine pages at LOD2 Horizon
and LOD0 Near. All 18/18 fit the existing **16 MiB** wire cap with zero
reported issues or rejections. The largest Near packet was Hillside homes
(0,0): **16,056,670 bytes** (15.31 MiB), 294,644 triangles; only 720,546
bytes remained. This is a sampled limit check, not an all-seeds guarantee.
Do not increase the cap or remove dwellings to satisfy this measurement.

The bounded coordinate cache was checked in a separate paired run over
the four-city scope above. After two warm-up passes, nine paired passes
gave a median of 3.43 → 2.47 ms CPU per street-plan query, producing
4,787 road pieces per 100 calls on **both** sides. A reverse-order
comparison of 1,859 page results (13×13 pages each across 11 seeds)
found identical SHA-256 signatures for roads, depot and issues. Only
unwarped site positions and the district's constant coefficients are
reused; samples of relief, water and context are still read in the local
survey. As above, this measures neither scene rendering nor frame rate.

### Neighbourhood connections

A signed parcel address is not a mandate to pave four straight edges.
Every candidate side street now competes with connections in its own
two-by-two catchment. Civic districts favour tangential routes, ordinary
centres may favour radial ones and low-density lanes can run into quiet
courts. On slopes a diagonal is eligible only if elevation changes are
appreciably smaller in that direction. Along water the local comparison
uses signed shore distances; it cannot author a bridge or cross the bank.

A replacement is admitted only when a surviving leg still reaches the
previous endpoint, the original reservations and shore tests pass and
there is physical room at both mouths. A redundant spur can be skipped
only after checking the entire local perimeter. Where a diagonal would
create another multi-arm junction, prefer a side-street bend or a set-back
T with space for two radial trims. Such a mouth splits the native pavement
but does **not** add a transit destination: the signed collector address,
chainage in either direction and through service survive. Protected
interchange sockets and explicit streets are not displaced.

This remains a bounded urban graph. Clearances and access take priority
over filling every block with diagonals. The central through grid can still
be apparent in places, especially around fully protected interchange cores.

The 57a06b1 paired modern-city check used no authored streets: a civic
district next to a quieter one (619), a bounded bay (927), a hillside (334)
and the protected pocket (992) from `vector-transport-wards.test.ts`.
In the first three, three-arm junctions changed from 95/56/53 to
175/83/139. A first attempt had 29/11/33 five- or six-arm junctions; the
revised graph has 2/2/2. A full 12×12-page graph of each of those cities and
of the central towns 39 and 231 gave one physical component in each survey.
The central 980 m squares have four degree-one addresses combined: two depot
gateways and two access streets. This is not a claim that no other region
has dead ends. The conversion of rectangular frontages to oblique ones can
leave unbuilt triangles; crossings and negative space take precedence.

For the four-city processor protocol above (57a06b1, same surfaces and
presets, alternating order) medians were 2.33 → 3.12 ms per query,
4,787 → 4,843 physical pieces in 100 calls. There is a CPU cost for the
additional connectivity checks. Across 162 separate network-only surveys
(1–160, 231 and narrow 721) there were 49 closed services, 113 open, 11
with a workshop and no reported street-fit issues. This is a coverage
sample, not a request to build certain proportions in other settings.

### Crossing a river with one city service

A city may have two well-connected dry collector networks and no way
to use one service for both. Before choosing a dry loop or a line within a
single component, the service survey can consider a through connection
across a drawn river. It does not attach tracks to every generated bridge.

* [River survey](river.ts) locates candidate mouths in the original
  waterline's metre frame. Rail considers at most five sites in a fixed
  district window, at a coarser pitch than local road crossings. Native
  width, angle, low bank, reserve, lake, estuary and protected-stroke
  constraints apply before accepting a mouth. Drawn services still take
  precedence, and run without rerouting.
* [Service reach](river-line.ts) requires distinct components of at least
  five service nodes per side. Both banks must retain at least two traversed
  collector legs, reach 156 metres inland and preserve actual hub geometry.
  The search is bounded to six legs and 48 queue entries on either side.
  A sharply folded connection is worse than keeping an ordinary dry route.
* The four heads occupy ±0.8225 and ±2.2575 m. Evaluate the most restrictive
  head against the 15 m minimum curvature radius of each trimmed quadratic.
  Sample all track approaches at no more than 2 m intervals and reject
  slopes over 4.5%. The rail support is the surveyed structural deck;
  no second line of tram viaduct piers is projected through the road.
* The normal result is **mixed-running light rail** on a public crossing.
  The local road planner yields instead of adding a duplicate parallel
  bridge. Neither mode is a heavy railway or a moving-vehicle simulation.
* For local channels up to 80 m, [prove an alternate](alternate.ts) before
  reserving any alignment. Split actual road feeders at admitted junctions,
  apply both radial trims, then trace dry reach from each tram mouth inside
  the fixed service window. Both walks must reach opposite approaches of
  the same independent road bridge (a drawn avenue at least 9.6 m wide,
  crossing the same channel 260–620 m away). Both tram mouths must keep
  at least two other streets. If the proof fails, including an isolated
  road over the water, **keep the mixed crossing**. No line is moved.
* The [tram-only variant](rail-deck.ts) has four stringers, paired supports,
  a separate track bed, sleepers, cable ducts and two 2 m footways at the
  existing +15 cm curb. The hub still carries cross traffic. Its outlet into
  the reservation and both approaches exchange the two pairs of streetcar
  head centres at +33 mm; they offer no vehicle socket along that alignment.
  The provider reports `tramOnly`, `tramPorts` and motor `exits`.
  Sidewalk contact remains, but there is no asphalt, vehicle spawn lane,
  midriver boarding platform or motor surface over the water.
* [Integration checks](../../../tests/integration/vector/river-rail.test.ts)
  follow a service from one inland terminal to the other, on both a
  diagonal channel and a curved reach, checking station distances, opposing
  bank service, four continuous head offsets and LOD geometry. Negative
  maps keep the lakes, reserves and unsupported spans free of invented links.

### Closely staggered authored T-junctions

Two dry flat modern Russian three-way junctions can share the spare outer
setback of one straight four-lane boulevard. If normal setbacks would delete
a short surviving link, release at most 0.28 m from each matched mouth and
retain a continuous minimum 2.025 m paved connector. Neither the authored
centerline, road width, feeder angle, crossing structure, nor outgoing lane
profile is reclassified. One party cannot use another approach's reserve:
the two feeders must be on opposite sides and the pair cannot compete with
another tight throat. Rail, bridges, relief fitting, protected land and other
regional stock keep their original admission. Where the native margins do
not fit, the route still reports the existing diagnostic rather than
inventing a new road or concealing an unresolvable overlap.

[Native signed-page tests](../../../tests/integration/vector/staggered-throat-continuity.test.ts)
use an editable Staggered Market variant: at world Z = 18 m, draw an 18 m
boulevard across X = 0 and two opposite 10.6 m feeders at X = ±13.85 m.
The sampled connector traverses the tile boundary without a vertical step,
eight wheel tracks stay supported, and every road and sidewalk mouth mates
at all three geometry tiers. The 36 m placement remains native old stock;
the 20 m placement remains refused. These are geometry checks, not a vehicle
routing, automatic conflict-referee, or performance claim.

### Opt-in service yard at an authored tram terminus

In the Editor preset **Russian city · Tram service yard**, an ordinary
authored tram crosses the river. Its last end meets an explicitly painted
**Context** area with Land use **Service**, outside the housing contour.
Industrial land may host the same stock when the full reserve fits. The
independent Workshop-access road is not a tram turnout. This drawing also
authors a separate zero-density Settlement apron to grade the undeveloped
grounds without adding houses or default streets. Land-use paint itself
never flattens hills. An existing naturally flat site needs no extra apron.

A flat drawn end with exactly one real approach may continue for 31 m on a
same-width **rail-only** lead. The planner certifies the yard, a 10 m buffer
around the shed, the whole lead, the complete dry bank and the absence of any
other street or reserved structure. The additional lead is not a boarding stop
or a motor road, and the original public roadway, its lane widths, the river
bridge and its rail gauge are not rebuilt. The scope is one authored terminus,
not automatic industrial-city routing. Painting the area Mixed, painting a
Residential notch across the approaches, or connecting a motor road to the
same terminal leaves the existing authored route alone and omits the depot.
A district that actually adds a motor outlet consequently does not become a
depot just because its tag says Service.

### Carriageways beside a retained raised alignment

An authored shared raised tram can keep its two existing outer motor lanes
as independent sockets, one per direction. The native fit requires both
lanes to remain at least 3.30 m and an inner reserve for the standard 6.70 m
slab plus 0.25 m on either side. The outer shoulders, walk ports, exact width
and rise remain unchanged. A narrower drawn corridor keeps its original
road and track, with an explicit unsupported diagnostic for separate lanes.

A concrete guideway owns the middle surface; it is not an asphalt drive
layer underneath a paint mask. A two-mouth bend follows the existing rail's
quadratic centre frame instead of a single chord, clipping only its inside
guideway. An authored bend outside the conservative curb and structure
envelope keeps the original route with an explicit diagnostic. An already
admitted high perpendicular junction retains its full
crossing apron and unaffected outlets. This does not change the tram deck,
setback, gauge, alignment or an independently authored public road, and
does not install vehicle routing or obstacle proxies.

### Crossing an ascending or descending tram approach

A signed raised guideway can cross an ordinary road before its level
section, but only once both layers physically fit. A full outer cut
includes customer-free length alongside the two motor bands. Do not
reject a bridge merely because its rail datum is lower out there.

On a single straight modern tram alignment with certified motor bands,
the [native aperture survey](projection.ts) takes the extrema of the
actual clipped road and footway sockets. These bound the non-reflex
four-arm fan. The span between the inner and outer cuts retains two
physically clear driving bands **beside** the raised track. The
[rail check](transit.ts) evaluates the same piecewise-linear deck
panels used by the projector at the fan's two limiting stations,
keeping the existing **5.55 m rail-datum** requirement. The riser,
piers and lower pavement are not moved; the hub span has no support
column in the traffic box. An ordinary public road never acquires a
drive lane through the guideway itself.

Neither competing services, superimposed lines, terrain post-fit,
shore structures, protected land nor an unpartitioned bend use this
secondary test. A genuinely low crossing still reports the original
conflict and retains the lower road rather than filling the box with a
low tram girder. There is no moving-vehicle or timetable logic.

The [native clearance regressions](../../../tests/integration/vector/raised-tram-clearance.test.ts)
use a near-orthogonal civic collector and an oblique four-lane road in
different signed worlds. They follow tyre contacts under the installed
mesh and verify all four running heads at both approach seams in Near
and Horizon; a low placement retains its refusal.

### Default-width raised streets

The editor's 20 m elevated stroke supplies a signed corridor, not five
signed traffic lanes. Keep the normal two 2 m walks and two 0.25 m
shoulders. Its 15.5 m paved running width need not keep an inferred
3.10 m strip under the new guideway. When the original edge widths do
not fit the independently certified tram arrangement, the [motor-band
survey](../../routes/roadway/interchange/motor-bands.ts) may use some of
the unused centre for two 3.30 m outer lanes. At 20 m the guideway
keeps 8.90 m, including the existing margin alongside its 6.70 m deck.
The original corridor edges, authored plan and street profiles at
perpendicular roads stay in place.

The [native pavement](../../routes/roadway/paving.ts) builds each
driving band as one full wearing strip, with real tyre support up to
the new inner edge. Merely moving a socket would leave a gap; adding a
narrow extra quad would emit a phantom Drive spawn strip. Arrows and
edge paint use the measured lane centres. A plain explicit Routes
network still retains its requested lane count and widths, even if
they cannot support a segregated guideway. Narrow, sharply curved or
low conflicting raised sketches still return their original issues.

The [signed regression](../../../tests/integration/vector/raised-tram-road-bands.test.ts)
runs the existing Tram boulevard with and without the editor's explicit
20 m width. It sweeps both real motor lanes over the 7 m profile,
checks the running contacts and physical joins, measures the lower
road aprons and refuses 18 m and sharply curved 20 / 21 m alternatives.
