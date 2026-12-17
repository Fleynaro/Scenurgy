# Contemporary district stock

[Regional policy](regional.ts) nominates the *first suitable use* of an
already measured address. It never generates a second grid. Required pins,
period reservations, river terraces, civic leases, fitted garden strips,
public paths and worksites keep their existing ownership. A rejected regional
candidate may use the next ordinary zoned option; an explicitly pinned
building cannot. Area boundaries are read under each building, not from its
page owner or the road across the street.

## Authoring

- Omit `region` to inherit, or choose `american` to restore the common offer
  inside another style. Without a declared region no extra stock participates
  in the unpinned draw. The initial Russian policy is for modern or
  unspecified era, not medieval, sci-fi or any future period.
- An omitted `centrality` uses the planner's existing distance score for
  this settlement. A nested `centrality: 0` is an explicit outer district.
  The independent `cost` axis influences maintenance, renewal and programme
  probabilities, not an assertion that a building period implies wealth.
  Setting `density` locally below the detached-house threshold makes a
  low-rise pocket even within another district.
- Peripheral is not synonymous with detached. An explicit centrality
  (including a zero inherited from an enclosing area) with an explicit
  density of at least 0.75 keeps that intensity on already urban ground
  (urbanity ≥ 0.75). The optional garden-lane draw cannot silently change
  it to 0.47. This does not compel a provider, open a road, or remove
  terrain, access, stylistic or clearance checks. Country-edge, genuinely
  sparse and seed-inferred districts keep their existing policies.
  See [the authored district fixture](../../../tests/integration/vector/russian-density-overrides.test.ts).
- Corridor and block identities select housing campaigns. Each serviced
  plot still has independent opportunities for renewal and different
  paint lots. A patch of wooden homes or individually finished masonry
  cottages is more likely on secondary outskirts than at a civic junction.
  Dense quarters retain older walk-ups and larger lift blocks; established
  avenues favour masonry corners, public buildings and older mixed-use
  fronts. New apartments and other urban functions continue to use the
  common Buildings pack. No car, pedestrian or animal is required.

## Seeded municipal grain

A fully inferred modern Russian city can use a compact **market town**
(68–73 m typical block pitch), a wider **panel estate** (87–92 m), or a
**linear avenue** (79–84 m with the streets aligned to the longer land axis).
A city picks one profile from its signed macro address, not one for each
facade or chunk. The compact town protects its central blocks from the
optional new interchange and more often retains older masonry street fronts.
A panel estate mildly favours lift blocks in the eligible housing belt.
These are biases on surviving lots: cost, density, slope, water, protected
land and actual programme clearance can reject any use.

All three still use the existing American/general street solver and
walkways. The full legacy 420 m macro-cell radius cap remains. Named cities,
authored street networks, global climates and explicit local policies are
not replaced. An American context inside a Russian world still excludes
Russian stock; seed-only road grain does not override a district's
architecture, era or zero-density veto. The three new editor examples use
seeds 101, 176 and 138 with matching climate and cost controls and no drawn
features. They are not replicas of named real towns.

## Restored estate frontages

A cross-town junction can remove a planned grid edge and restore only part
of it as a shorter, straight feeder. The lost edge does not grant a whole
row. In a seed-born Russian panel estate the retained, dry, trimmed road
can instead support one modest lease per bank if it retains a continuous
sidewalk, enough space after the junction, exact ground and a complete
footway. Existing grid plots, planted reservations and ordinary diagonal
frontages retain priority. Tram/deck sections, slopes and incompatible
local area controls do not gain new access. This is ordinary street
frontage, not a simulated driving right or a special-case park layout.

## Measured geometry

[Programme dimensions](../resolver/regional-stock.ts) use whole stair
sections and finite plinth, roof, shop and projection margins.
[Resolution](../resolver/regional.ts) runs the native decoder then the
selected building gallery's own projection via the building-only urban
port. It checks actual indexed bounds, not the nominal wall rectangle.
Final placement also checks the rotated, anchored corners against the
signed site. A turning masonry block has a street bar, a pavilion and an
inhabited return; the inside corner stays open. The horizon uses the
same decoded dimensions, offset, paint and opening rhythm; it is not
a physical shell or an entrance proof. Native neighbourhood geometry
currently selects the lower-cost distance schedule, not the Models macro
inspection tier.

