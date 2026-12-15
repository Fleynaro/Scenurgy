# Street networks and settlement fabric

This module of [Vector World](../README.md) owns local outdoor transport and
frontage geometry. It is not a World installer, a semantic solver or a source
of vehicle content. The author draws points, paths and regions, never provider
recipes or references from one asset to another.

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

[Integration probes](../../../tests/integration/vector/street-context.test.ts)
measure bay separation and verify crossing geometry, exclusions, traffic
orientation, and a platform straddling the 256 m page line in opposite load
orders and at two levels of detail.
