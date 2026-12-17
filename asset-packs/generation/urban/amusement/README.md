# Authored amusement court

Place one exterior **object pin** or explicitly require one court in a mixed-use district. A spare mixed-use district can also opt into an optional site through ordinary context. The pin marks
the wheel's ground axis; its yaw turns the complete ensemble. Put the pin
on dry, graded city or settlement ground, not an unsurveyed hillside. An absent layout
picks a garden approach in a Russian context and a lateral pier-style walk in an
American context. Both remain usable in either modern region:

```json
{ "kind": "point", "id": "city-garden", "role": "object",
  "at": { "x": 124, "z": 56 },
  "need": { "classId": "amusement-court", "yaw": 0.37, "params": {
    "layout": "garden", "radius": 17.1, "cabins": 15, "length": 6.4, "mirror": false
  } } }
```

```json
{ "kind": "point", "id": "esplanade", "role": "object",
  "at": { "x": 54, "z": 64 },
  "need": { "classId": "amusement-court", "yaw": -0.24, "params": {
    "layout": "pier", "mirror": true
  } } }
```

In the World Editor, give a **District** the **Mixed** land use, draw its
outer edge to the facing sidewalk of a nearby authored road, and add one
`amusement-court` under **Required within area**. The bounded survey
places the requested Garden or Boardwalk inside the district; no wheel
coordinate is needed. It preserves any explicit heading, layout, and
optional family or ride programme. The road and footway remain where the
author drew them. The generator finds a dry, level compound footprint and
physically fits a 2.2 m wide paved approach between the native slab and
footway, including the 18 cm standard height difference. The short approach
never turns a neighbourhood lane, tram crossing, industrial/service strip
or bare terrain into a sidewalk. A separate owning page may supply the road:
the court and approach still have one compound owner. If the terrain and
native access cannot both be supported, the Editor reports a refusal and
emits neither the rides nor an isolated walkway.

Without a required court or a manual pin, the generator may offer one in a roomy, explicitly mixed, modern district. The stable opportunity uses that district's density and urban detail, favors public town frontage over the densest commercial core, and is never a mandatory city quota. Two native attractions share the site; a family play court is contextual. No eligible source guarantees an opportunity. Unsuitable terrain, any overlapping authored industrial/service/residential or natural ground, a missing sidewalk, or an incompatible region quietly prevents an automatic site.

## Larger district grounds

Keep the compact programme for ordinary sites. To commission a substantially
larger, complete park, add `grounds: district` as a string override on the
same `amusement-court` requirement in a **Mixed district**. The larger
programme needs a surveyed open site by an existing pedestrian kerb, not a
standalone point pin. Use a roomy district with a level bank; the site
surveys an envelope up to 112 × 68 m, plus the pedestrian approach.
This is a surveyed clearance envelope, not a lawn slab or a scale multiplier.
The full programme and gate must fit, without moving any existing road or
displacing housing, reserved plots, water, historic land or working districts.
At an angled street, the broad-phase road box is checked against the actual
swept road footprint; an actual road crossing remains a veto. The 2.2 m walk
joins the surveyed real street at its native grade even across page boundaries.

Without an explicit requirement, a district may offer the full programme when
its own **Mixed** context explicitly reserves open ground (`density: 0`),
has affirmative pedestrian intent (`parkPaths` at least 0.56), and provides at
least 9,000 m² of open area and spans of at least 76 m before the shape and
access surveys. Merely clearing a district does not request a park. The
seeded opportunity can be absent; if no large layout qualifies, up to one
compact court may qualify through the same ordinary optional offer. An
explicit `grounds: district` never silently downgrades to a small court.

A continuous gate-to-ride entrance joins two clear wing routes. Separate
seats and planted low fence wings frame but do not close the gate. Each wing
leads to a genuine destination: a one-storey park café with its own public
dining terrace, and a protected family activity floor with two or three
swings, sand play, and a regionally appropriate slide or climbing frame.
Neither venue blocks the original individual ride queue. The Garden closes
a planted loop past a timber shade pavilion and quiet seats. The Boardwalk
keeps a wide promenade with a separate terminal fountain square instead
of that back loop. Each layout can be used in either region; footprint,
wing hand, door run, roof, public planting and furniture vary independently.
The café is static architectural stock; no vendors, visitors or water
bodies outside the native fountain are implied.

Route courses use square ends from the existing paving provider, partitioned
at native size caps. Physical surfaces and joins preserve grade and accessible
width; the surrounding land and its grade are still native terrain. Every
bench/play fixture/table on paving must bear on its own named receiving pad,
inside its envelope and out of the through aisle. The gate remains tied to
the live street lip at all LODs. The compact family/play, picnic, landscape
and loop switches are not overlapping alternative programmes on a larger
plot: use their large equivalents there instead of commissioning two uses
in the same space.

