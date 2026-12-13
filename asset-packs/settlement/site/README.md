# Settlement site generation

[Settlement pack](../README.md) · [Stage 1 requirements](../../../docs/STAGE_1_WORLD_GENERATOR_PLAN.md) · [Goal-driven composition](../../../docs/GOAL_DRIVEN_GENERATION_PLAN.md)

[Stock policy](../semantics/site-stock.ts) declares offered services, stock dimensions and storey capacity. [Scoped service rules](../semantics/rules/site-service.rules.ts) derive missing obligations. The [editable sketch](sketch.ts) is translated into ordinary director IR by the [host](../specialists/site/README.md). The host binds and authorizes the roles before handing their resolved obligations to the CPU specialist. Neither stock names nor preset identities select a placement or routing algorithm.

## Survey and measurements

The [specialist contract](model.ts) uses a 5–48-cell square survey, 1–10 metres per cell. Row-major Z then X addresses the field. The stock foundation is an odd rectangle of 1–9 cells per side. The [physical recipe](../builders/site/stock.ts) also measures its oriented trim, awnings, arms and other projections at both detail levels. [Reservation](footprint.ts) includes each cell with positive area inside this conservative metric envelope. A pin fixes the centre. A region or surveyed cell mask constrains every foundation and projected cell. A shared cell edge alone consumes no area. Exact quarter turns rotate the local +Z front. An intrinsic opening, active service requiring access, paired station or explicit transport connection reserves an exterior approach. An idle rock or lamp only needs its own space and support. Flat foundations and their access cells share one measured height. Near and apart compare Manhattan distance between centres inclusively. West and north require projected separation of at least the requested distance and at least one cell.

A [contact inset](contact.ts) moves a centre by a distance in metres. Search and verification allow for binary64 rounding when converting that inset to a lattice coordinate and subtracting the two centres. The error bound scales with the coordinates on the measured axes and is below `1e-13` cells throughout the supported survey. Axes with two integral endpoint coordinates use exact comparisons. For example, two centres 0.94 m apart on a 2 m grid satisfy both a minimum and a maximum of 0.47 cells.

Water, road and exclusion samples are exact positive/absent coverage. Height is a fraction of the requested relief in metres, forest and rock samples fix their local density, and positive clear paint forbids both. Zero clear paint requires a positive forest or rock density. A separately painted zero density still excludes its own channel. Combining a non-clearing with a required road, water or two zero densities is contradictory. Density specifies the field and does not guarantee an individual tree at every station. Unpainted cells are free generation choices. An exclusion prohibits transport and stock. Water, transport, foundations and required access stations stay clear of scatter. A station cannot erase conflicting hard paint to achieve a placement. A bound floating role first tries existing wet coverage. If the survey delegates its missing support, the role may construct exactly its wet footprint and one adjoining wet station behind it, leaving its required outward landing dry. The optional `preparedWater` list attributes those measured stations to their roles and never increases the requested natural lake or river count. A hard dry footprint rejects the alternative. Positive paint on the same wet and road station requires an actual dry bearing on each side of the wet span.

[Terrain](terrain.ts) chooses bounded coherent height/density fields, edge-to-edge four-neighbour stream paths following seeded meander guides, and non-overlapping connected flood patches grown from a 2×2 lake nucleus. Hard dry sites can bend a stream or block a basin. Flow records describe connectivity across the survey; the current flat water datum does not model discharge, conservation or downstream flow elevation. The shore-distance transform leaves room for a path and deck on the first unpinned bank. Its inland envelope rises by half the admissible dry rim-to-rim height difference per station, with the requested relief as an upper limit. A connected foundation uses its approach elevation when the height is free. Painted height and existing locks take precedence. A geological terrain or watershed builder can supply different observations in the wider engine.

[Station domains](domains.ts) intersect parcels, fixed centres and rotation-independent footprint limits. North and west relationships give lower bounds on a single axis. Proximity gives upper and lower bounds on both axes. Bellman–Ford propagation tightens them across chains in either direction under the same site work allowance. A positive cycle, disjoint hard bounds or an incompatible fixed medium rules out this particular provider assignment. If no cardinal facing is specified, a contact maintains its full facing uncertainty until orientation search. A required cardinal front narrows the oriented rectangle and possible entrance station. For a paired use the asset front faces its mate, so its external access normal is opposite. Passing this filter leaves exact distance, reach, occupancy, terrain and transport checks outstanding. A partial pass cannot certify a conflict.

Each land footprint holds a common elevation across all incident terrain quads, including diagonal vertices. Only the footprint and its approach clear surface cover. Adjacent owners can share the outer height samples. A hard height or wet neighbour participates in the intersection before placement, then [verification](verify.ts) measures the final patch after roads. This conservative rule can refuse a tightly terraced site that would require a retaining wall. [Triangle tests](../../../tests/integration/settlement/site-exploration.test.ts) compare actual ground and support surfaces on level and sloping sites.

[Placement](solve.ts) orders roles by pin, habitat, footprint and constrained relatives, and explores seeded centres and orientations. Once a physical joint has one placed endpoint, the other has at most one adjacent position and facing. The search tests that forced choice before branching on unrelated stations. An obstruction can therefore reject the current orientation immediately. All ordinary parcel, support and access checks still apply. This search order can change the first solution for fresh requests. Restoring a published plan uses its recorded placements and never reruns the search.

Nested stock compares mandatory centre relations between co-occupants of
one measured owner as soon as both poses are known in the current reservation
branch. [The common pose predicate](contact.ts)
uses the final quarter-turn and exact subcell adjustment, not raw anchor cells
or an unplaced peer's pin. It eliminates only a definite violation; physical
floor, occupancy, aisle and cold verification still run independently.
In the [occupied fit test](../../../tests/integration/settlement/site-occupied-fit.test.ts)
a Levels Gallery with two already selected cross-pack furniture roles could
exhaust the former 2,000,000-probe allowance on an unpinned Homeware placement
even though the exact target was feasible. The unchanged request now needs
15,103 charged probes with the same verifier and a smaller test cutoff.
A turned variant verifies a different free station after a real Bookcase
occupies the first one. Exact collisions, unavailable survey evidence
and work exhaustion remain separate no-write outcomes. The counts measure
charged search work on these requests, not wall-clock or mobile throughput.

