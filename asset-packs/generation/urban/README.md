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
one-lane ramps. Eight external sockets continue into the neighbouring road
network. The perpendicular through roads have no shared central vertex.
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
vary LOD and dimensions, and sweep 101 different widths. This verifies
a bounded physical building block. Another probe assembles eight signed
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
