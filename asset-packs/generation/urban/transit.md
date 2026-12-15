# Streets and tramways

The renderer consumes the same surveyed street reservations at each distance; rail
is a component of a route, not a second independent road layered over it.

- Dense, sufficiently large modern districts can receive a circuit on every fourth
  collector where all four sides fit within the district. The belts follow the
  existing street survey rather than duplicating the carriageway. Explicit
  routes take priority. Blocked corridors do not jump across obstacles.
  This is street infrastructure only, with neither traffic nor pedestrians.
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
  furniture, e.g. narrow stops keep tactile edges and flags, wider boarding
  islands can carry seats, a timetable panel, a windbreak and a canopy.
  Steel and concrete are separate indexed batches (at most two added draws
  per occurrence before scene batching). Per-part index ranges identify the
  fittings. No emissive scenery, artificial shadows or painted illumination.
- For eligible large downtown crossings, a raised expressway crosses a
  collector without a graph vertex at the intersection. Two or four outer
  directional bypasses connect receiving streets before the climb, preserving
  eight external sockets. A generated service never follows a freeway slip.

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