Before scanning a station domain the planner intersects its region and pin with the conservative bounds of fixed neighbours. A contact uses raw adjacent reservation cells, while proximity to an offset object uses its physical centre. Unbound relationships wait for the second endpoint. Each branch records scratch ownership, ports and height locks. [Transport](roads.ts) runs a least-cost search on dry land with explicit straight bearing-to-bearing edges over wet runs. Existing links can share asphalt or a deck. A painted wet station retains both eligible bearing axes until the whole arrangement grades successfully. A pair of graph-distance envelopes uses the [road cross-section](road-profile.ts), including the widths of the level hubs and the clearance required by the upright walker. Wet running surfaces sit 0.12 m above water and dry running surfaces sit 0.045 m above their stations. Ramps share the plane between the two hub rims. At a one-metre pitch a 0.15 m bank supports this crossing, while a fixed 0.24 m bank exceeds the available run. A three-metre pitch admits a 0.40 m bank. A rejected route or elevation assignment releases its provisional stock assignments. Six terrain/layout alternatives share a default ceiling of two million charged probes; exhaustion or an incomplete numerical search has no authority to prove world-level infeasibility.

Two independently usable routes can confer an unintended at-grade junction
when the composition lays them on adjacent stations. A failed lower grade
envelope can [recover the conflicting dry chain](grade-conflict.ts) between
two immutable datums. Only if its total allowable rise is provably too small,
the placement tries omitting optional paved stations of that chain. Positive
road paint and every physical landing retain their original authority. Each
alternative reruns the ordinary routes and full shared grade; omitting a
station never changes its terrain or the Director's masks. The retry checks
at most eight distinct sets of omissions and pays up to 16,384 extra probes
within a quarter of the field's remaining share, including new path scratch.
A local cutoff gives the surrounding search a budget gap, not a proven
contradiction. Wet, named-span, signed-frontage and occupied routing keep
their existing behavior. The original first route is unchanged if gradeable,
and no retry state is part of an archive.

The [independent checker](verify.ts) reconstructs the stock envelope and its transformed footprint cells, straight dry bearings, lake and stream membership, grade, paint and route components. It catches detached roads, broken spans, signed directional inversions and altered stock or field values. Only the host can publish the complete verified result. This check certifies station geometry, while final surface construction, capsule sweeps and optical queries use the actual [geometry](../builders/site/README.md).

### Independent surface terminals

