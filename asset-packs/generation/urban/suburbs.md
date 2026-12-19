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

An ordinary Russian property with an installed side garage, built-in
garage or carport can keep the whole rear garden behind a private boundary.
The native paving carries both the central footpath and the side lane
through separate openings. The new fence faces must clear these openings,
the actual home and any outbuilding. This is not a new road or kerb cut.
An existing ramp stays in place; an older driveway without one does not
become a certified street connection. A tight annex, painted exclusion or
failed native stock keeps its earlier frontage. See the
[motor enclosure checks](../../../tests/integration/vector/russian-private-drive-enclosure.test.ts)
for the four native homes and the tested narrow painted access.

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

[Courtyard planting](court-planting.ts) also uses that batch route on admitted
modern Russian play courts and civic squares. Follow the actual lawn courses,
not the whole rectangle: leave the wide entry, seat bay, public ring, focus and
fence strips untouched. Broad and upright nursery cohorts share the same native
fit checks as [estate walks](estate-garden.ts). Side drifts are separate,
non-blocking foliage; lower detail thins the grass without moving the canopy
or relaying pavement. The same lobed shrubs survive Mid. Far drops understory;
deep snow and leaf-off suppress it independently. See the
[owner and geometry checks](../../../tests/integration/vector/russian-court-planting.test.ts).

## House-to-meadow transition

At maintained edges a seed assigns short groups of roof finishes to
station numbers, not array indices. A backyard with sufficient reserve
can add an offset fruit tree, a seating group and a ribbon of flowers.
A graded lot has one exposed lawn surface; its vertical cut is masonry
rather than stretched grass. Fence feet follow the surveyed approach,
but their posts retain native joinery normals instead of inheriting the
driveway shading. Identical stock streams stay page-local and immutable.

[Undergrowth](../terrain/copse.ts) follows the same cover mask as the
[terrain tint](../terrain/meadow.ts). It uses a few reusable cutout
clusters on actual ground, separate from collision-bearing paving. The
[edge test](../../../tests/integration/vector/suburb-edge.test.ts)
checks signed placement, contact, amount of cover and reuse. The
[stock test](../../../tests/integration/vector/suburb-stock.test.ts)
protects independent geometry, materials and part bindings.

## Infill along drawn streets

A drawn corridor can cut diagonally through a conventional block.
[Ribbon leases](ribbon.ts) look only at actual straight road segments
after curve and crossing trims. They do not depend on a line name or
a particular preset. Existing grid parcels win. Opposing fronts keep
the unobstructed sidewalk and admit ground-floor housing as well as
local shops and cafés. A plot cannot colonise an elevated crossing,
wet bank, no-build reserve, unoccupied field or low-density outskirts.

This is deliberately conservative: tiny or curved gaps, grades
without a supported shop foundation, and a disputed corner between
two owners may remain free. [The mixed-frontage
test](../../../tests/integration/vector/suburb-ribbon.test.ts) measures
native mesh clearances to the kerb and compares Near/Far owner IDs in
opposite loading orders. Run these tests with
`npm exec vitest run tests/integration/vector/suburb`. For structured
clone costs use `SCENURGY_URBAN_COST=1` with the
[matched route test](../../../tests/integration/vector/urban-cost.test.ts).
These are packet checks, not measurements of device frame rate.

## Unbuilt garden addresses

A density choice can leave one unoccupied, otherwise buildable station
inside a street of detached homes. The orientation-aware parcel solver
rechecks the complete envelope, including grade, pins, exclusions and
drawn road frontages. A rejected or protected site never becomes a public
park. On the accepted spare site an [orchard or spinney](grove.ts) can
keep the pedestrian return at the street while leaving the soil behind
it unsealed. Native trees and shrubs use the local residential nursery.
Seasonal grass and flowering banks form one additional non-colliding
draw, omitted at Far. [The signed garden test](../../../tests/integration/vector/suburb-grove.test.ts)
checks the actual walking edge, clear strip, planted roots, exclusion
priority, transport packet and native Near/Far identity.

## Diagonal street plots

A local corner cut can remove a regular front door. [Wayside surveys](wayside.ts)
start from **finished**, at-grade runs offered by the street plan, not missing
edges or inferred route names. Retain existing residential plots, quiet greens
and through routes first. Compare the actual oriented property rectangles,
including their paths. Survey at most one extra parcel diameter where needed,
then trim back to the same outer scope. An adjoining owner must find exactly
the same door, driveway and supporting terrace. Station footprints are
14–18 m wide and 20–21 m deep plus 4.5 m to the curb. Existing land,
water, relief and pin vetoes still take priority. [The corner test](../../../tests/integration/vector/suburb-wayside.test.ts)
checks the actual trimmed road edge, a neighbouring observer, the packet
budget and the same house in Near and Far.

## Working and family rear gardens

A single driveway does not make a full household plot. [The rear programme](private-motor-program.ts)
can join the original footpath to a rear room on the other side of the house
from the garage. It physically reserves the continuous 1.36 m walk before
selecting native stock. A wide growing yard takes a greenhouse with beds;
a shallower productive yard can take a trellis with parallel beds. A cold
or non-cultivated parcel can instead have a sitting room with planters.
There is no random scatter into spare frontage or street land.

Every measured room uses the pooled Near/Mid/Far envelope of the actual
house, shed, table and plants. The whole stock offer must also fit in
all three tiers; crossing a camera threshold cannot relocate it. The
original garage lane, porch, fence and lawn remain; only grass blades
over the new stone walking surface are omitted. Owner and authored
context constraints, water, wet ground and non-flat surfaces are hard
vetoes. [Native checks](../../../tests/integration/vector/russian-private-motor-program.test.ts)
probe the existing gameplay walking index, weather choice and protected
authoring independently of the street generator.