References for distinct programme arrangements: [Perm's operator grounds and attractions](https://parkperm.ru/amusement/),
the [city of Samara's separation of walks, food and attractions](https://visit-samara.ru/places/gagarin-park)
and the [operator's Oaks Park map](https://www.oakspark.com/pub/doc/Park-Map-2026.pdf).
These guide the arrangement of uses; no reference imagery or map is used as game stock.
See [native layout tests](../../../../tests/integration/vector/amusement-grounds.test.ts)
for programme layouts and compact controls, and [Editor siting tests](../../../../tests/integration/vector/amusement-broad-siting.test.ts)
for two signed city contexts, their actual road and internal path joins at
every LOD, packet size, and protection of an existing crossing street.

### Covered arena and planted shoulders

An explicitly commissioned larger park can add a third attraction with
`bumperCars: true`. This places a [native covered circuit](../../../public-space/bumper-cars/)
by the family-side path, beyond the play court or quiet terrace, rather
than reusing the carousel model or encroaching on the ride queue. Its
2.65 m physical entrance meets the surveyed 3.05 m path at the same
+5 cm height, on the actual signed floor edge at all LODs. The optional
circuit includes the provider's parked cars; this is not live ride
control or a claim about driving/walking collisions inside the hall.

Use `siteGreens: true` to commission planting for the larger grounds.
The garden programme connects a broad shaded return to a café-side
greenway and keeps the family lawn open. The midway programme instead
frames its long public frontage and leaves a compact grove at the quiet
end. Independent entry, family, quiet and café beds supply the richer
edges rather than covering the full park with one uniform colour.
Shapes follow the measured circulation, gate setback and occupied
courts; partially linked polygons have exact cuts for all hard routes,
loading, rides and buildings. Only within those surveyed grounds does
the native terrain blend maintenance, soil and shade. Nothing is raised
or painted outside the admitted body, including the remaining authored
reservation and receiving street. Native trees occupy only measured
safe bands, with coherent spaced crowns in the grove and lighter
shade along the route, clear of the hard play and food spaces at every
LOD. A constrained edge can remain open; no fixed planting count is
required. Neither optional control raises the district's density or
silently creates a new land-use permission. The compact and original
large programmes retain their geometry with both switches off.
See the [full grounds regression](../../../../tests/integration/vector/amusement-developed-ground.test.ts)
for joined areas, hard-deck clearance, actual crowns, consistent details
and renderer transport in the two plans.

Radius, station count and queue length respect the [wheel](../../../public-space/observation-wheel/)
and [admission](../../../public-space/ride-entry/) control ranges. Mirror
moves the kiosk and the stair path as one. Omitting dimensions varies geometry
and approach length with the occurrence seed, not a tint. A city-garden axis
between trees feeds one lane; a broad transverse frontage feeds a three-run
queue. Each has independent benches, light fixtures and one public paving
provider. Set tree sockets from the inward all-LOD branch envelope, keeping
the trunk at one location even when a closer projection has a smaller crown.
Only the outside end of the walk rounds to a millimetre like authored streets:
the stair foot stays at its exact provider port. The entry never substitutes
for a global street right-of-way.

Add `"carousel": true` to either pin's `params` to request the optional
[second attraction](../../../public-space/carousel/). Defaults remain
one wheel with its admission block. The garden takes a side path to
a small lantern-topped pavilion with two or three bench carriages.
The pier extends the spine by a whole bay, with the gallery stair directly
on this frontage and a ten-station ring of short-stride mounts. Mirroring
places the expansion opposite the ticket booth. Signed ground contacts
and both ends of the bottom tread's contact lip must meet the paved edge.
The full aisle width begins one bevel back at Near and Mid;
an obstructed or undersized site declines the complete requested group.
No legacy layout gains a new mandatory attraction.

Add `"landscape": true` to explicitly ask for the furnished edge; combine it
with either one or two attractions. The garden gets a small paved recess
before the first seat, with a wood bench beyond the end and two separately
grounded planted beds flanking the sides. The Boardwalk keeps its straight
shared pavement and adds two seat banks opposite the pavilion, with a free
gap and low planted ends between the existing seat and light. Region only
selects the default grammar; authored layouts remain interchangeable.
Finishes never substitute for different circulation, seat lengths or bay
depth. Seasonal growth changes the bed, not the accessible path.
Child dimensions come from all real LODs. Allow the optional edge to fail
together if the surveyed space, adjacent reservations or terrain cannot
support it; omit the option for the original proof and geometry.

Add `"picnic": true` in the point's **Overrides** to commission a picnic
terrace, optionally alongside the carousel and furnished edge. The Garden
uses a narrow branch to a paved recess with one radial family table beyond
the passing path. Connector and platform positions are selected from bounded
space clear of the actual park furniture and planting. If the preferred verge
is full, try its opposite with the same clearance checks. The Boardwalk takes a
direct extension with two compact tables aligned along one edge and at least
1.65 m of unoccupied bypass behind them. The original access and rides stay
where they were. Table and seat stock is shared with the existing
[park café](../../../streetscape/park-table/) builder. Seat count varies with
the occurrence seed; the shade fabric is omitted under strong winter or snow
demand. Furniture rests on its own nominated paving, checked on all three
representations. There is no café vendor, ride interaction, or service road.
The default has no picnic stock; if the full paved approach and terrace do
not fit, an explicit request declines rather than quietly dropping a table.

Set `"gardenLoop": true` together with `"carousel": true` in a Garden.
The optional secondary path branches from the existing carousel approach,
runs outside the measured garden furniture and returns to the main axial
walk. Prefer the larger loop around mature trees; on a tighter site a
shorter route goes around the waiting bench, still returning independently
to the main walk. The pavement varies its turn and width from the actual
clearance (1.60 to 2.05 m); it does not shift seats, trees, the carousel
entrance or any previous terrace. A loop is not a new street connection
and cannot cross the ticket queue. The Boardwalk already has a continuous
lateral approach and does not receive a Garden loop. A constrained Garden
that cannot fit either route declines an explicit loop request as a whole.

Set `"familyPlay": true` to commission a separate play court reached via
its own **2.2 m** level branch. Families can reach sand play and the supervising
bench without going through a ride queue. A Garden uses a longer pocket
past the canopy with a short slide and a larger timber sand bed. A Boardwalk
build uses a shallower frontage with a low climbing frame. These use the
existing native play and seating builders; a dark resilient surface marks
the separate play space without placing an image or transparent plane on it.
The garden family terrace is 7.45 × 9.20 m; the pier court is 8.15 × 7.95 m.
The short branch selects from 1.8 to 9.6 m based on actual clearance, tries
its preferred opening then the opposite side, and keeps the original walk,
loading points and tree addresses. Two shallow stone joints close the Near
bevels at the new branch ends without replacing the old pavement. An older picnic, loop or carousel keeps
its lease. If the branch and full equipment suite do not all fit, the
explicit family request fails without partial stock or a new street.
The default park and all pre-existing controls remain unchanged.

The city of [Perm's park inventory](https://parkipermi.ru/wp-content/uploads/2020/12/mz20201ch.pdf#page=9)
separates play areas from the ride district. The [California Coastal
Commission's Boardwalk access design](https://documents.coastal.ca.gov/reports/2025/4/F12/F12-4-2025-report.pdf#page=3)
shows why a public destination can sit alongside, not in, a busy attraction
frontage. These inform the logic, not the physical template. The dimensions
are in-game layout values, not real playground safety certification.
See [native play tests](../../../../tests/integration/vector/amusement-family-play.test.ts)
for seeded clear approaches, all three LODs, real bearing and vetoes.

The site owns a single reserved envelope, including the complete ride and all
placed children. Native wheel and landing ports, swept rotor and cabin bounds,
frame separation, kiosk clearance and the bottom tread are checked inside
that envelope. Missing stock, collision, a restricted district, wet or uneven
land, invalid controls and ineligible district requests decline rather than scatter props. Only
the owner emits the set. A neighbouring page consumes the dependency.
For an invalid pin, the Editor reports the first placement gate that failed:
water at the pin, an overlapping reservation (by ID), a footprint below the
survey datum, more than 10 mm of sampled relief, or a footprint entering
service/industrial land. The last condition is based on the full footprint,
not just the pin centre. No rejected court emits partial stock.

These are static exterior placements. The Models controls remain the place
to rotate the rides, switch marquee lamps and open the admission gate. No passenger simulation,
automatic insertion outside a suitable mixed district, water-crossing pier or claim of a navigable
boarding action. A pier-style arrangement still needs dry land.

Spatial references, not replicas: [Perm's urban park](https://parkperm.ru/about-park/history/)
and [Pacific Park's operator map](https://pacpark.com/map/). No source imagery
is embedded. See `tests/integration/vector/amusement-court.test.ts` for
the native two-locale coverage, collision controls and public-walk sampling.