A trusted dry replacement recipe can opt into `approaches: "opposed/v1"`.
The two exclusive stations lie one cell beyond the local ±Z body ends.
[Demands](landings.ts), flood pruning, assignment, grade locks, water
controls and [verification](verify.ts) distinguish them by endpoint,
not by request ordering or the owner's type. A rejected choice releases
both leases. Legacy requests and ordinary doors still connect front to
front. A different compatible supplier must prove both physical rims and
the continuous interior itself: a name is not geometry. See the
[typed opposed request and cold checks](../builders/site/through/README.md#two-public-approaches).

## Roadside setbacks on the local survey

[Straight roadside bands](roadside.ts) are an authoring convenience, not a parallel
placement engine. Use a road course already drawn in the editable sketch. One
`roadside` entry specifies its `course` ID, zero-based `segment` start vertex,
perpendicular compass `side`, the inclusive cross-section `gap: [minM, maxM]`
from the dry path edge, and ordinary `roles` to fit there. For example, attach a
`light` population, a `street-fixtures:Barrier` or any compatible installed
capability. You may combine a band with a role's own palette, count, pin or region.
The selected supplier, pose and position are not determined by this convenience.

Projection intersects existing footprint regions with the cells whose entire
area fits the metric band. It also requires hard dry path coverage; the strip may
not sprout trees, rocks or a parallel road. The inner setback has an explicit
exclusion so unrelated stock cannot consume it. The minimum distance conservatively
allows arms out to the half-pitch station boundary; the maximum uses the narrower
guaranteed path cross-section. No change to author-owned paint can erase a
conflict. The normal geometry checker tests actual stock bounds and terrain fit;
only the ordinary World action publishes role owners. An absent or empty band
changes nothing. At most eight scoped bands share 512 station visits.

Only straight cardinal segments between real local survey stations are supported.
The end hubs are not counted as roadside space; corners, wet decks, arterial
connections outside the local survey, and access from the road to an individual
fixture are separate obligations. There is no inferred automatic furnishing of
an unrequested district and no signed remote ownership. The current structured
form accepts a serialized band and preserves it while editing; it does not
supply a graphical band-drawing control. Typed Director requests can author
the equivalent course, paint and footprint clauses directly. The ordinary
[Composer and cold-geometry proof](../../../tests/integration/player/p20-roadside.test.ts)
varies sides, pitches and palettes and compares the actual indexed path edge to
native mesh bounds in both resident LODs. It also checks two independent
populations with count ranges and a named member: the narrower band admits
compact fixtures only, and the supported named member's otherwise valid pin
cannot escape the inherited offset band or cause a partial commit.

## Sampled regional fields

[Resolve region defaults](zone-fields.ts) is a pure projection, not a registered operation or a placement proof. Begin with the authenticated polygon masks under the same spacing as the survey. A zone is **more specific** on a channel only when its set of covered cell centres is a proper subset of another zone's set and both assign that channel. Continuous area, polygon name, declaration order, number of vertices and bounding box do not rank zones. Different outlines can select identical cells.

At each cell, remove strict supersets. If the remaining declarations agree exactly, retain that value and every source name. Otherwise the station is disputed. A third nested zone can resolve an overlap. An explicit field sample (including zero) wins on its channel only. Contradictory direct samples are errors, not a priority order. A required road course, exact terrain constraint or object relationship is not a direct sample and must still be checked independently. An empty region is not a vacuous success. Changing an outline must re-evaluate the projection, never move a user's explicit cell.

The resolver accepts at most 16 sampled zones and 4,096 distinct active cell/channel pairs including direct marks. One 16-bit mask per station and one containment intersection per zone avoid an all-pairs polygon test per cell. Only a `Resolved` result can be considered for placement; `Conflict` includes a diagnostic preview, not a partial grant. The [independent set oracle](../../../tests/integration/settlement/zone-fields.test.ts) compares 192 overlapping arrangements and exercises the highest mask bit, moved children, equality, contradictions and the work bound.

## Validation

[Boundary and access controls](../../../tests/integration/settlement/site-reservations.test.ts) exercise an off-centre lamp against an exact parcel and survey edge, idle and active roles inside blocked approaches, and rotated or mirrored painted crossings with competing slopes. A route may revisit a painted bridge orientation when another height lock conflicts. The [joint dry-route test](../../../tests/integration/settlement/site-joint-grade.test.ts) compares two required ordinary routes between four pinned Civic/Utilities owners, including an alternate rotation and elevation scale. It checks exact historical checkpoint digests, the native near/far detour, a Havok round trip, and atomic refusal when the only remaining or explicitly required paved shortcut is incompatible. These remain bounded least-cost proposals; a refusal can mean unexplored alternatives.

Run `npm exec vitest run tests/integration/settlement/site-spatial.test.ts` for [corruption controls and 120 independent seed/scale/shape variants](../../../tests/integration/settlement/site-spatial.test.ts). Dry paint, overlapping support, concave masks, barriers, stale geometry and search budgets have separate checks. The same search places a boat on water, a signed oblong constrained to a narrow mask, and a dry public-route network with no stock-specific branches. One survey is loaded at a time; an independently scoped multi-level interior, tide model, diagonal road, arbitrary yaw or steerable traffic needs its own supported evidence.

Service dependencies use `bind-compatible` slots with directed assignment semantics. The host may try a declared bench for a work surface or a shared light for two trading points. [Paired use ports](contact.ts) independently check capacity, spacing and facing. The [host's production tests](../../../tests/integration/generation/site-composition.test.ts) vary ownership, failed pins, unobserved guards and the availability of a free peer through publication and cold recovery.

When a pinned role must occupy a named clearing, its prepared physical projection guides provisional water channels and clearing growth. A feasible canopy may share its entrance cell and still needs complete feature membership there. The [mixed-scale holdout](../../../tests/integration/settlement/site-reservations.test.ts) checks twenty seeds through admission and cold recovery, including an altered clearing that no longer contains the canopy.

## Conditioning terrain on sparse intent

[Contact selection](anchors.ts) uses pinned bodies to constrain terrain trials. A dry pinned building can steer a free watercourse around its projected envelope. A pinned berth can direct basin growth. Other placements are free to respond to the sampled land. A trial can change the nominated orientation, bank and dry patch. Hard paint remains fixed in every trial.

[Named coverage](features.ts) assigns the leading stream and basin entries to sorted feature names of that kind. Anonymous water and wet paint cannot discharge a named obligation by accident. Dry patches are connected, non-overlapping cell sets. A clearing has zero rock and vegetation. A forest or outcrop requires at least 0.6 of the respective field. These describe the terrain channels. Individual stock objects have independent bindings. An optional area is exact. Explicitly sampled cells and required projected cells restrict growth.

For each target, a two-pass Manhattan distance transform makes candidate proximity tests cheap. Cold verification independently traverses connected cells and compares the actual projected cells against the selected coverage. It includes awnings sharing an entrance even though that space can be used for access. A route still requires a constructed walkable path. [Domain reduction](domains.ts) first propagates cardinal and diagonal intervals, then checks possible connected components on the immutable obstacle map. Unknown stations stay available and a wet strip can still take a bridge. A solid excluded or explicitly painted no-road partition cannot be traversed. Temporary locks from the occupied-site adapter stay with the authoritative route check. When roads alone are forbidden, the footprint can still occupy those cells: compare possible **ports**, not building centres. For odd stock depth D, each possible front lies (D + 1) / 2 cells along one of the four directions, even for rotated, masked parcels. A positive component check is only a necessary condition.

The [public reservation controls](../../../tests/integration/settlement/site-reservations.test.ts) compare vertices at both detail levels against allowed cells, including 1 m surveys. [Spatial tests](../../../tests/integration/settlement/site-spatial.test.ts) reopen a single-cell gate and verify that the route uses it. Search is bounded, including six terrain variants. Thin winding corridors and coupled free patches can remain unresolved.

The [site registration](../semantics/site.ts) exports `siteRuleGuide()` for the generation inspector. It describes each scope request and service dependency using the actual rule slot and directed dependency. Registered provider outputs determine which stock appears in the inspector. The captions are independent of saved catalog digests.

## Shared spatial operations

[Placement search](../../../packages/spatial-solver/search/README.md) supplies reversible
traversal, difference propagation and a cardinal least-cost path for both terrain channels
and roads. A trial retains local authority over valid path edges, terrain, joint insets,
candidate ordering, locks and service ports. All alternatives share a single work account.
Route starts, expanded crossings and feature comparisons consume probes, so a search
near its limit can stop earlier. No published placement is resampled during recovery.

[Measurements](../../../packages/spatial-solver/geometry/README.md) use the same inclusive
proximity and clearance comparisons for fractional centres and discrete projected cells.
The independent [feature checker](features.ts) still compares cell pairs directly and the
[site checker](verify.ts) reconstructs final occupancy, relation direction and route evidence.

The worker [negotiates](negotiation.ts) provisional hydrology and graded placement through the shared [specialist search](../../../packages/generation/specialists/README.md#backtracking-across-operations). Grading declares its scoped hydrology read, so the search verifies a surface before invoking placement. A placed footprint can change terrain height locally. The same named river and lake paths survive the join. A downstream route rejection reopens placement, then watercourse selection. Each candidate retains its fair share of the original survey budget. A staggered no-road strip leaves a connected zigzag through water but no straight dry-to-dry span. This exercises the downstream rejection path in the [spatial tests](../../../tests/integration/settlement/site-spatial.test.ts). A sampled failure supplies no proof about unsampled terrain. A dependent [signed-land check](../specialists/site/operation.ts) may refuse a locally verified candidate and leave its alternatives open under the same survey and budgets.

An [occupied survey](occupied.ts) contributes one established terrain candidate to the same bounded [specialist negotiation](negotiation.ts). Existing placements are reinserted with their complete recipe and original quarter turn before a new footprint is tried. Retained roads, water, vegetation and elevations remain fixed. An authorized connection to a fresh owner can extend a route over empty level ground or span an existing watercourse. Every incident ground quad must be level to avoid a road-bed cut between measured stations. Hard exclusions and foreign reservations apply to every step. An occupied road blocks acceptance. Verification independently rebuilds the body and spill mask, then replays only new transport demands from the prior survey. Comparing the full tile array catches arbitrary connected spurs that a component test alone accepts. Foreign claims reserve every positively intersected survey cell. The independent postcondition compares the old stock and terrain and remeasures extensions against those obstructions. The [multi-seed physical test](../../../tests/integration/settlement/site-additions.test.ts) checks an added lamp and separately rejects a covered station and an altered old pose.

## Physical requirements from another package

A [survey specialist](assessment.ts) receives one provisional joint layout, after base support, water and route checks. It may request additional readings and provide alternatives for readings requested by other packs. The [network](../../../packages/generation/specialists/negotiation.ts) matches keys under this survey only. Usable readings require an independent local check and all applicable joint checks. A conflict resumes the worker's pose search. Missing evidence cannot authorize a write. Replay recomputes the bounded measurements on the exact saved layout without searching for a new layout. The measurement envelope is 100,000 operations per proof and the placement worker additionally charges its shared probe budget.

A [conditional reader](../../../tests/integration/generation/site-conditional-budget.test.ts)
can exceed its local proof limit at one observed location. The shared search
keeps that gap and may still verify a different location on the same remaining
work account. A hard pin on the costly location stays unresolved with
`BudgetExceeded`; local feedback does not reset the shared limit or relax a pin.

The [two-pack control](../../../tests/integration/generation/site-assessments.test.ts) first observes an unconstrained placement. An independent policy requires another position and asks a separately installed instrument to measure it. Removing the instrument refuses publication, and reversing installation order reproduces the cold readback. Service capacities count distinct directed consumers over the full graph. A stock capacity cannot enlarge an exclusive physical contact port.

### Provider-bound component graphs

An installed stock recipe can opt into one qualified `graphOperation` and must supply a physical reader. The [bounded graph input](topology.ts) records exact local node IDs, directedness, edge IDs and endpoints alongside that operation. The default remains eight nodes and eight edges. An immutable recipe can declare both `graphNodeLimit` and `graphEdgeLimit`, bounded by 16 and 24 respectively. These two counts must fit the **same** supplier. The canonical writer stops at 1,536 bytes per owner and the aggregate cap is 6,144 bytes per request. No code or solver-supplied coordinates travel in these values. [Placement verification](verify.ts) compares them with the original role before checking actual geometry. A graph-bearing candidate cannot stand in for an ordinary one or vice versa. [Levels circulation](../../levels/site/README.md#named-circulation-graphs) is one implementation.

An opted-in recipe receives a probe callback during [budgeted construction](../builders/site/stock.ts). A trial debits the same work account as an emitted face. Reporting local exhaustion produces `BudgetExceeded`, not a lack of suitable geometry. Offline reconstruction still uses the recipe's fixed private bound and verifies the result. [Coverage](../../../tests/integration/settlement/room-stations.test.ts) includes both failure paths, capacity declarations, too many bytes with otherwise legal labels, and the original 8 + 8 provider.

A recipe may also register `graphSelection: {operation, maxEdges}`.
The owner retains at most one optional selection. It contains a qualified
operation and sorted edge IDs, not another mutable copy of the endpoints.
The same row must admit both the base and selector. Both input graphs are
charged to the aggregate allowance and the complete compact selection
still fits the per-owner packet. See the [source join](../specialists/site/topology.ts)
and [two named turns](../../levels/site/README.md#pinning-individual-turns).

An optional `graphFootprint` qualifies one owner's graph with hard
`(entity, node, profile, width, depth)` constraints. The two text arguments
are a local graph ID and an installed supplier's profile key. Lengths
normalize to metres before duplicate comparison. The packet contains
unique pins in node order under the same byte limits. An exact native
reader must accept the base graph and all its pins together. The
[Levels implementation](../../levels/site/README.md#hard-chamber-dimensions)
checks the actual supplied floor fans; other rows do not inherit this
operation by sharing a graph shape or symbol.

### Nested placement

[Supported volumes](interiors.ts) participate in the ordinary placement search. An
optional `interior` on a directed service contact declares a surface part name,
wall margin, clear height and longitudinal aisle width in metres. The target
and its physically mated partner occupy their supplier's floor. Only the host
reserves terrain. A dead end can reopen an earlier pose, a shell or a stock choice.

A registered, unsocketed service with native bearing can opt in to
[quarter-cell sampling](interior-phase.ts). Try existing whole-cell
centres first, then one local setback of one quarter of the survey pitch,
along the negative facing axis for each permitted orientation. Each
candidate spends the same bounded probes as a whole-cell trial. A result
stores only the optional marker, not a free offset. The complete body
must stay in its integer reservation and satisfy the same host, aisle,
sibling and both-detail bearing checks. Existing members keep their
original phase. Joint, entrance, socket, pin and unrelated roles cannot
acquire one. This is not continuous packing or an extra room survey.

For a **fresh**, measured and phase-authorized role on a centred plate, a
necessary-condition check can stop one failed supplier tuple early. In
the owner's transverse frame the relative station is an integer times the
pitch. An unturned body contributes its complete local X bounds. A body
facing across the aisle contributes its Z bounds with zero or one quarter
pitch setback. Reflecting both interval and setback swaps the two banks;
no symmetry of the furniture itself is assumed. Each of the six bank
intervals is widened slightly before testing for an integer. No integer
means no terrain variant can help this tuple. The coordinator may still
change either provider. An integer proves nothing about the actual fit:
depth, occupants, obstacles, support and every original check remain due.
Missing evidence, offset sockets, joint and pinned dependents never gain a
contradiction from this bound. See the [exact tangent and alternate parent](../../../tests/integration/settlement/site-native-support.test.ts).

The [packed contact](../specialists/site/venue.ts) distinguishes bodies from
occupied cells. Count and density still refer to distinct identities. For
`site:coverage`, union the positive-area cells of each member's transformed
support envelope across both detail levels. This is a conservative rectangular
reservation, not a pixel or triangle-area fraction. A shifted desk can occupy
two cells, while two disjoint desks can share one. A partial placement can
exceed the upper bound but cannot yet disprove the minimum; the final reader
rebuilds the union from all members, including ordinary rotated foundations.
A group without this contact keeps its nominal foundation arithmetic. Without
a coverage clause no extra cell separation is imposed.

Both LODs must provide an upward, centred rectangular face. The lowest such
surface defines the datum. Measure the bottom of the child, including inclined
feet, and transform its complete envelope before applying spatial masks. Other
face bounds intersecting the free height are conservative obstructions. This can
reject slanted details. Arbitrary sloping floors and selecting a specific upper
storey require a different support contract. The independent [tests](../../../tests/integration/settlement/interior-services.test.ts)
exercise three seeds, nested functional stock and an outside road, a false support,
a blocked aisle, a protruding surface and cold reconstruction.

[Regional continuation](frontier.ts) is a projection of an already verified joint survey.
An outbound D4 port is keyed by the retained station and axis, not by the requesting camera.
A named river keeps both endpoints and its semantic feature ID. A painted rim road or an
outward dry approach must keep its station grade and measured width. A wet outlet needing
a far bridge bearing the survey cannot supply explicitly refuses the whole continuation
before display. It never turns a longitudinal river into a path or edits the existing plan.

A finite set of disjoint lateral envelopes constrains all future bends. Each guide moves
at most one station per row; the inside turn owns both stations, so diagonal proximity
cannot substitute for a cardinal crossing. Outside the retained area a one-station collar
preserves shore classification and grade, blending free relief, rock and canopy channels
back to the same signed field family. The datum models standing water, not discharge.
No derivative station issues an asset, revises the committed survey, or implies a permit
to place additional houses. The survey's actor and stock authority remains closed.

[Gateway checks](../../../tests/integration/settlement/site-frontier.test.ts) transpose a
declared channel, change seed, pitch and name, walk its continuation in both directions,
reopen the root and compare original geometry as well as signed identities. The impossible
case first commits a legitimate transverse bridge, then refuses its unsupported outward span.

### Named terrain in a selected district

A [resolved feature](model.ts) can carry one sorted row-major mask. Dry [patch growth](features.ts) and [basin growth](terrain.ts) reserve only member cells. A boundary-to-boundary channel instead visits the mask with a real flow station. It is not cut off at the polygon edge. Individual role placements still intersect all of their own polygons and any named feature distances.

A hard crossing is a search over supported spans, not a pin or a synonym for connectivity. [Routing](roads.ts) proposes whole straight spans on the requested stream, constrained to the mask including both dry bearings. The [bank classifier](crossings.ts) removes **only that channel**, labels the two outer banks with a bounded flood, and rejects ambiguous banks and trapped pockets. An anonymous lake cannot turn a longitudinal walk on the same bank into a crossing. Paint, stock, contact footprints and the graph-wide pedestrian rise check remain in force. The independent reader starts from dry road ends, follows the actual contiguous wet deck and finds an ordered crossing witness. It cannot trust a solver-supplied bridge flag alone. The ordinary builder emits the physical deck and path.

**What if?** [Adversarial tests](../../../tests/integration/settlement/site-regions.test.ts) swap rivers, remove a support, crop the deck, inject invalid masks and exclude every valid approach. Positive checks include 64 independent channel seeds, exact replay, isolated stock and extension locks, and full commands with an unpinned population near a river, a finish exception, regional woodland and a nearby exploration entrance. Independent vertical probes into the near and far indexed meshes locate a solid deck 0.12 m above the named channel. Run `npx vitest run tests/integration/settlement/site-regions.test.ts`. This finite survey is a cell-centre contract for a pedestrian crossing, not road traffic, navigable clearance, a guaranteed link to every dwelling or a general multi-level overpass.

## Watershed provider

[Relief negotiation](relief.ts) separates the slope required of an **actual
access route** from the slopes of mountains around it. Historical releases
keep the original whole-basin bridge approach ceiling. In the separately
installed [habitat](../specialists/site/habitat.ts) release the signed
[terrain proposal](terrain.ts) reads the distance to accepted wet stations.
Unbound connected endpoints prefer a common landing datum. Painted levels,
observed heights and actual supports take priority, including when incompatible.
The ordinary solver still grades and verifies every selected road and bridge.

Only after a route succeeds, a forward and reverse Manhattan transform of
the cut and fill limits feathers its shoulders into unowned land. At most
two floating-point arrays of one entry per station are added. The shoulder's
0.87 m/m is a shaping preference, not an admissible walking grade. Competing
falloff cones can compromise only at unbound samples. Paint, water, occupied
aprons, roads and prior observations are never overwritten. The signed
[frontier](frontier.ts) prolongs the same field and the grade next to actual
road ports, retaining the original edge and first exterior station. A sampled
ridge cannot silently promote a dry endpoint to a new deck.

The opt-in [dry cliff profile](../builders/site/README.md#dry-cliff-runnels)
is carried by the same signed source. A surface reader may carve strictly
inside unwalkable dry facets; this never changes a grid station, approved
grade, road, water or shoulder support. An actual off-station query must
use the emitted surface, not interpolate an independent slope from the map.

[Mineral beds](../builders/site/README.md#measured-mineral-beds) optionally
use these complete dry facets for per-shell contact. The retained source
carries the burial fraction, never a camera offset or a new rock placement.

For the [regression matrix](../../../tests/integration/settlement/site-habitat.test.ts)
run `npm exec -- vitest run tests/integration/settlement/site-habitat.test.ts`.
The provisional High country request at seed 50103 (31 stations at 4 m,
32 m relief, one lake and stream, requesting underground exploration)
originally reached only 4.746 m because the maximum pedestrian approach
slope capped every free dry station. The new field reached 28.701 m with
the same water and public constraints. A local 840 × 470 Babylon inspection
of the restored near stream from both diagonals, above, and low over the
shore revealed distinct intervening ridges and a visible low camp. The
current water still follows a visibly quantised station channel and the
trees still read as coarse silhouettes. This is a separate provider check,
not a claim about legacy readers, navigation through unmarked cliffs, final
material quality or physical phone performance.

### Ordered headwaters (optional habitat 1.2)

`headwaterSitePack` is a distinct [installation](../specialists/site/habitat.ts).
Neither `basinSitePack` (1.0) nor `habitatSitePack` (1.1) changes. The flat
datum described above still applies to those older releases, impoundments,
explicit wet paint and transverse bridge seats. Install **one** surface version.

The [channel search](terrain.ts) uses uncut relief at the physical pitch,
with a soft meander whose deviation eases into each requested contact.
Dry masks, named footprint witnesses and measured connected crossings
remain hard. After actual route and stock acceptance, [flow](flow.ts)
finds the first control along each ordered four-connected reach. Isolated
wet samples are not streams. A foreign wet neighbour, a shortcut to a later
bend, a reservation, excluded land, painted level, road or lake stops the
free reach. A sufficiently long reach can carry a positive grade down to
datum, spending part of its head across a straight rock step. Dry neighbours
must stand above the stream; misreported water heights or drowned banks
fail independent readback. An observed survey is never regraded.

[Construction](../builders/site/terrain-surface.ts) interpolates wet hydraulic
head separately from dry relief. A turn retreats at its inner bank while
the opposite crest rounds off. The same bounded shear cuts the rock lip
and drops the water: its perimeter stays fixed. The indexed `cascade` surface
is visible to inspection, not a rigid floor. The [frontier](frontier.ts)
extends an inlet at the retained level, including after signed block eviction.
Packet validation checks indexed, unowned wet vertices at the actual port
elevation, not an assumed zero.

Run `npm exec -- vitest run tests/integration/settlement/site-flow.test.ts tests/integration/settlement/site-basin-edition.test.ts`.
These cover 144 free courses at five pitches, 24 bounded crossings, two
cold named streams under transposition, direct triangle and native queries,
forged grades and missing wet geometry. Separate historical receipts freeze
both complete detail schedules. Local near views of the High country request
from the sides, above and down at the lip showed a 10.9 m inlet and a
7.6 m drop; some straights and rock faces remain visibly faceted. This is
a static, constrained surface profile, not a discharge simulation, connected
tributary network or proof that every requested channel can support a fall.

### Bounded shoreline intersections (optional habitat 1.2.1)

Install `riparianSitePack` instead of `headwaterSitePack` for new surveys.
Both use the same grade, membership and route rules. A stress run against
1.2.0 found five exceptions in 72 unpinned surveys: a mathematically
legitimate crossing could leave a 14 µm edge and a projected wedge too
small for the mesh's area check. That original recipe remains identifiable;
it is not silently repaired during cold load. The newer clipping contract
moves a cut at most 1/512 of the **refined** edge. Wet and dry faces, and
the exposed section, share that intersection. An exact zero at a subdivision
knot has a deterministic dry tie. No safety threshold is relaxed and no
sliver is simply discarded. Signed blocks use the same contract.

The [historical checks](../../../tests/integration/settlement/site-basin-edition.test.ts)
hash the bytes of all 67 complete earlier retained meshes and 270 signed
blocks. The [new sweep](../../../tests/integration/settlement/site-wet-rim.test.ts)
includes all 72 requests and 24 held-out surveys. It independently sums
actual horizontal coverage, checks upward winding after Float32 transfer
and compares material and height along retained-to-signed cuts. Positive
rims exactly divisible by the block width need the last **straddling**
quad owner, not the first complete exterior block. This is sampled boundary
evidence, not a claim about all seeds or every point between probes.

### High-bank transitions (optional habitat 1.3)

Install `foothillSitePack` instead of `riparianSitePack` on a **new** survey to
shape free dry slopes around elevated inlets. The older profile protects
one ring of bank. At fine pitch that can leave a perched channel with an
unnatural vertical outside wall. The additional support comes from the
actual elevated stations, not another noise pass or a render-only skirt.
The envelope takes the strongest nearby bank, losing height quadratically
in square-root metres and squaring back to a compact shoulder. Two separable
line sweeps bound retained work and memory to the survey area. Signed land
uses the measured transverse section of each outward lane, even around a
corner. No water is added outside the channel.

Authored elevations, protected footprints, roads and bearings outrank this
uplift. It neither sets a global slope limit nor changes the stream grade;
steep drops can still occur at hard controls. The
[upland checks](../../../tests/integration/settlement/site-upland.test.ts)
compare against a direct all-pairs calculation and exercise protected
controls, real indexed near and far geometry, and native ground contact.
The existing wet-rim sweep also pins the pre-change 1.2.1 batch bytes.

Local four-view comparisons covered both detail levels at pitches 1.131 m
and 4.713 m on seed 3741354, retaining the same surveyed and signed
7.71 m reach. Two stations to the side, the former exposed wall now meets
the surrounding hillside. The compared signed neighbourhood kept 5,956
near and 4,916 far triangles. These are measurements on one request, not
universal budgets. Water and exposed rock can still look faceted up close.

### Freeboard around signed bends

The [retained river](flow.ts) protects the full first ring of dry stations.
On a signed continuation, checking just the current row missed a corner:
a bend in the preceding or following row can make the diagonal station wet.
A dry corner could then lie **below** the stream. Clipping still joined the
two meshes but left a flat shelf of dry faces exactly at the water level.

For new unreserved continuations, [`bendSitePack`](../specialists/site/habitat.ts)
1.16 applies the same freeboard in metres to that dry corner:
`min(relief, stage + min(0.07, 0.032 × pitch))` is a lower bound, never
a command to lower higher ground. The [ordered guide](frontier.ts) moves by
at most one station per row. Only a gap of two can hide a diagonal touch
outside the lateral collar, so at most two adjacent guide intervals are
needed per candidate outlet. This also works one station beyond the transverse
end of a survey. It does not read another page or build the intervening area.

The first two axial rows and the retained terrain stay unchanged. A signed
road outlet, frontage, street plan or secondary channel disqualifies the
field from this regrade. The change is in physical ground, including both
display tiers, not a skirt or a new water mask. It does not simulate fluid
flow, smooth every hillside or authorize crossing the channel.

![Indexed sections from two signed dry corners to the adjacent open water at both habitat versions](bend-sections.png)

These are CPU measurements of the [cold windows](../../../tests/integration/settlement/signed-bends.test.ts),
not Babylon screenshots. The horizontal axis is distance from the page seam
to its diagonal wet neighbour. The dashed profile shows the previous shelf.
The reported area covers all dry `bank` triangles whose three submitted
heights equal the water level, projected onto XZ over 25 pages per window.

### Freeboard beside a separate road

A survey can also have a dry outlet in an unrelated valley. The optional
[`screenedBankSitePack`](../specialists/site/habitat.ts) 1.17 checks each
elevated mouth once against every such road before allowing the [same
diagonal correction](frontier.ts). The decision does not depend on camera
distance, current residency, or which bank was generated first.

Each outlet describes a half-infinite interval along its outward axis and
a finite interval across it (station ± maximum swing, including elbows).
Expand the stream by one station for the dry ring. Round the road out to
whole signed page boundaries, then include the builder's two-station read
halo. The intervals must be strictly separate on at least one world axis.
For parallel outlets on the same face, the proposed bank must also fit the
road's grade ceiling even at the closest possible approach.

Touching envelopes or an excessive rise leave that mouth on the previous
profile. A frontage request, district, side-street plan or tributary still
disqualifies the entire survey. Nothing here admits a crossing, moves a
road or changes the retained terrain. Version 1.16 still uses its stricter
whole-survey rule. See the [mixed checks](../../../tests/integration/settlement/river-escrow.test.ts).

### Following local saddles outside the survey

[Habitat 1.19](../specialists/site/habitat.ts) is an optional reader/writer
pair, **not a Standard change**. A non-flat survey with `rivers: 1` needs no
named course or painted channel. The original hydrograph still issues both
mouths, elevations and signed swing envelopes. Only free river-only outlets
with an entire dry ring to spare can [steer laterally](valley.ts). Dimension
checks apply to every outlet before any one bends differently. A road,
frontage, crossing, occupied district or tributary keeps the old course for
the whole survey, as do touching bands or a lost corner margin.

Guides lie at outward depths `2 + 6k`. Keep the first three unchanged, so
the first eight rows and their read halo retain the old channel and bank.
For each later guide score at most five transverse stations on the uncut
terrain, before river lowering: height plus a tenth of the lateral distance
in metres from the old guide. Interpolate between successive winners and
keep the elbow when the rounded station changes. A four-station swing
between guides cannot skip a row or leave only diagonal contact. This is
**horizontal** terrain preference, not a drainage solver: the entire exterior
still has its measured outlet elevation. There is no new grade, receiving
basin, channel width, bridge or downstream ownership.

The sampler keeps six tagged slots per outlet, not every visited address.
An 8×8 page and its two-station halo can touch at most five guide indices
per relevant outlet, including the previous elbow and diagonal dry bank.
A cold miss costs at most 25 natural samples per such outlet regardless
of distance. The [packet reader](../builders/site/tributary-support.ts)
checks both owned sides of expected exterior wet links against uploaded
indices, including incident faces on the high page edge. On a page
intersecting a guide band this costs at most one extra 9×9 host read;
wholly separate dry pages need no second pass. A missing triangle between
otherwise correct wet stations is not a verified reach. See
[the cold, reversed-window checks](../../../tests/integration/settlement/valley.test.ts).

## Distinct pedestrian crossings on a shared river

A [resolved survey](model.ts) may supply 1–16 additional `crossings`, each
`{id, river, allowedCells}`. A connect link's `via` names the required crossing.
A crossing consumes no hydrology slot: its `river` must identify one existing
named course. Its unique local ID cannot alias a terrain feature. The optional
feature-level `crossing: true` keeps the historical shared deck named after the
river, and absence of the new list preserves the previous recipe bytes. The
[optional World contract](../specialists/site/README.md#distinct-bridges-on-one-river)
accepts named polygon references, never these projected masks from a Director.
The default stock deployment and GUI have not acquired this extra vocabulary.

[Regions](reaches.ts) may overlap. [Terrain](terrain.ts) samples guidance for
the one course; [transport search](roads.ts) tries transverse spans, reserves
**all** stations from dry bearing through wet deck to dry bearing for each name,
and releases them on backtrack. An existing painted road can satisfy a span
but does not make it reusable by another name. Several trips over that same
name share its bearings. Parity and dry approach components are evaluated per
physical river; a different bridge on the river cannot get the traveller to
the correct approach. Road search, placement and alternative channels share
one work limit. Failure to find a layout is not proof of impossibility.

Only in this opt-in mode, the plan records the two canonical dry endpoints of
each demand in course order, historical name first then lexical ID. The
[independent reader](crossings.ts) remeasures straight runs, membership, both
banks, disjointness and each entrance pair. Retained surveys lock previous
choices. This is a cell contract, not an assertion that arbitrary meshes support
a vehicle: [physical controls](../../../tests/integration/settlement/site-reaches.test.ts)
separately follow actual collision and optical surfaces from four building aprons.

When several hints address **one river**, [channel guidance](channel-guides.ts)
intersects admissible _water components_, not polygon masks. For example, two
narrow bridge windows may be separated by many stations while a broad through-zone
covers both their channel and unreachable water behind a dry bank. A bounded flood
fill over hard dry paint and previously routed rivers filters out the disconnected
choices. The seeded trial still selects the actual course. Contact with one legal
component does not establish a non-repeating route or a supported crossing.
Historical single-guide rivers keep their original sampling and work charges.

### Live signed-plan decisions

An ordinary signed district attempt adds one `site.signed-plan` event to its
existing `site.worker` span when that span is sampled. The result names the
actual terminal planning class, not a World commit. Nonzero counts distinguish
missing dry frontage or road graph, trial-local parcel fit, incomplete or
declined native stock proof, fixed storeys, a fitting storey alternative, route
alternatives, and specific work or page limits. A count is what was observed
in that attempt, not a claim that every possible route or design failed. This
is especially useful when a worker exhausts its remaining search after one or
more distinct rejected offers.

These diagnostics share the dispatch trace and disappear with it. The worker
does not put the counters in the plan, transport reply, receipt or history,
and the cold receiver does not need the trace to reopen a World. The
[combined signed-world tests](../../../tests/integration/player/p20-district-floor-retry.test.ts)
check a closed road, an actual over-wide native shell, and a legal same-lot
substitution without changing the old accepted archive.

### Native bearing for an interior service

A separately versioned service contact can declare `bearing: "native-floor/v1"`
inside its `interior` policy. An independent supporting asset must emit the
actual named upward rectangular face, with native solid contact, in its exact
local frame at both reference detail levels. The reader checks the same owned
face and common geometry; visible opacity is not permission to support a
dependent. A clear structural deck can bear, and an identically shaped
non-solid deck cannot. If the native contact stream is unavailable the trial is
unresolved rather than a proved fit.

Unplaced trials may measure a maximum connected envelope, but that envelope
does not grant a connected entrance. Before binding a dependent, native
bearing and scoped sockets are checked with the emitter's actual proved
frontage. The connected stock and door envelope still has its own independent
verification. A detached room cannot grant a floor it emits only after
connection, even when a street and its district are already present elsewhere
in the World. The [combined Worker test](../../../tests/integration/player/p20-delivery-bearing.test.ts)
exercises both sides and cold replay from matching manifest pins.

For a fresh survey, the search can classify one fixed supplier tuple before
trying interior positions if _every_ permissible front is known closed. It
uses either the exact pin or a small, fully scanned propagated centre domain,
including its hard footprint and centre masks. Hard no-pavement marks rule
out a station; when no other road producer is possible, only positive paint
can supply an unpaved front. One candidate station that might carry a dry road,
or an incomplete scan, leaves ordinary placement open. An occupied survey
does not use this shortcut. Work is charged once to the shared allowance,
including both native LOD reads. Missing membership stays unresolved; explicit
negative physical evidence rejects only the fixed supplier. A positive floor
read still goes through independent World and cold verification.

The [mixed street and interior regression](../../../tests/integration/settlement/site-native-support.test.ts)
uses the same closed request to compare 12,110 local provider geometry calls
before the bounded-domain proof with two calls after it. Those are counts
for one fixture, not browser or overall generation timings. An independent
supplier can still use the same unpinned region, and a variant with a
reachable painted boundary retains its prior placement and full verification.

An incompatible tuple can return to ordinary provider selection without writing
any owner, service relation or terrain. Cold readback reconstructs the same
physical proof from its own installed readers; an unchanged checkpoint digest
does not imply unchanged contact. Existing editions without this admission
policy keep their original rules. The [worker regression](../../../tests/integration/settlement/site-native-support.test.ts)
demonstrates the rule across independently supplied room and storage stock.

For a fresh frozen request, [candidate verification](verify.ts) can reuse
the [last successful local floor reading](interiors.ts) while its exact provider
tuple and complete connected/detached phase remain unchanged. The reading is
in the owner's construction frame; it does not decide where an object is
placed or whether it fits. Every proposal still rechecks the transformed
occupancy, route and assessment inputs. A different phase needs a new native
read. Missing or negative evidence is not stored, and a canceled lookup
cannot return a cached result. The Worker freezes its own decoded planning
input; a mutable or oversized input keeps the uncached path. The independently
verified candidate, F11, and the cold reader do not borrow this attempt's memo.

The [connected street and interior regression](../../../tests/integration/settlement/site-native-support.test.ts)
keeps the accepted and exact-pinned checkpoint bytes and the refused World's
facts unchanged. Near/far native floor calls fall from 22 to 10 in each
accepted control, and from 15,256 to 14 at the bounded refusal. Downstream
positional checks still evaluate 10, 10 and 7,622 candidates respectively.
These are counts of local native bearing calls for those exact fixture inputs,
not timings or estimates of total generation speed.

## Scoped socket floors

A host may pin a local floor resolver and a typed operation
`(host, dependent, text) → boolean`. An interior service must then opt into
both `socket/v1` and `native-floor/v1`. The [original role projection](../specialists/site/socket-source.ts)
cross-checks the hard service edge and the exact socket on cold readback.
Only the bounded local key crosses the command boundary; the client cannot
supply support rectangles, body heights or executable lookup logic.
Old unscoped recipes keep their centred support contract.

[Local contact proof](socket-floor.ts) batches requests per owner and
charges active probes against the existing search budget. In both
detail tiers, two aligned triangular faces of the named physical, opaque
deck must cover the reserve. The named transom must match the same cell
edge and entry clearance. A 30 μm tolerance covers local Float32 storage,
not deliberate movement. Other contributors obstruct the clear lane or
become conservative placement obstacles. Compare transformed body
extents in three dimensions before accepting stacked objects at the same
horizontal position. The [private cell example](../../buildings/README.md#furnishing-a-private-cell)
uses 300 mm wall setbacks and a 1.36 m through aisle. This mechanism does
not prove arbitrary sloped floors, irregular polygons or multiple hosts.

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Surveyed site · Wayside well**

![Surveyed site, Wayside well, rendered in the asset inspector](../previews/hd/site-surface.jpg)
