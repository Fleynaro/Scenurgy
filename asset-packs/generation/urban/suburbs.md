# Settled edges

The [urban planner](README.md) treats a modern city polygon as the core of
a catchment. This does not change any authored feature, quota or pin. A
viewer retrieves ordinary signed pages, not a second suburban scene.

## Reach and siting

[fringeReach](../core/fringe.ts) derives the road and support survey from
the uncut city bounds. On modern cores at least 230 m across, the maximum
extra reach in metres is `urbanSpread × min(115, 0.29 × shorter extent)`.
The omitted control defaults to 0.8. Set it to 0 to require a strict edge.
A hamlet or a medieval street retains its old envelope. The 115 m bound
plus the 265 m street window fits the 384 m source query. The terrain
provider grades the dry side only; an authored maritime shoreline does
not migrate when this control changes.

[Suburb](suburb.ts) uses distance to the nearest segment, never distance
to the bounding box. Two long waves modulate residential reach and bend the
outer lattice. A road may continue the same block address beyond a drawn
edge, but its full width must fit. Explicit density-zero areas veto automatic
occupation even when the road or lot crosses a narrow corner. Outward growth
also yields to drawn forest, field, mountain, competing settlement and local
strict boundaries. The geometry remains conservative at competing town
edges; this is not a cross-district road merger. [Stitch](strokes.ts) drops
outer segments that lost their direct feeder to the core. This one-hop rule
avoids a whole-city flood fill. It does not promise connectivity for every
interior street cut by an authored reserve.

[Frontages](frontage.ts) gives detached fabric smaller block frontages
and tapers occupancy towards the last street. The original graded urbanity
field controls vertical mass. A wet-bank or marine margin, surface bearings,
street clearance, hard reservations and four inner half-planes are still
checked before any geometry request. Fixed road and house benchmarks require
a level graded terrace; sloping, independently graded driveways are not
supported. Neither parked vehicles nor pedestrians are supplied.

## Visual targets and tests

- [Seattle High Point](https://seattle.gov/utilities/neighborhood-projects/high-point-natural-drainage-system)
  and [neighbourhood view](https://upload.wikimedia.org/wikipedia/commons/8/83/High_Point_Seattle_03.jpg):
  planted roadside verges, unbroken walks, separate entrance paths, low
  fences, varied gable rhythm. This is a composition reference, not a
  hydraulic simulation.
- [Los Angeles residential design guidance](https://planning.lacity.gov/odocument/3ce45f7e-ca20-4ff5-a7ca-e9337aeae868/ResidentialCitywideDesignGuidelines.pdf#page=9):
  low garden edges and planted setbacks rather than a continuous high wall.
- [Signed edge verification](../../../tests/integration/vector/suburb.test.ts):
  run `npm exec vitest run tests/integration/vector/suburb.test.ts` for
  zero spread, overlapping no-build and marine areas, neighbour replay,
  native materialization and cross-LOD identity.
