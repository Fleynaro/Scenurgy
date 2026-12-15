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
checked before any geometry request. A measured residential terrace can now grade
its own approach; this is not arbitrary cliff-side construction. Neither parked vehicles nor pedestrians are supplied.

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

## Detached streets and garage access

Low-density residential contexts spend land on individual front and rear
gardens rather than an isolated slab in every other block. The same street
can host a corner shop and a mixture of one- and two-storey homes. A seeded
local tradition, temperature and site aspect affect tiled hips, plaster
courts, light timber gables, contemporary flat roofs and trim. The native
house builder receives actual dimensions and a connected side wing. Both
the detailed and silhouette adapters share that wing's anchor.

[Homestead](homestead.ts) reserves a centred pedestrian entrance, a 3.26 m
lateral vehicle opening only when there is an annex, a continuous through
walk, low walls, a separate planted swale and a drive threshold. The
[garden tessellation](yard.ts) uses non-overlapping pieces, not road paint
placed on grass. Optional planting and boundary runs are governed by
`urbanDetail`; the building, opening and access dimensions do not move.
[Integration checks](../../../tests/integration/vector/suburb-yards.test.ts)
measure actual mesh extents, negative and positive drive offset, invalid
layouts, access to both garage hands, materialized tree sockets and the
same surveyed homes after thinning the decorative layer.

## Measured hillsides and ornamental blades

With `urbanRelief` enabled, [terrace](terrace.ts) surveys the clipped
terrain triangles under a home, wing, porch and rear garden. The finished
deck is 74 mm above the high bearing, with a blind skirt below the surveyed
low point. A 2.65 m landing keeps the porch level. The approach descends
or rises to the two surveyed ends of the street. Maximum bench
differential is 1.42 m; reject the site above 16% drive grade, 8.2%
across the plot, too short an approach, or terrain entering the ramp.
This leaves the terrain itself unchanged and never hides a second deck.
This pass does not flatten irregular footings beneath shops or parks:
those still require their ordinary clearance and bearing tests.

[Ground cover](sward.ts) grows on the admitted surface. One non-blocking
grass batch per planted yard, not one instance per leaf, combines short
front turf, taller verge tufts, rear meadow and uneven hedge crowns.
`urbanDetail` thins them without moving access routes. Full snow and Far
keep no decorative blade geometry. [Atlas sharing](atlas.ts) compares
complete RGBA streams before reusing a byte-identical map inside one
owner packet; UV, finish, dimensions, and independent shape are retained.
The signed-page and yard checks cover clearance, driveway alignment,
bearing and the native Near packet budget. Verify frame pacing separately.