[Panel entrances](panel.ts) use the supplier's real local stair axes and
exterior toe at ground. On suitable sites an unbroken asphalt walk lies
parallel to the block, with physically separate planted beds and paths
to one or two stair cores. An optional bench occupies a measured spare
bay, never an entrance passage. Tight plots keep plain public paving.
Play pairs use a separately reserved clear plot, not the carriageway.
The walk is pedestrian access, not a simulated motor lane.

A previously unleased void may acquire one small public garden alongside
a recovered estate feeder. The two roads do not become a formal square:
a narrow path starts at the measured outside edge of the retained
sidewalk and ends in a small shaded turnout, leaving the rest of the
ground unbuilt. The signed site must be entirely at grade, on dry land,
clear of every earlier allocation (including play and river terraces),
and inside the same contemporary housing district. No permissive fallback
places vegetation or pavement on an isolated or protected pocket.
The court is shaped by two tall, unequal deciduous crowns and a wooden
seat. Wider surveys may seat the lighter companion across the path in an
independent soil bay near the entrance without taking over the rest bay.
The fuller crown uses longer native leaf sprays at the same count, with
measured seasonal and LOD envelopes, never a baked shade patch. This
follows the approach-and-shade logic of real district renewals
such as [Naberezhnye Chelny](https://nabchelny.ru/news/59568), rather than
a decorative mirrored avenue. A smaller or divided lease is left as is.

The Russian panel courtyards keep the same certified grass-bed, kerb,
path, stair and lamp geometry. At Near and Mid, installed grass courses
receive at most one non-colliding layer of darker short and tall fans
grouped irregularly along the foundation bank, leaving the rest mown
and footways and fixture bases clear. The ordinary fine lawn material,
paving, housing and yard grades are unchanged. Winter, private gardens
and Far remain on their existing stock.

## Street bars and corner returns

On a level modern Russian apartment frontage, the [ground partition](parcel-ground.ts)
retains the measured verge and kerb as a continuous public walk. A second,
disjoint foundation bed shares the main lease owner. It is cut only after
the installed provider passes native fit. A single-section masonry block
keeps a 55 cm splash strip around the street wall and its optional wing;
a 3.3 m path follows the actual entrance axis to the walk. A reserved
service bay can add its own 1.9 m pedestrian spur, not a driveway through
the building. In all unbuilt portions the original soil remains visible.
Ordinary apartment substitutes use their measured envelope; unknown
alternatives keep the conservative bed. Private gardens, named panel
courts and non-residential uses keep their own programmes.

Run `tests/integration/vector/russian-parcel-ground.test.ts` for the
owner seam, actual indexed support under the long avenue return and
mirrored service reservations at three levels of detail.

An accepted walk-up or lift slab shares a different contract. Its
[entrance courses](panel.ts) have an unchanged pedestrian face, but the
rear and end walls keep only 55 cm beyond the measured native envelope.
When its supplier is unresolved, or a neighbouring page owns the wall,
the uncut bed remains conservative. No geometry is hidden by decals.
The ground inside a return or behind a trimmed slab can host one
seasonal, non-colliding group of shrubs and grasses. The open side
of the wing and the surveyed walk to the drive stay unplanted.

## Occupied edges

On a populated modern Russian main street, adjacent 4–7 floor masonry
wings can turn away from the street at a block end. Their width is a
whole number of entrance modules. Each return consumes the same depth
allowance as the principal building, not a second unreserved parcel.
A street with no feasible return keeps its ordinary regional stock.

A dense bank can recover a skipped address only through the normal
street clearance, slope and dry-land checks. Try reducing depth before
slicing a full frontage into a narrower one. Detached streets, estates,
villages, relief strips and streets with detail disabled keep their
original parcel policy. This does not bulldoze a green lease for housing.

## Verification

[Street-wall probes](../../../tests/integration/vector/russian-street-wall.test.ts)
exercise signed page ownership, entrance positions, native return
geometry and explicit density and detail overrides.


Short houses can also front surveyed seven metre local links. Verify
that reopened frontage is a real address with a public approach, not
just a wider pad. At a returned masonry bar, the parcel can exchange
whole bays for a separate 5.6 m access strip on the open side. This
needs a straight level urban walk and an unobstructed approach clear
of street ends and poles. Preserve the turn or omit the whole offer.
The dropped kerb rises from the real road deck to a raised pedestrian
crossing. Only the asphalt lane and 6.4 m deep stopping bay get road
grip. Neither is a vehicle spawn lane or a through street. Use
`tests/integration/vector/russian-street-wall.test.ts` for signed
ownership, actual ramp contact, stair positions and packet budgets.

Run `tests/integration/vector/regional-stock.test.ts` and
`tests/unit/vector-catalog.test.ts`. Test a second drawing, a signed
boundary, explicit zero, an independent season, and malformed hard pins.
A cold skyline does not substitute for a packet or a rendered street.
See [the review plan](../../../docs/RUSSIAN_WORLD_STYLE_PLAN.md) for the
mixed and seasonal editor cases.

### Three-building service yards

On the last residential address of a bank, some deep, wide plots can
trade a single frontage or a pedestrian pair for three independent
buildings. Only a higher-density modern Russian panel campaign can offer
this layout. Retain the walk-up pair, detached houses and ordinary infill
elsewhere. A cost-dependent renewal mix can put the lift block at the
back or beside the road, or retain an entirely low-rise group. The two
setbacks, offset rear bar, approach bend and planting pockets follow
the map seed and address, not the current page or detail level.

Four real stair approaches lead to two side paths and a common back walk.
A separate S-shaped lane starts at a signed, lowered public crossing
and leads to a 5.6 × 6.4 m reversing bay; this is neither a through route
nor a full turning circle. Only the lane gets road grip. The footpaths
run independently along the verge and behind the bay. Each building has
its own small footing rather than a single paving slab under the block.
Missing sidewalks, existing reservations, incompatible local context and
insufficient room veto the layout instead of discarding one stair or
borrowing another parcel. See `russian-residential-block.test.ts` for
native ramp, walkway, obstacle and page-boundary measurements.

On sufficiently wide, level service blocks the existing shared rear
walk may lend a two-metre pedestrian branch to one recessed play area.
The narrow buffer beside the real rear house and the owner boundaries
are surveyed together; a short recess with one piece of equipment and
a seat must not touch a stair, the reversing bay or the adjacent lot.
The original vehicle entrance, houses and walks do not move. Optional
stock is resolved as one package, so a rejected part retains the old
yard and may keep its original shade. The near side of the play area
stays clear. This particular rear pocket has no legal motor approach
and never offers a garage; an existing inner garage court remains its
own independently certified layout.

In detailed modern Russian inward courtyards, two modest evening fixtures
go on the opposite shoulders of the already built play recess: by the
approach and behind the seat. A complete two-metre passage and the
equipment's use envelope stay clear. Both fixtures are checked against
the native support and fitted together; if either cannot mount, the
original courtyard stays unlit by this layer. The inherited two-light
scene pool provides nearby spill only after dusk. Far and lower local
detail keep the same yard and omit the extra fixtures.

### Inward housing pairs on the panel belt

A long plot on a surveyed residential sidewalk can instead take two perpendicular
stair blocks. Select a stable bank campaign and keep primary civic, retail, park,
existing car access and exceptional terrain ahead of it. Admit two native stock
envelopes and all their approaches or keep the previous individual street lot.
One offset version exposes a deeper pocket at the entrance; neither version
claims a car through route. Short spurs from the paved spine reach actual porch
toes, using the same stock measurements for their owner and the horizon.

Two independent town layouts preserve this connection: the Long Avenue (138)
has offsets of ±2.3 m around the 2.75 m passing spine, whereas 176 has an aligned
pair reached from a road owned by the western page. The native audit measured
2,517 points on the through approaches at the sidewalk's 5.23 m elevation, plus
the eight transverse stair approaches. Both may still be absent when the retained
residential parcels are unsuitable (for example 101). This is a geometric
verification of exterior walkways, not a claim about vehicle AI or interior access.

### Residential road ends

Degree-one mouths can take a compact passenger-car turning apron only on
modern Russian ground. Survey the entire dry footprint and its receiving
walks before drawing an end; a cut, bridge, streetcar or through-junction
does not get a second surface. Both side walks continue around the raised
kerb. It is an extension of the finished street, not a new edge in the
street graph or a through route. Stay square where turning space is unsafe.

### Park walks

A positive `parkPaths` on an authored field opts into a surveyed park.
Omission does not reinterpret a field by its name. Explicit zero on a local
context, low-detail veto, protected ground, agriculture, hard claims, rail
and water can all prevent the connection. A path connects two real road
footways, never a road centre. The first and last short mouths may extend
to their adjacent public sidewalks; the walk must otherwise lie inside
its own park. Existing access and private lots keep priority. Seat bays
are optional, separated from the accessible band and preferred only where
the same ground and clearance checks can admit the complete widened course.
Only its individual courses reserve planting space, not its full AABB.

### Shared estate destination aprons

The paired residential wings keep the existing 2.75 m walking spine and
four entry connections. For a dry, level reserved court, broad play bays
and quieter seats expose real soil at the unused corners of their
destination pads. The corner lengths depend on the actual swing sweep,
climber, bench and pedestrian opening; the mobility court instead keeps
its cycle-handling area and opens up the transverse bench end. There is
no change to the reserved land, existing shrubs, or driving/parking
admission. Every exposed corner keeps at least 16 cm perpendicular clearance from
those functions; the apron stays rectangular when the remaining cut would
expose less than 2.5% of its area. Role finishes use existing paving and
asphalt stock; they are not a cycle route, a vehicle track or planted
decals over a full slab.

Closely supervised play and a space to talk receive different attached
fittings. The compact play bench and basket occupy only the real deck
outside the equipment sweep, keep the original 2.2 m arrival and reserve
a connected 1.5 × 1.5 m turning bay. Where the mobility court has enough
unclaimed ground on the opposite side of the spine, a second accessible
terrace adds a native round table with independent seats and a litter
basket. Its canopy fits completely outboard of the through aisle and is
omitted in snowy/winter context. The bike-handling rectangle, quiet end,
homes, original planting and road profile are unchanged. Wet, protected,
incompatible or too-small reservations and missing asset stock leave the
already complete court as it was.

Only free outboard edges of the play floor and furnished table terrace
can meet the lawn through a short compacted-gravel shoulder. The native
bearing mesh falls from the unchanged 23 cm top to a 2 mm gauged toe
above the original ground over 0.95 m (0.83 m on a tighter fit). It
tapers toward unmodified ground at both ends. The shoulder is not an
accessible route or a widening of the footway: all original approaches,
equipment envelopes and foot bands are independent of it. The surveyed
shoulder stays inside the estate owner's parcel, away from stock,
wet or relieved ground, and utilities that claim or protect the land.
No garden grade field, original curb, furnished stock or authorized traffic
route is changed when the bank is accepted or refused.

### Contemporary asphalt walks

The street keeps the director's full corridor, not a separately expanded
sidewalk rectangle. Ordinary unsurveyed 7, 8.8, 10.6 and 15 m streets retain
0.95, 1.40, 1.85 and 2.00 m respectively on each side. Flat modern Russian and American
neighbourhoods also choose signed banks before road splitting. The two
optional context sliders `walkLeftDemand` and `walkRightDemand` (0–1) use
the **positive local grid axis**, not the camera or traffic direction.
Auto reads density, centrality and cost at each frontage, with a seeded
tie-break per row/column. Explicit zero requests no *optional* strip on
that side; mandatory access wins over zero.

* A 4.8 m private/service lane has room for one raised bank (1.05–1.30 m)
  or a shared low-speed asphalt lane. With demand on both sides, the
  stronger side wins. This is road geometry, not a vehicle speed limiter.
* A 6.4 m settlement spine keeps one continuous raised walk; denser
  frontage can add the second, narrower bank.
* An 8.8 m town street protects both 1.40 m landing minima in busy blocks and
  keeps at least 2.50 m per motor lane. Peripheral segments can leave one
  lightly used bank open, with the wider raised walk on the more occupied
  side. Neither choice shifts the outer reservation into a front garden.

Hub arms reverse the signed profile where needed. The metered carriageway
axis is offset inside the original corridor; all LODs use the same width
pair chosen before clipping, including the distant skyline projection.
The policy does not reclassify authored roads, diagonals, collectors, rails,
bridge decks, mixed-style seams, relief streets or other regions.

Changing the stone size never moves a house in an
already resolved plan. Inside each walk the larger roadward kerb responds
to local density and the narrow garden edging to local finish cost. Both
adjust to the measured width. The centre is rolled asphalt rather than a
line of bright concrete tiles. Untreated vegetation starts outside the
corridor; no turf or gravel overlays cover the raised landing.

The same stone courses follow the [actual junction and turning stock](../../routes/roadway/README.md#stone-edged-footways-on-a-projected-network)
through the three native LODs. The distant skyline retains the course tint
and broad strip only. Both sides of a traffic-planned zebra taper down,
whereas a courtyard entrance cuts only its signed side. Explicit zero
`urbanDetail`, other eras, high-tech concrete and non-Russian streets keep
their former pavement. A literal zero for density or cost is not a request
for the default stone width.

### Planted gaps by the stairs

In modern Russian slab pairs and their L-shaped return wings the **actual**
foundation, landing spurs and common walk define the usable planting strips.
Broad and narrow tree habits occupy separate street gaps. Where the stagger
leaves a full unclaimed pocket, a canopy shelters the end of the rest bay.
A single non-colliding foliage mesh per walk adds low shrubs and loose grass
fans on soil, with reduced fans at Mid and no additional Far geometry. It
stays inside the walk owner's crop envelope. Snow cover, winter and authored
exclusions suppress planting; the plan and the grade of the walk do not move.

### Walk-up and lift blocks on a surveyed grade

A hand-drawn city with urban relief may contain a denser modern Russian
residential overlay. The overlay can ask for apartments without flattening
the underlying town. This is **not** a change to the terrain mask: a flat
or automatically generated town does not acquire hills from this option.

On eligible streets the ordinary district draw may nominate a four/five
storey stair block or an eight/nine storey lift block. [Survey the full
bearing course](panel-terrace.ts) again using the selected supplier's actual
entrance axes and tread depth, not the detached-house footing. Only accept
one or two level stair landings, enough ground for a path, at most 1.42 m of
bearing relief and at most 8.5% rise along either approach edge. A blind
retaining course reaches below the low side. The public footway keeps its
own cross-street level. If the survey fails, keep the already admissible
detached lot. No roads are carved into cliffs and there is no implied
vehicle crossing or second stepped courtyard on these plots.

[Native fixtures](../../../tests/integration/vector/russian-panel-grade.test.ts)
exercise the single and double stairs, including a real sidewalk owned by a
neighbouring page. They measure support and walking triangles, not only a
plan slope or a projected pivot. Flat, American and over-steep controls
guard the boundary of this incremental rule.

A wide retained base does not imply an equally wide sidewalk. Intersect
each outside edge of the public courses separately with the serving street.
Where a matching straight, uncontrolled junction arm continues the same
walk, at most its outside metre can be used. Otherwise stop at the street
socket. An approach that no longer fits both stairs is not a candidate.
The test samples walking support on **both** sides of the complete physical
lip, since the corner outside the last stair can still overrun a turning lane.

### Compact house gates

A small modern Russian settlement does not acquire an urban square pad.
A separate clearance pass can extend a retained plot by 40 cm up to a
matching signed road. On rejection the original house stays; no extra path
is admitted. A short gate walk starts at the admitted front wall, not
at the middle of an estimated bounding box. Its porch end stands 30 mm
above the soil. The other end flares into either a raised walk (230 mm)
or the shared asphalt edge itself (80 mm). Terminal curves, tram tracks,
grades, heritage roads, other regions and explicit detail-off wards stay
outside this rule.

The strip belongs to the house's original owner throughout the three native
LODs. If the home fails to resolve, no isolated garden path is left behind.
This is a pedestrian link, not a generated car entrance or a new speed rule.

### Divided edge gardens

On sufficiently broad, deep and flat Russian plots already selected for detached housing, an asymmetric subdivision can keep two independent homes instead of spending the whole frontage on one. Its two trimmed gardens remain in the original reservation. Distinct rear depths leave a discontinuous edge to existing vegetation; the strip between fences is planted space, not a road or a second public route. Both private paths reach a retained native sidewalk on the same road. No subdivision is placed at a village gate, on slopes, over water or historic claims, on unsupported banks, in a dense core, or across page ownership. Other sites continue to use their existing house and road rules.

The planner reuses `homestead.ts`, its native `garden-home` pavement and the same izba/cottage stock. A closed native fence course returns to the front entrance on each side; adjacent mesh chunks share one physical post. These small plots do not admit vehicle access, and they do not replace wider houses and garages elsewhere in the row. `urbanDetail: 0` and non-Russian local overrides leave the original plan intact.

### Compact private masonry

A village without a raised public forecourt can still source the common
Houses builder from the regional [cottage palette](../../russia/private-homes/parameters.ts).
Each compact modern Russian house offers a hipped or gabled roof and
brick or plaster walls. Pitch, eaves, window spacing, porch projection,
dormers and trim vary within the existing nine suppliers per arrangement.
The local address, not the road centre, determines regional eligibility.
The same settlement can retain timber homes and occasional inns. Snow
recolours the roof without changing the lease or freezing the house out
of the resolver. Explicit detail zero leaves the original stock intact.

The planner requests material courses only for these inferred masonry
addresses. This changes no street, garden path, door or page owner.
The [native tests](../../../tests/integration/vector/russian-private-entrances.test.ts)
compare both curb and shared-road approaches at three native distances.
The coarse horizon preview is a separate projection, not a fourth
interactive building.

### Timber street houses

The same private address can support a low working cottage, a conversion
with a lit loft on a deep plan, or a two-storey house with boarded upper
walls on a masonry base. These are construction rules for existing Russian
housing suppliers, not copies of named properties. The [Perm library's
Visim history](https://www.gorkilib.ru/events/10398) documents mixed
wooden and half-stone stock; the [Perm conservation inventory](https://base.garant.ru/43097654/3e22e51c74db8e0b182fad67b502e640/)
describes boarded upper floors, masonry window surrounds and hipped roofs.

A loft needs enough roof run for the side dormer. Its chimney is on the
opposite slope. The two-storey house instead gets two stacks and a shorter
ridge. Cost affects the frequency of loft conversions and whitewash, not
storey count. Neither programme moves the front steps, grows the plan or
adds a second entrance. The native and horizon suppliers use the same
section; the horizon omits minor chimney and window geometry. Season only
changes the cover. Manual buildings, protected facade controls, industrial
or service plots, other regions and zero-detail requests keep their recipe.

### Private boundaries on individual street addresses

A walk-only Russian urban homestead on dry, level land can keep a full
private boundary without inheriting the open plan of a common apartment
court. The original doorway, public bank, garden, trees and rear terrace
furniture do not move. Side and back courses return to one real opening
at the current front path. Straight rail pieces own each post once; they
keep the original native house owner even where their vertices extend
over a signed page boundary. Previous front strips are replaced only
when the complete boundary resolves.

This optional version does not fence vehicle or garage fronts, grades,
water, authored exclusion strips, settlement gates, two-lot subdivisions
or the shared apartment courts. It uses the measured private plot, not
the wider public pavement. See the [native homestead regression](../../../tests/integration/vector/russian-home-enclosure.test.ts).
### A civic square on an existing street

A compact civic hall and public square can take a broad, deep, at-grade parcel in an active Russian centre. The adjacent established shop must use the same retained bank. Its frontage remains unchanged; the square's own approach connects to the street instead of claiming a shortcut across the neighbouring lot. Its open middle uses native public paving, and the existing historic provider supplies the working geometry of the street-facing doorway, landing and steps. A choice of hall height and roof, the width of the court, shade and edge seating reflect the site and seed. It is a semantic civic frontage, not an assertion of a playable library interior.

A church, designed park, construction site, hard editor exclusion, rail or absent/graded footway keeps its previous use. Before native projection the planner holds the hall, court and approach together; if any required stock is missing or does not fit, the old parcel programme survives. These placements do not alter a signed road or designate a new public right-of-way. The civic hall, court and reserved walking approach must stay outside explicit Industrial and Service land. An adjacent district can touch the boundary, and a higher-priority Mixed pocket can keep the site available. Manual placements and the numeric industry slider keep their existing meaning.

The [side meeting place](civic-forecourt.ts) can share the court with the shop-side bench. A street-facing sculpture stands outside the 4.4 m central corridor, with at least 1.9 m free between its envelope and the seat bay and an open return on both ends. Two low seasonal stone troughs bookend the bench rather than crossing the door axis. They can still mark a rest stop without a sculpture. Declining a fitting does not revoke the hall or create a new reservation. The local detail level, available space, planting permission, winter and snow affect the choice independently of geometry LOD. A tight square keeps its simple approach.

Verification: `tests/integration/vector/russian-civic-square.test.ts` checks physical pedestrian contact in Mixed City (30691), unchanged construction and theatre in River Town (23041), a later editor exclusion and native hall fallback.

### A fenced nursery in the panel belt

The [nursery planner](nursery-court.ts) starts with a service need, not a free rectangle. Only an unpinned civic lobby in a dense estate may consider it. Within an 80 m walk-scale catchment, at least four distinct local apartment addresses must flank the site on both sides of the future public approach. Water separates neighbourhoods. This is a proxy for nearby families, not a population survey or a route-search result. Next, a dry and level 33 × 32 m or larger site must keep both footways on the same signed local street, clear of junctions, reservations, protected ground and conflicting land uses. Clubs, existing housing, commerce and authored plans take precedence.

One gate leads to two activity bays and the nursery's main entrance. The second accepts hand carts at a separate side door, never by driving through the play area or cutting the road. On a busy, broad site the play pad expands, a pair of swings turns across its back, and a low climbing frame occupies the front. Otherwise a single swing uses an outer lane beside the climbing frame. The staff walk takes the less busy flank where the bank allows it. A trellis, seat, cycle parking and staggered beds frame the waiting area. A continuous fence separates both open pedestrian gates. The building, paving, two gates and equipment are admitted together or the old frontage returns, with no orphan driveway.

[Native checks](../../../tests/integration/vector/russian-nursery-court.test.ts) exercise different real estate layouts, editor order, two entrances, missing stock, a narrow exclusion, a retained one-sided office catchment and neighbouring play space. The examples use ordinary world seeds; none select a plan in production.

### Light industry on explicitly declared working land

A dry, broad Russian parcel on a retained local road can host a short working court, with a warehouse and a smaller workshop sharing one hardstand. Both use the existing Buildings industrial provider. A site and its rear/side margin must be wholly covered by the authored Industrial land-use category, not merely have a high numeric industry slider or an industrial pivot. A single signed curb ramp links to the surveyed road bank. The two loading portals and continuous paved apron occupy the original lease; the open working strip belongs to the site, not a new through street. Buildings are staggered and can mirror based on the seed. The renderer reuses the same native procedural roof and envelope controls as other Buildings assets.

The first implementation admits level encounters on narrow local roads with an actual receiving bank and available clearance, not rail depots, mixed streets, water, grades or arbitrary vacant land. Required pins are retained. If either native building or the apron is unavailable, the compound and its road cut are not published. Service zoning, heavy thermal/refinery leases, old worlds, and the intensity-only legacy choices are unchanged. This is a fictional play-space layout, not a real industrial traffic or engineering certification.

Verification: [native workyard tests](../../../tests/integration/vector/russian-industrial-court.test.ts) inspect two authored areas, three native LODs on the first site, signed contact at both loading portals and negative category, manual pin and stock-rejection cases.

### Off the signed shared residential head

Only an occupied shared residential court with independently assigned
door paths, a connected walking route and a real public curb receiver can
reserve this parking family. The number of homes or staircases is not a gate. Only a dry, locally residential pocket
may lease space from it. The planner keeps the entire longitudinal resident
course at its old height. One short raised crossing links the existing turning
head to the ramp, small asphalt feeder and an **empty** berthing space. It does
not widen the public entrance, displace play, or turn an ordinary courtyard
walk into a car route. Authored reserves, land-use vetoes, the complete padded
wheel/body sweep and actual bordering stock can all decline the lease.

This layout is one transverse pocket, not a promise of a universal parking
pattern. If that form cannot fit, the original court remains open. Some
physically clear grass edges get a short transparent green welded panel;
there is no blanket perimeter fence, parked vehicle, or generated animal.
