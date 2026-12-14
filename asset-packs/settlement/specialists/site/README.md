# Goal-driven site composition

[World host](../../../../apps/world-host/README.md) · [Physical survey](../../site/README.md) · [Player](../../../../apps/client/player/site-editor/README.md) · [Stage 1](../../../../docs/STAGE_1_WORLD_GENERATOR_PLAN.md)

## Optional fresh spring

[Tributary installation](tributary.ts) is a host-issued physical limit
for one named river. Install beside the exact regional and foothill
providers in each independent reader. Its [signed projection](../../site/regions/README.md#optional-finite-confluence-on-signed-land)
does not change historical water surfaces, permit existing-site changes
or enable a player default.

## Entry and authority

The [input adapter](catalog.ts) turns a typed sketch into an ordinary World.Generate command. Every entry path uses the public gateway. The host installs one digest-checked catalog and pins the settlement pack's [stock, role interfaces and constructive rules](../../semantics/site-stock.ts). The catalog client cannot grant itself a larger frame, change the writer, specify a module or supply solver code. The [translation review](../../../../apps/world-host/director-translation/README.md) can propose additions before admission. Text review requires a configured provider.

Use `siteDraft(head, sketch)` for a fresh root and pass canonical wire data to the [coordinator](generation.ts). The root owns a square volume in the site ground frame, starting at XZ zero, with a vertical envelope of −64 to 256 metres. The composer requests a surface by default. A request can also declare an explicit Surface role. An initial batch publishes the terrain and up to 80 stock roles including inferred dependencies. Later commands can introduce fresh stock, bind existing owners by type or exact World ID, or share a compatible service. Each attempt reads one immutable World revision. The writer grants only that assignment's fresh providers, durable edges and bindings. A failed placement leaves the prior domain history intact.

The worker and in-process fallback use one [coupled operation](operation.ts). The [placement search](../../site/solve.ts) offers an independently checked local candidate to the installed signed-land operation, including a required tributary without frontage paint. A geometric rejection or exhausted regional sample reopens local orientation, footprint or terrain alternatives with the same scope and grants. If the [local road prerequisite](../../site/roads.ts) proves that no permitted rim can feed a required district, the original refusal ends the attempt. A hard edge exclusion or the absence of any eligible road producer is not budget exhaustion. An open edge is not evidence of a viable feeder; grade and geometry still go through the normal search. The local probe budget is cumulative and at most four dependent checks run per placement attempt. Each check also has its existing bounded street, parcel and extension work. The reported work combines the local probes and the accepted extension's measured work. Rejected extension calls consume the invocation allowance. Authority or dependent-budget failure ends the attempt. Both operations run inside one job, and the writer independently verifies the full candidate.

[Parity tests](../../../../tests/integration/assets/site-operation.test.ts) preserve first-witness outputs and their work charges. [Signed frontage tests](../../../../tests/integration/settlement/site-connector-world.test.ts) reopen a locally valid first geometry, reject a protected rim and cold-recover the eventual signed districts. The same region recipe and digest apply to saved worlds. Their reader verifies the stored geometry without searching for other placements.

[Compound Standard neighborhoods](../../../../tests/integration/settlement/site-compound-districts.test.ts) request two outside bands, unpinned freight and transit, and a scoped river crossing. Each inferred approach is searched against the installed purposes' footprints rather than trying all variants of the last band first. A bounded advisory can promote a mouth whose lane leaves enough distinct foundation pages. It cannot authorize a plot or prune a shape hypothesis: actual terrain, occupancy, stock and contacts still go through the independent readers. An exact contradictory continuation envelope can be ruled out before evaluating a full layout. The existing eight-layout and cumulative approach work limits still apply; a refusal is not proof of general infeasibility. This test does not establish vehicle movement or city-scale interchanges.

[A partially supplied district](../../../../tests/integration/settlement/site-feeder-capacity.test.ts) counts the distinct foundation pages the original street can possibly support. This is an optimistic upper bound for one proposed field: overlap, a bad stock envelope or missing support can still reduce it. If the upper bound falls below the required minimum, search may propose an additional dry mouth even when the district already contains a street. The full assignment and all retained port characteristics must still be proven; the allowance and one-owner-per-streaming-page constraint have not changed.

## Internal component connections

A provider can require a hard `(entity, graph) → boolean` operation on one fresh named owner. The [projection](topology.ts) matches the registered operation and catalog signature, checks a small, canonical [graph](../../site/topology.ts) and carries the exact shape through selection. This is not a street network, a population template, a list of extra entities or permission to alter a saved site. [Cold source verification](typed-source.ts) rejoins the operation, shape and explicit floor demand against the original command, independently of the proposed stock row. The provider proves its own geometry; for example, see the [Levels reader](../../../levels/site/survey-network.ts).

An installed recipe with a graph operation may supply a local `graphIssue` check for the [structured editor](../../../../apps/world-host/request-editor/README.md). Like the build and verification functions, this advisory code is not part of the data descriptor. Multiple eligible suppliers must all decline before the editor reports a structural refusal. Advice cannot replace the authenticated projection, receiver or measured readback.

An optional second hard `(entity, graph) → boolean` operation can select
a nonempty set of the first graph's links. The [same projection](topology.ts)
rejoins by owner, directedness, edge ID and both endpoints, in either order.
Isolated nodes, extra links and a second incompatible selection are not
evidence. A [single registered recipe](../../site/topology.ts) must cover both
operations and all count limits. Source replay repeats the join before
accepting a delivered plan.

## Sparse pedestrian networks

The [walknet capability](walk-network.ts) turns a connected-component requirement over
populations and named roles into a forest of ordinary `site:network` route obligations.
The count solver chooses the members first. Each participating group needs a connected set
of routes to its representative, and the representatives need a shared network. The forest
contains at most one fewer required pair than participating owners, not every possible pair.
The ordinary geometry search still picks paths and can reuse roads and crossings. A route
obligation is not an instruction to build a separate pavement segment or to prefer a
Euclidean straight line.

The [exact genesis reader](typed-source.ts) re-grounds the same forest from the source
command and recorded counts, checks the full ordinary connection set, then relies on the
independent surface verifier to measure the roads and bridges. The older operators and
catalogs are unchanged. Existing sites, rule-derived network declarations, lane-level
turns, and grade-separated interchanges are outside this capability. Read the
[Composer instructions](../../../../apps/client/player/site-editor/README.md#connected-districts)
and [integration tests](../../../../tests/integration/player/walk-network.test.ts).

## Extending an occupied survey

The [identity projection](additions.ts) offers scoped live owners and fresh identities to the same typed role enumerator. A new role can reuse a previous command's local name and still acquire a fresh durable identity. Hard existing-only pins bind their original owners. Sharing is represented by several directed edges to one physical provider. The complete graph is checked against port and stock capacity. Cells occupied by other assets or planar reservations block a new footprint. Missing foreign geometry, a changed landscape, or a moved existing body cannot certify a placement.

The [historical reader](history.ts) starts at the actual surface owner's genesis batch and reconstructs each accepted addition. Foreign work can precede that root. The [foundation tests](../../../../tests/integration/settlement/site-foundation.test.ts) distinguish boundary contact from a one-centimetre incursion anywhere under the new mesh. A previously established or destroyed surface can never be taken for vacant space. The first new asset in an addition carries the joined survey witness, local-to-durable bindings and the observed blocked cells. Recovered receipts and event batches are compared to the regenerated bindings, poses, witnesses and directed edges. The original terrain and previously bound bodies keep their recipes. A read-only reuse can produce a World receipt without a domain event. An edge between two existing owners commits only a `Relation.Add` event. Cold recovery reads its endpoints and verifies measured reach, the selected port and cumulative capacity without reconstructing either body. The installed registry and player grant the writer permission to append a [constraint witness](../../../../packages/world/state/README.md) to the existing surface when an activity, population, type ceiling or unsatisfied route needs durable evidence without a new body. Standalone hosts opt in through `recordConstraints`. A worker and the director cannot issue the grant. Cold recovery regenerates the canonical appendix, checks its aliases and requires all earlier restrictions and uses to survive. The [retained obligations tests](../../../../tests/integration/settlement/retained-obligations.test.ts) exercise this difference with the same existing owners before and after a ceiling. The occupied survey retains its roads. A connection involving fresh stock can extend the network under the [physical retention rules](../../site/README.md). The host checks the observed plan before issuing a receipt for a satisfied measurement or an existing walkable route. This storage format covers a maximum of 100 retained domain revisions and 100 in-frame asset/reservation entries. The [multi-command regression](../../../../tests/integration/settlement/site-additions.test.ts) checks separate seeds, aliases, retained object signatures, atomic publication, changed worker poses and cold redelivery.

## Independent stock installations

[installSiteProviders](installation.ts) accepts separately delivered types, providers, design pins, physical descriptors and director-facing vocabulary. Each linked constructor supplies a stable edition and a verifier for its local, attributed triangles. The catalog lock covers the original settlement edition, every extension's manifest and its physical declarations. Pass the resulting installation to `siteGeneration` and `restoreSite`, and its stock registry to the geometric worker or `buildSiteGeometry`. Independent providers can realize the same output. A refused readback leaves other eligible providers in the bounded search. An explicit design pin restricts that search. The [weather-instrument fixture](../../../../tests/integration/assets/site-stock-kit.test.ts) supplies illumination to an independently requested trade use across three seeds, including cold recovery and face ownership. A changed verifier needs its own implementation edition.

### Shared fitted-room service

The [opt-in workroom edition](../../../../apps/client/composition/site/workroom.edition.ts)
links the existing fitted Building and modular Levels stock. A Director
can request an abstract `workable:Interior` and
`workable:use.work(ref("room"))` in one ordinary World.Generate. The trusted
host selects the exact shipped workroom lock; the same lock resolves through
the lazy packet and cold reader. Adding the vocabulary alone does not
authorize either original family or change Standard, the default catalogue
or the Player menu.

The [neutral type and Rule SDK program](workroom.ts) use ordinary Site
semantics. An owner can opt in with an explicit type declaration at its own
version and with the precise dependency pin. The
[Buildings](../../../buildings/workroom-fit-out.ts) and
[Levels](../../../levels/site/workroom-stock.ts) declarations enroll only
their already furnished-capable families and keep their own physical
work-surface contact. The existing native provider IDs, recipe rows and
floor preparation stay unchanged. The new type metadata has new exact
pack and catalogue digests. The policy derives a working surface and
activates its seated prerequisite without choosing a particular supplier.

The [ordinary World regression](../../../../tests/integration/generation/site-cross-family-workroom.test.ts)
admits a native Levels Gallery in a compact parcel and a fitted OpenHouse
when Levels is excluded. Both actual furnishings bear on the same verified
floor in near and far streams. At the same accepted inputs the old native
stock emits the same geometry bytes. A hard outside-only or oversized
family, or exclusion of all eligible families, refuses before a provider
trial. Cold restore rejects removing an authored exclusion even if the
unchanged physical plan still fits. The
[historical controls](../../../../tests/integration/generation/site-workroom-previous.test.ts)
keep both earlier provider archives and the Standard lock exact.

The local relation does not transfer a floor to a separate World
recipient. That next seam needs an exact source owner/recipe pin, scoped
support and clearance evidence in a common pose, and a joint mutation
grant bound to the same history revision. Neither a compatible type nor
a floor-shaped collider can authorize another writer.

### Observing one retained native floor

The [explicit read API](history.ts) now lets an installed host ask for a
[`SiteFloorDemand`](floor-support.ts) at a known retained service. The
source is the live owner of the same verified direct dependency, not the
dependent, a nearby body, or a surface name found on a different provider.
After normal cold verifies the original World, it rebuilds only that owner's
actual delivered branch in both tiers. An optimistic frontage snapshot can
have different geometry; no detached owner borrows that snapshot. The native
slot must cover the entire owned subrectangle on one upward, physical plate
per tier at the same metric height, not just match the part name or extents.
Reuse the ordinary constructor limits; the reader retains two rectangles,
no mesh buffers or camera-relative coordinates. Missing solid evidence in
either tier returns `IncompleteContext`. Known wrong owner, slot, geometry
or horizontal bounds are an exact refusal.

The [paired integration](../../../../tests/integration/generation/site-placed-floor-read.test.ts)
admits a Levels Gallery and fitted OpenHouse with different
positions and native constructions in their surveys, then delivers the shared SDK dependency to an
independent joinery operation. The recipient uses the actual 90 mm or 45 mm
floor and scoped width to prepare a real body with four verified foot contacts.
A deliberately incomplete far stream still passes historical optimistic source
verification but cannot issue this portable read. Cold requires a new lease
and preserves the prepared dependency fingerprint; writer retirement,
swapped source information and an unregistered recipient refuse. This proves
preparation and contact, not surrounding occupancy, a second recipient's
furnishing grant, arbitrary sockets, changed supported geometry, or a
publication crossing between the separate World hosts. No default or
previous archive changes.

The [fresh publication check](../../../../packages/generation/spatial/placed-floor-support.ts)
can consume that lease for an already separately permitted Asset SDK role
in the normal F11 transaction. The [integration](../../../../tests/integration/generation/site-placed-floor-read.test.ts)
uses one explicit host grant in an isolated composition, proves the new
native foot contacts, and recovers the physical dependency from the same
old floor without reconstructing the receiver's placement. A 190 mm shifted
body, a donor edge and a writer retired during the build produce no batch.

This is not authorization to make an SDK-only offer a Site row. In the
ordinary append-capable edition, a native Bookcase can bind to a retained
room and reopen its exact `site:servedBy` after save. The Gateway admits
the same request with an independent SDK Chair type, but Site returns
`Unsupported` even with the physical prerequisite available. The typed
birth core is narrower still: later ordinary appends bind existing owners
only. A general joined deployment would need one exact coordinator grant
containing the source owner and this recipe/pose/frame/slot, the explicit
receiver role/type/provider/pin and supported subvolume, plus the relevant
joint occupancy and relationship permissions. Persist and replay the
original admitted source and receipt hash against the authoritative before
view; do not reconstruct intent from a recipe salt or ignore an outgoing
`site:servedBy` edge on cold Site recovery. No such merged authoring or
cold relationship format is installed by this read check.

Ordinary Site restore can now consume the
[shared authenticated historical read](../../../../packages/world/history/README.md)
without receiving a journal writer. The [cold native dependency test](../../../../tests/integration/generation/site-placed-floor-read.test.ts)
reopens the donor before the recipient birth and sees only its original edges;
the full cold view still verifies the later native relationship. A joined SDK
relationship must supply its own positive proof against that captured prefix
and account for every edge in the full view. No live floor lease is minted
from this read-only archive facade.

The optional [measured clearance](floor-clearance.ts) reader tests up to four
floor-relative body or standing/through-aisle prisms inside that exact support
scope. It proves the solid plate and reinspects the delivered near and far
geometry in the same survey coordinates, including terrain and every old
occupant in the complete native frame. Peeking at the aisle centre or trusting
a stock envelope misses a real chair leg or a wide face arriving from outside.
An intersecting attributed contact or optical face is a refusal with that
exact owner; missing slot/foreign occupancy and unproved containment are unknown.
A changed revision, catalog, timeline or writer epoch retires an in-flight read.
Separate the reserved body prism from a use aisle when both matter. A one-micron
vertical tolerance excludes the already proved support top. There is no search
for a door route, proof of arbitrary analytic solids, live/continued World
mutation, or new catalog authority. Old native recipes and receiver grants are
unchanged. The prism observation shares one bounded 240,000-unit face/incidence
account across both tiers and all volumes of the same read. The [ordinary
workroom regressions](../../../../tests/integration/generation/site-placed-floor-read.test.ts)
check real east/west producers, a 0.78 m aisle versus a blocked 1.40 m aisle,
and exact historical restoration before an independently placed body.

The live `restoreSiteFloorUse` adapter can turn that measured read into a
[reusable scoped SDK lease](../../../../packages/generation/spatial/README.md).
It verifies exactly one recipient body envelope and one to three separate
keep-clear prisms inside the existing verified floor. A separate provider
preparation may reuse the lease with a different job token, not a different
owner, supplier, native floor or view. The closed body and aisle volumes
must stay separate; the F11 verifier checks actual posed bounds and contacts
rather than trusting the provider's width setting. The original admitted
donor binding is required, so event-only imports and the read-only
historical facade cannot mint it. No new relationship or current catalog
is authorized.

[Orientation](orientation.ts) is a separately pinned contract for individual Site poses. For example, `orientation:facing(inn, "north")` or `facing: "north"` on an object in the Composer’s Site sketch fixes the asset-local +Z front to survey −Z. East is +X, south +Z and west −X. The centre, use and route are independent ordinary predicates; when a `site:connect` is also specified, the planner must find a real approach on that side. Omission leaves orientation free. Unavailable editions do not acquire the predicate; contradictory directions and incompatible space or access are not relaxed. An existing owner can satisfy a new facing requirement only by its retained pose. This is for local Site roles, not aggregate signed frontage groups or arbitrary yaw.

## Exact constructive relation source

An explicit host can install the [relational source edition](relational-source-edition.ts)
for a genesis request with trusted constructive rules triggered by directed services.
A relation trigger is the matched **call**, not a role named by that call's ID.
Its owner and member come from the original hard operands, including a service
inferred by an earlier rule. An independent policy may refine the selected
supplier and its geometry without adding a case to the coordinator.

Only the winning [ordinary agenda](../../../../packages/solver/rules/constructive-alternatives.ts)
can contribute a bounded slot choice. The recipe retains the authenticated original
IR and each consumed slot key, radix and digit, never the worker's own proof or a
complete expanded graph. Before publishing or restoring, the
[Site reader](typed-source.ts) independently derives that **one** branch and checks
the exact owner roster, provider offers, pins, style, relationships and role
decisions. Physical verification and normal World atomic publication still apply.
An omitted choice, changed parent or domain, extra digit, or a different
valid alternative does not certify the recorded World.

The [integration regression](../../../../tests/integration/generation/site-relational-treatment.test.ts)
rejects a real Furniture storage offer, applies the transitive constraint to
an Indoor Props alternative within reach and checks the actual native finish
at both LODs. It also preserves the previous exact archive and confirms
that a contradictory director finish publishes no events.

This is an opt-in genesis reader; no default catalog has changed. The
original 1.0 edition admits only unrewritten inputs. Use
`countedRelationalSourceSitePack` **instead** for direct `site:count` and
`site:include`. The recorded cardinality narrows the replay to one inventory:
[the same population compiler](populations.ts) must independently recover the
original bounds, named members and every generated instance ID before the
selected branch is re-grounded. A physically valid body roster does not
authorize moving a member into another group or widening its original count.

The 32 world-trial ceiling stays in force. Live inventory/agenda expansion,
exact count replay and the chosen branch all share the original logical work
account. Density, coverage, network or journey rewrites, amendments and the
separate constructive/paired measurement profile do not share this carrier.

### Co-deployment boundary

The [current Standard installation regression](../../../../tests/integration/generation/site-relational-deployment.test.ts)
loads the same compiled manifests as the ordinary writer. Its 32 extension and
program slots (excluding the Site core) are all occupied by stock declarations.
Adding either relational-source edition would be link 33, even before adding an
independent policy. The installer reports the requested total and separate stock
and program counts. It does not drop a provider, open another writer or touch a
World. Standard has native geometry and contact verifiers, but does not install
the separately registered typed length or paired-measurement predicates.

A co-deployment needs a deliberately pinned successor of the existing execution
contract, not an extra default package or a switch supplied by the command.
Prepare the source proof inside that reviewed edition (no extra proof namespace),
preserve the exact current provider links and every released lock as readers, and
validate any new program intake against the unchanged limit. The
[occupied appendix](history.ts) must also survive: a successful Standard command
can add a use and directed service on the original owners without replacing
their poses or recipes. Both current relational editions are genesis-only.
Measured-pair or installed measurement-rule effects still need a common exact
branch proof before they can be combined with recorded selections. Neither a
current archive nor a valid existing geometry supplies that permission.

See the [pinned source-routing design](CORE_SOURCE_CONTRACT.md) for the exact
birth/append split and the prerequisites for a successor without a new slot.

## Live regional fields

An independent installation may include the [strata supplier](strata.ts). The ordinary and measured-walk player catalogs do not enable it. Use the same explicit `installSiteProviders([strataSitePack])` grant for genesis, the coordinator, the worker and replay. A namesake package cannot supply the projection.

`sketch.zoneFields: [{ zone: "orchard", layer: "forest", value: 0.46 }]` binds the public hard operation `strata:field(shape("zone.orchard"), "forest", 0.46)`. This is a default on covered cell centres, **not** a claim that every sampled tree mesh will have the same form. Use 0–1 for forest, rock and normalized height, and exact zero or one for road, water, clear or exclusion. Only the strict sampled subsets declaring the same channel override an outer scope. See [specificity, ties and bounds](../../site/README.md#sampled-regional-fields).

The [field projection](zone-paint.ts) first applies direct marks, including coarse cell-constant fields. It next supplies inherited requirements and only then checks hard paths. A required course cannot silently bypass road exclusion. No partial result is applied. The worker receives ordinary samples; the initial surface alone retains the bounded typed ticket. Both admission and recovery independently reconstruct the whole sample set from authenticated geometry. Dropping a requirement still fails if the scene remains physically valid and its recipe digest has been refreshed. This edition is genesis-only; dynamic rule-derived paint and subsequent amendments are unsupported.

Run `npm exec vitest run tests/integration/settlement/site-strata.test.ts` for [actual generation and replay](../../../../tests/integration/settlement/site-strata.test.ts). The solver finds an unpinned light within a moving clearing and the same issued point remains fixed. No named premise, provider or completed map is embedded in the projection.

## Linked workrooms

A trusted host can add a [workroom policy](venue.ts) without enabling it in the player or changing any existing catalog. Link the pack before opening a World:

```ts
const kit = await installSiteProviders([venueSitePack]);
const host = await installedWorldGeneration({}, [siteLayoutCapability(kit)]);
```

Use `kit.metadata.lock` for genesis. The [recipient](recipient.ts) grants the same checked continuation path as other installed site links. A director cannot import a provider or rebind an existing root to a new edition. Recover with `restoreSite(journal, undefined, kit)` and pass `kit.stock` to the constructor. An exact reader without that kit refuses the lock.

Request a shelter served by a work surface, then connect the shelter to an existing owner in **the same command**. The directed service fits the work supplier and its resting dependency on a common measured floor. The solver reserves 2.2 m of headroom, a 1.1 m longitudinal aisle and a 0.23 m rim margin. A label alone cannot supply those measurements. The route and the service jointly qualify a [paved entrance](../../builders/site/shell.ts) on a compatible shell. Adjacent pavement, a painted overlay, or an unconnected work use cannot retrofit an existing body. A rejected fit leaves the prior road, bodies and revision intact.

For **new Worlds only**, choose `packedVenueSitePack` **instead** of `venueSitePack` to request distinct occupied floor cells. Version 1.1 is a separate, explicitly linked installation. Neither the stock player nor the previous 1.0 reader changes. The same host accepts `installSiteProviders([packedVenueSitePack])` or a composition with a terrain provider. No crossing or course pack is required. The [packed workroom tests](../../../../tests/integration/settlement/site-packed-venue.test.ts) use both installations.

The surface retains the [typed genesis ticket](typed-source.ts), subject to the existing 64 KiB normalized limit. Admission and recovery [recompute the population](reach-source.ts) from the original count, density, coverage bounds, membership and parcel shapes, then verify the actual [projected cells](../../site/interiors.ts). A wider bound in an otherwise usable re-digested recipe is not permission from that ticket. There is no typed cumulative appendix for this edition. Later amendments and masks derived from dynamic rules are unsupported; use 1.0 for the older nominal accounting and continuation path.

For a worker-backed recipient, pass an existing `SiteOperation` as the second argument to `siteLayoutCapability`. The host selects the operation, not the sketch. A submitted pose is still a proposal. The [manual field test](../../../../tests/integration/player/venue-fields.test.ts) edits a hard service on top of a polygon and a route, changes the painted field, then re-admits the merged form. It exercises the real compute packet and transferred buffers with local worker scheduling. An independently linked reader reopens the journal on a new timeline, rebuilds both levels of detail and walks the near representation. A malformed bay, a lowered occupant and a hard road cut are distinct failure cases.

The [extension and replay tests](../../../../tests/integration/settlement/site-venue.test.ts) compare the retained paving and both geometry levels, and traverse a cold expansion with [one native capsule](../../../../tests/integration/settlement/venue-route.ts). This is bounded site stock in one survey frame. It does not import another World, expose a player preset, or certify every possible floor or route as walkable.

## Requirements and evidence

- A hard `site:provide.work()` requests the use without prescribing an asset. The existing [goal planner](../../../../packages/generation/planning/goals.ts) can introduce the missing role, a rest point and its directed service obligation. An explicitly supplied compatible service can cover multiple slots. A service edge also constrains centre distance to at most five grid steps. This establishes proximity. Use a route for pedestrian connectivity. A seated work interface additionally requires [paired use ports](../../site/contact.ts). These align the physical surfaces, keep a pinned centre fixed and check final distances after subcell offsets. Conflicting fixed positions or a second simultaneous user of a single port cannot pass on proximity alone.
- In [projection](planning.ts), idealized roles receive all concrete subtypes available in this installation. Hard floor counts and footprint limits remove unsuitable offers. Lower stock costs affect only trial order. A bounded [provider product](../../../../packages/solver/solving/provider-alternatives.ts) varies the alternatives jointly. The scope of a local rule is the complete positive service graph of each candidate. The [local rule projector](local-rules.ts) evaluates a directed `site:servedBy` guard against that exact branch. Reversing its endpoints can make the guard false. A physical distance guard still requires observations unavailable before placement. Derived finishes, storeys, footprints, points and spatial relationships re-enter the same intersection. A local effect can also repeat the service interface guaranteed by its typed member match. An activation requiring additional roles needs constructive planning. Unknown guards, recursive edge effects, unsupported overrides or partial commitments explicitly fail.
- The [survey](survey.ts) keeps the difference between an absent cell and a hard zero. Pins are horizontal cell centres in metres. Volume bounds contain the full footprint. Polygons select occupied cell centres by even-odd parity including boundary centres. Aligned coarse fields constrain every covered fine cell. Centreline paths use cardinal traversal with a deterministic corner tie. An undirected network maps role IDs to required pedestrian connections. The connect operand is the connection flag 1. Near and apart use Manhattan distance, north and west use directed displacements.
- The client [compute pool](../../../../apps/client/compute/site/README.md) solves the bounded subproblem. A second [checker](../../site/verify.ts) reconstructs coverage, grades, bearings, service separations, route components, supports, oriented occupancy and exact finishes from the proposed construction. Worker output never supplies batch authority. Up to 32 joint trials share a delivery budget, even if the writer is stale.
- The writer binds each physical owner to an immutable recipe with a pose and content digest. The surface carries the checked shared survey and layout. The post-state must agree on every identity, binding and service edge. A cold [readback](generation.ts) checks these against the pinned installation without solving again. Render buffers, driver handles and worker lifetimes never enter the event stream.

The scope-level requirement for an interface is existential. A declared well and a separate requirement for a water source use the same well. Two pinned lamps remain two owners when the site also requests light. The [planner](../../../../packages/generation/planning/goals.ts) only enables type-based coverage for exact membership predicates. An explicit unary requirement wins over other potential witnesses. Assigning the light to a trading point still requires a directed edge. Roles with merely possible subtypes cannot pre-empt another goal.

For ordinary source-free birth, an unassigned whole-survey activity does
not force an otherwise passive pinned object to supply it. The ordinary
constructive search first tries compatible dormant declarations; if the
already-installed scope rule grants a new slot, that slot is the last
alternative in the same logical and 32-provider-trial limits. A declared
exact use, hard capacity or previously bound role remains mandatory.
The writer records the winning activation and exact directed physical
relation in the surface recipe, and binds the actual supplier in the same
batch. Cold Continue checks those records without redoing provider search.
Exact retained-source, occupied, regional, counted and dynamic proof
paths keep their old choice rules. [The native resource test](../../../../tests/integration/generation/site-scope-resources.test.ts)
finds a usable furnished station in six provider tuples where the previous
five all refused; two orientations preserve the idle exhibit, explicit
activation and capacity still refuse, and accepted old archives keep their
exact bytes.

## Reproduction and scope

Run `npm exec vitest run tests/integration/generation/site-composition.test.ts`. The [director matrix](../../../../tests/integration/generation/site-composition.test.ts) exercises twenty requests and negative controls through publication and recovery. The [translation test](../../../../tests/integration/generation/director-translation/site.test.ts) uses a scripted translation port. Real operator service quality is a separate measurement.

The exact witness here concerns the grid, surface and stock construction. The [native viewport](../../../../apps/client/rendering/site/README.md) builds actual triangles and activates physics afterwards. A grid path alone cannot certify every avatar sweep or indoor passage. Buildings, cave entries and amenities are basic families. Runtime site editing, full underground and storey connectivity, kilometre-scale ownership, part damage, historical edition migration and general external stock linking remain outside this bounded installation.

## Measured stair contacts

An installed [stack supplier](../../site/fit-out.ts) can declare one
straight flight of `stepsPerStorey` risers between each adjacent pair of
walk elevations. This count enters the recipe lock. The [survey](../../site/lattice.ts)
checks the combined rehearsal limit before granting stock. Inside each
approved owner, a `stride.i` group contains an `origin` fan, the ground
approach tread numbered zero, vertical risers starting at zero, and the
higher treads ending with the next plate's landing fan. These labels do
not grant walking access.

The [receiver](steps.ts) records the exact cold provider's rotated solid,
opaque faces under the existing [readback budget](readback.ts) and checks
their transferred positions and membership before granting a receipt.
A copy of the packet, a raw draw or a changed plan is not a receipt. The
[near ground lease](../../../../apps/client/rendering/site/native-ground.ts)
still rehearses the actual indexed route. There is no stair list in a
World command, save or worker reply. Other providers retain ordinary
ordinal and optical verification without a coordinate witness.

An independently placed interior setback also requires a
[local receiver](interior-receipt.ts). It compares the actual indexed
Float32 corners for the moved object, host and all other dependents of
that host against cold observations, by owner and material, for the
requested detail. It charges its short blocks against the existing shared
limit. The physical reader checks those buffers again before use. Mesh
copies, replaced owner poses and later vertex edits cannot borrow the
receipt. A room without an inset keeps the previous readback protocol.

An optional `stepSlots: "named-fans/v1"` recipe keeps its semantic part
names and associates each with one local stair role. This requires native
slot evidence, not a matching string. The [join](../../builders/site/flight.ts)
reserves one bounded name per role under the same readback allowance.
The near and far receivers independently reject aliases, moved triangles,
or a detached fan. One-deck instances allocate no flight. The original
`stride.` vocabulary stays separate from named [Levels circulation](../../../levels/site/README.md#walk-a-named-graph-from-the-street).

A host can instead bind `stepPanelInsetM` together with the count.
In this case `stride.i.origin.floor` and `stride.i.tread.N.floor` are
rectangles made of exactly two complementary native slab triangles each,
not fans. The receiver measures the inset to both tread edges and
requires solid and opaque endpoints. This [shared core](../../../levels/site/README.md#stepped-common-core)
uses the same contact receipt and resident controller as the fan version;
a missing panel does not select an alternate landing rule.

## Service truth and versioning

A role declared as shelter can acquire a second hard gathering use. The planner indexes this obligation before matching the gathering rule or looking for another venue. The same named role may then cover a scope-wide gathering request. The physical offer must implement both interfaces. Removing that use from a plain shelter removes its seating requirement. A [service edge](../../semantics/site-stock.ts) requires a compatible directed interface pair at the chosen implementations. A stone next to a work surface cannot supply a rest point. Each service is checked again against stored stock on cold readback. The light interface proves presence and proximity only. It does not measure illuminance.

The 1.3 rules distinguish available capabilities from requested activities. An idle table needs no seat. A functional work request, or an explicit work use attached to one table, derives a compatible rest point. Likewise, a dormant stall, hall or platform acquires no helper until a trade, gathering or landing activity requests it. Selecting an additional function in the [sketch editor](../../../../apps/client/player/site-editor/README.md) binds it to the existing identity. When several idle implementations qualify, the host tests their activations as alternative plans. A named work use fixes that owner. A named compatible bench may cover its rest slot if the actual pinned poses and use ports permit the assignment. Explicit edges stay on their original owners in every trial.

[Version 1.2](https://github.com/Fleynaro/Scenurgy/commit/5352da72e1f09ff5a4b7eb9b44d8785dcc2d1631) activated some services solely from a concrete form. It also lacked the complete terrain support patch check. The current installation includes the use mapping, physical ports, pedestrian dimensions and construction edition in its package fingerprint. The twenty bundled site inputs target the current lock. The terrain seed includes the provider version, so fresh layouts can change across editions. The [1.1 preview](https://github.com/Fleynaro/Scenurgy/commit/0030c144535ad320f9ac1594b662368a35e15df3) generated undersized crossings on fine surveys. The experimental 1.0 catalog in [5712287](https://github.com/Fleynaro/Scenurgy/commit/571228787e277993220a23318663103cf41ed149) admitted separated work stations. An old checkpoint needs its original application edition. The new reader refuses that catalog before opening any geometry. It never upgrades historical poses in place.

[Role decisions](decisions.ts) retain each requested interface, its required uses and the rule premises for an inferred role or the selection of an already declared service peer. The host checks coverage against concrete providers and each required service against the directed graph before publication and on cold restore. The [player](../../../../apps/client/player/site-navigation.ts) exposes these decisions under **World details**.

The optional [generation inspector](inspection.ts) receives the constructive proof graph and the local effects from the committed provider assignment. A local effect names its lexical binding, service edge, supporting constraint IDs and applied operands. An unknown required guard stops the branch. A false guard or a failed placement contributes no fired effects. Each verified World owner identifies its provider and pose. Quantified roles link to their selected group members. Named terrain features and their measured cell counts belong to the surface owner. The host invokes a cold readback observer only after checking the historical recipes and graph. Its partial report contains the committed bindings and retained role supports. Full live guard evaluations are available only when captured during generation.

## Bounded populations and named terrain in 1.4

[Population projection](populations.ts) consumes numeric predicates on a typed variable after admission. It intersects `site:count`, `site:density` and `site:coverage` with the same shape constraints as the spatial solver. Measure gross area once from the intersection of declared rectangular bounds and masks. Divide square metres by 10,000 for hectares. Water, paths and exclusions reduce feasible placement space without changing the denominator. Round the lower product up and the upper product down, with the same grid roundoff policy as exact pins. Coverage bounds use foundation cells. The smallest and largest eligible suppliers give safe count bounds before binding. The final selected sum is checked separately.

The [generic enumerator](../../../../packages/solver/solving/multiplicity.ts) starts from the seeded count vector, then considers the joint minimum and other vectors. Each `site:include` counts a named compatible role once. A declared table included in a work group receives the work marker. Independent group endpoints expand into a product. The kernel checks the 4,096-fact limit before allocating the product. Group capture in lexical rules or graph nodes is outside this projection. Author ordinary links to broadcast a relation.

Each inventory goes through [constructive closure](../../../../packages/generation/planning/goals.ts). The host collects up to 32 candidate graphs per attempt, with at most four per varying inventory. A [mutation grant](../../../../packages/world/history/README.md) authorizes one complete proposal from one graph. Roles and edges from different alternatives cannot be combined. Logical work and cell projection are bounded across attempts, and at most 32 provider trials share the delivery. An omitted feasible branch can leave a budget result. Exhaustion never proves global impossibility. A type ceiling (`site:limit`) counts the actual suppliers across the entire joined graph, including incidental interfaces and inferred helpers.

[Feature projection](features.ts) resolves names after reading all declarations. `site:feature` declares a local terrain identity. `site:area` and `site:featureNear` constrain dry patch size and inter-feature distance. `site:by`, `site:away` and `site:within` constrain measured footprints against that identity. The [surface witness](../../site/README.md) retains distinct courses, basins and connected dry patches. They belong to the ground recipe. They have no independent mutable World entity lifecycle.

The [local guard evaluator](local-rules.ts) sees the selected directed service graph and concrete types. It declines missing observations. Newly created roles from arbitrary local effects would require another planning pass. [Public integration tests](../../../../tests/integration/generation/site-populations.test.ts) exercise density, exact pins, fallback counts, incompatible demands, hostile workers, cold recovery and two watercourses. The 1.4 reader requires the new catalog. Keep a 1.3 application for existing 1.3 checkpoints.

See the [parent module](../README.md) for the installation and responsibility boundaries.

A positive local membership guard can require another use or an additional scope goal. The [shared agenda](../../../../packages/solver/rules/README.md#local-requirements-feeding-a-pack) opens all corresponding slots before authorization. [Local evaluation](local-rules.ts) rechecks the concrete matches and refuses any active service that lacks an authorized implication. A missing measurement still leaves the command unresolved.

Trusted `site-stock.ts` contributions may export `assessments` alongside or independently of recipes. Each ID belongs to the contributing namespace. Bump its version whenever measurement code, semantics or resource units change. The installation pins IDs, English descriptions, versions and declared per-provider service capacities. [Survey feedback](../../site/README.md#physical-requirements-from-another-package) is checked in the placement worker, host and cold readback.

### Direct physical measurements

An independent survey package may own a named `(entity, length) → boolean`
catalog operation, and explicitly link it with an owner type under
`assessments[].measures`. A Director can require it on one freshly declared
body, for example `author.require("clearance", op, author.ref("cabinet"), {
value: 160, unit: "cm" })`. The typed gateway normalizes the length to metres.
Only stock eligible for the stated type is offered. The result cannot be a
measurement embedded in the command, provider hints, or another package's
claimed success.

The [local observer](../../site/measured.ts) reads the actual attributed points
across both construction details and excludes optional approach strips. It
reuses existing per-candidate verification and charges the shared probe
account. The linked algorithm owns the final Boolean job, and may request
independent intermediate readings from other packs through the existing
negotiator. Missing evidence stays unresolved; negative evidence reopens an
eligible alternative without moving an exact pin or publishing a failed
candidate. The exact pin of the original typed ticket and normalized operands
is [rechecked on cold recovery](typed-source.ts), even if a less restrictive
measurement could still pass physically.

This opt-in edition covers initial Site generation, in the two local emitted
envelopes. Rule SDK packages can also contribute a hard measurement effect on
a fresh role, including a slot they declare through their ordinary constructive
program. The program must depend directly on the exact physical reader pin, and
the length is a literal with an explicit dimension. The [constructive replay](constructive.ts)
rebuilds the unique positive closure from the normalized receipt; it
cross-checks the existing role types, design pins and durable service edges
before accepting the measured result. There is no serialized effect authority
or placement search on recovery. A different provider for the same role can still
retry under the ordinary geometry budget. A request with several possible
symbolic peers is unresolved in this edition, even if a geometric offer might
happen to satisfy one peer: choosing a peer on cold recovery would not prove the
original activation. Client-authored local rule effects, rewritten population/route inventories
when a measured policy is installed, and regional page geometry are outside
this contract.

The direct measurement edition can also append a clause without moving or
rebuilding a retained body. Require an exact expected revision and an
explicit `existing-only` World reference; an unpinned type or an alias
alone does not authorize the observation. If the actual prior recipe passes
both LODs, an authorized measured-only edit uses the same `Constraint.Append`
as ordinary retained obligations. An edit with new stock instead retains the
source on its first new binding. Cold recovery joins the original review,
alias, prior physical recipe and exact normalized length; old requirements
remain in force. A geometrically valid alternative body cannot reuse its
proof. Constructive-policy measurements with occupied subjects are not
supported. See the
[native mixed-pack tests](../../../../tests/integration/generation/site-measured-operations.test.ts).

### Measured pairs in one survey

A separately installed assessor can add `peerType` to the same registration
for an ordered `(entity, entity, length) → boolean` signature. The operands
identify different fresh bodies in one local survey. Discovery checks the
required type **of each operand**. It does not choose the peer from distance
or a provider name. The length still normalizes in metres. Both bodies reach
the physical checker before a provisional tuple can pass.

The [posed receiver](../../site/measured-geometry.ts) builds the real visible,
opaque and designated-solid envelopes from referenced float32 vertices in
both emitted tiers, using the exact grade, facing, joint inset and verified
approach. It reuses the ordinary native optical slot join and the existing
probe account. Multiple clauses can share the same observed body within this
verification only. A positive envelope separation is a conservative
clearance proof; this contract is not a ray, geometric intersection solver,
walkable passage or arbitrary triangle distance. Empty solid or opaque
coverage remains absent, not a successful empty-space claim.

[Two differently oriented cases](../../../../tests/integration/generation/site-paired-measurements.test.ts)
rule out an initially feasible native chest and keep an independent compact
alternative against the same desk and original points, facings and scoped
finishes. The installed gateway writes only the winning joint batch. Cold
replay selects the exact saved tuple within the original typed projection
and rejects a different, physically possible peer or modified local palette.
Missing reads and capped work are distinguishable from exhausted placement.
There is no default activation. This edition handles direct hard genesis
calls in a uniquely replayable local role graph.

A pinned positive Rule SDK program can also require a pair. It needs the
exact physical reader as a direct dependency, two bare ordered formals
and a literal length. The [transitive cases](../../../../tests/integration/generation/site-paired-measurements.test.ts)
derive stowage from a requested desk and then light from that exact new edge.
A measured clearance refusal discards all these provisional roles. The next
provider can fulfill the same chain, and 32 failed tuples still exhaust the
single delivery without writing a prefix. The [decision reader](decisions.ts)
keeps the causal constraint ID separate from its actual matched owner and
member. Cold re-grounds both supports against the original rules, checks the
actual directed edges, and refuses a well-shaped archive with an altered cause
or smaller length. Any ambiguous symbolic supplier is still unresolved.
Retained owners, arbitrary nested physical slot ownership, local rule
effects, population rewrites, regional pages and hidden graph stock are
not granted by this profile.

### Independent assessment methods

A typed operation owns its final Boolean witness. Read prerequisites can
instead be shared, scoped keys with alternative methods from other linked
packs. A dependency-only assessment contributes methods with no roots;
it needs no extra Director predicate. An assessment that declares its own
measured operations is called only when one of those operations is required.
A module that also supplies reusable prerequisites should register a separate,
dependency-only assessment in the same installed pack, not make the caller
request an unrelated predicate. Every reached method still pays the common
work budget. The final receiving assessment must check the method's data
against the actual scoped observations; simply returning a successful value
does not establish the authored requirement.

The [native dependency regression](../../../../tests/integration/generation/site-capability-dependencies.test.ts)
uses one real measured near/far envelope for two hard storage requirements.
A reservation-only method cannot certify physical coverage, but an independent
indexed method can. A loose width admits native Furniture, while the narrower
hold-out substitutes Indoor Props without naming either builder in the
request. Both constraints survive cold restore and omission of one fails
even though the remainder is physically valid. An absent method is unsupported; a reachable method without evidence is
incomplete. Falsely optimistic dimensions and a
genuinely oversized body also publish nothing. This proves a bounded Site
readback composition, not general new host interoperability or mobile
performance.

### Linking service policies

A `site-stock.ts` module can declare additional `uses` (unary public operation,
required type and optional nullary goal) and `contacts` (directed interfaces,
optionally with the depths and separation of a pair of mating ports in metres).
Describe the operations in the same catalog. A scoped goal must have a supplier
program. The [installation](installation.ts) rejects ambiguous interfaces, invalid
ports and mismatched operation signatures before opening a World.

Target `site:setting` from the regular pack manifest to supply constructive SDK
rules. The worker, player and cold verifier share the same exact catalog and use
the same physical declarations. Site geometry predicates use survey assessments.
Floor-style measured expressions and standalone relational programs fail explicitly
at site link time. See the [instrumentation fixture](../../../../tests/integration/assets/site-stock-kit.test.ts)
for policies distributed separately from their implementation.

A retained-only appendix uses a namespaced body under `site:Obligations`. Its subject and language must match the outer permission. Terrain is inherited from the previous verified plan. Only changed cells are encoded in strictly increasing row-major order. The reader rechecks the resulting roads and compares the entire regenerated event. On a 48 by 48 grid five successive restrictions can still be hashed by the normal browser archive encoder. The [foreign carrier checks](../../../../tests/integration/settlement/site-continuation-owner.test.ts) separately exercise third-party construction data with an overlapping property name.

### Vector inputs from the player

[SiteSketch](../../site/sketch.ts) optionally carries named zones, item zone memberships and courses. [siteDraft](catalog.ts) emits ordinary ordered region/path shapes in metres and hard `site:inside` / `site:course` calls. Region vertices are corner indices; paths and point pins are cell-centred. The existing survey projection intersects all masks and bounds, including for populations. There is no new save codec, planner or operation. [Authoring and limits](../../../../apps/client/player/site-editor/README.md#shared-polygons-and-courses) and [cold reconstruction tests](../../../../tests/unit/site-prompt.test.ts) describe the supported subset.

### Metre-based stock

An optional [parcel](../../site/parcel.ts) specifies minimum graded width and depth in **metres**, not a scaling command. An 11 m baseline needs eleven stations at 1 m resolution, seven at 2 m or three at 4 m. A cell-centred role requires odd spans. Only a linked metric declaration may reserve more than nine cells, bounded by the actual survey. Geometry still undergoes both LOD checks and spill exclusion. The worker and cold reader recompute the reservation; the lock includes clearances, minimum storeys and optional soft affinity. A preferred period/richness ranks eligible suppliers by squared distance to that role’s style. Unscored alternatives remain in registration order after scored ones. Pins, permitted footprints and hard uses outrank this ordering.

### Scoped era and finish

The installed [palette policy](palette.ts) accepts the same independent period
(`0..1`), richness (`0..1`) and hue (`0..360`) controls for every Site provider.
For example, a Composer polygon named `old-town` can supply a default with
`palette:periodIn` and arguments `[{ "shape": "zone.old-town" }, 0.2]`.
The polygon constrains an object only when a separate requirement places it there.
It can cover named objects as well as independently chosen population members.
Do not switch to a different scenario or pass a tag such as “old-town” to a builder.

The narrowest covering mask wins per axis using the [same nested region
algorithm](../../site/zone-fields.ts) as terrain layers. Equal or incomparable
masks must agree at a station used by that role. Use `palette:period`,
`palette:richness` or `palette:hue` as direct scalar predicates or in the
[ordinary named contexts](../../../../packages/contracts/admission/README.md#nested-parameter-contexts).
Direct values, including the original `site:finish`, outrank named scopes;
named scopes outrank regional defaults, which outrank the survey palette.
Contradictory direct pins are rejected, not resolved by declaration order.

Palette 1.0 requires the role's eligible centre domain to agree on its unresolved
axes. In a mixed domain it reports `IncompleteContext`, rather than restyling a
verified mesh. With the opt-in palette 1.1 solver, the same authored polygons
partition a free centre domain into at most sixteen exact tuples per role, in
one bounded pass before visiting that role's providers. Those variants join the
ordinary provider search; failure at one position/finish keeps the others open.
An exact position cannot move; conflicting applicable axes still fail unless
an authorized more specific axis resolves them. A selected compressed centre
mask constrains only the object's anchor. Its complete footprint and approach
still must satisfy their separate requirements, both during planning and on cold
readback. The shared row, trial and receipt bounds do not change. The prepared
values are retained for exact cold reconstruction. This is not a persistent
regional rules layer for future commands or a replacement for
the [existing signed-frontage palette](../../site/regions/README.md).
Run [the gateway and geometry tests](../../../../tests/integration/generation/site-scoped-palette.test.ts)
for native buildings, nested scopes, and deliberately incompatible requests.
The [independent Buildings and Levels test](../../../../tests/integration/player/p20-spatial-style.test.ts)
changes each outer axis in isolation on otherwise identical worlds and remeasures
near/far geometry, substrates, paint and both connected physical seams after
cold recovery. Builders translate the resolved scalars with ordinary local
functions; the coordinator does not select a style preset. Richness here is a
finish-quality/expense proxy, not a monetary price, budget or resource ledger.
The [mixed-position test](../../../../tests/integration/player/p20-position-palette.test.ts)
retries the same native supplier across two style domains, distinguishing a
one-cell style stripe from a valid wider physical pad and rejecting a changed
exact anchor without publishing anything.

Run `npm exec vitest run tests/integration/assets/site-stock-kit.test.ts`. Two instruments satisfy one abstract type, a local period override reverses their order and a small parcel eliminates the preferred supplier. Changing both the request and plan cannot shrink a metric reservation. These are site-level checks, not claims about another pack’s geometry or mobile readiness.

Numeric finish is independent of the catalog's active setting. A shared
provider can advertise several exact types while one output is restricted to
another setting. The manifest keeps every declaration; the Site installation
indexes only active provider/type pairs for both constructive genesis grants
and signed placement/readback. An inactive output cannot veto a valid sibling
or become eligible just because its geometry fits a signed lot. The
[scoped-output witness](../../../../tests/integration/player/p20-district-scope.test.ts)
exercises a shared provider in the ordinary writer and at independent signed
readback, while the [combined style test](../../../../tests/integration/player/p20-signed-style.test.ts)
compares both native LODs of a connected pair of districts and furnishings
without moving their surveyed landings or changing exact local finish pins.

### Optional district predicates

Pass [districtSitePack](district.ts) to [installSiteProviders](installation.ts) to expose regional feature predicates under an additional exact pin. This is a semantic extension over the same surveyed surface, not a new object recipe. The original stock installation retains its own catalog address and refuses these symbols. The [projector](features.ts) resolves named declarations independently of row order and intersects all masks through [the same polygon sampler](survey.ts) used for role footprints. A missing name, incompatible feature kind or empty intersection cannot publish a weaker request.

- `district:contains(name, region)` requires a complete lake, forest, rock or clearing inside the polygon.
- `district:through(name, region)` requires the real named river to visit the polygon. `district:cross(name, region)` also requires a supported pedestrian bridge over that river, including both dry road supports, inside the polygon. Multiple assignments intersect; each river has at most one jointly required crossing, not one per polygon.
- The [sketch compiler](catalog.ts) accepts `features: [{id:"stream",kind:"river",zones:["outer","inner"],crossing:true}]` with declared polygons. Absolute deck and channel coordinates remain unspecified. The [inspector](inspection.ts) reconstructs measured deck stations from the accepted terrain on live and cold reads. [Regression tests](../../../../tests/integration/settlement/site-regions.test.ts) cover the actual command, journal and replay. In an occupied site, the established feature declarations remain immutable. This API is not a retrofit or a claim that a crossing supplies every desired approach.

## Raised rock ledge

Install [raisedGallerySitePack](raised-gallery.ts) **instead of**
`cavernSitePack` for Hollow 1.2, alongside an independent issuer such
as [Levels 1.16](../../../levels/site/README.md#independent-upper-receiver).
Use `await raisedGallerySitePack(sillM, insideCells)` with a local deck
height of 2–7 m over this role's surveyed grade and 4–12 half-metre
stations under cover. A fresh role of type `hollow:RockLedge` owns its
foundation, rock walls and shelf all the way to its +Z boundary.
The old `hollow:Cavern` remains available with its original contract.

The [opposed aperture reader](../../site/raised-socket.ts) requires
one independently verified mate per role in the same survey. The
outdoor 1.5 m shelf carries the entire 2.5 × 3 m profile; the covered
walk ends before a closed wall. Nature's [volume verifier](../../../nature/volumetric/portal.ts)
measures the welded source and both projected detail streams. Each
projected coordinate must decode exactly on this provider's lattice;
unknown, invisible or non-solid contact never proves support. A signed
terrain replacement, a second ground exit or free excavation is
**not** implied. This is opt-in stock, not a Player menu or an upgrade
of existing saves.

## Underground exploration

[cavernSitePack](cavern.ts) is an optional installation. A role may require the
abstract `hollow:Subterranean` subtype of `site:Explore` rather than pin a
constructor. Its supplied `hollow:Cavern` is an entrance-bearing dry chamber,
not a request to reinterpret a historical `site:Cave`. The exact installation
seals the `replace-graded-pad/v1` descriptor with the metric reservation. A
new cap, service or construction implementation requires a new edition.
See [the joint and measured readback](../../builders/site/README.md#graded-excavation).

[throughSitePack](through.ts) installs the optional
[daylight traverse](../../builders/site/through/README.md).
Its service `through:DaylightTraverse` asks for two open cuts and a dry,
winding physical route. By default one public approach leads to an exit
court within the same owner. For two independently leased exterior
approaches, opt into [the opposed service](../../builders/site/through/README.md#two-public-approaches)
and the separate [named surface link](portals.ts). The latter is a
typed genesis operation, not a retrofit or a change to old links.

[karstSitePack](karst.ts) adds a different **opt-in** capability:
`karst:UndergroundNetwork` is an abstract descendant of `site:Explore`.
Install it with `installSiteProviders([cavernSitePack, karstSitePack])` on
the writer, worker and reader. An item such as
`{ id: "deep", form: "karst:UndergroundNetwork" }` asks for at least two
separated underground destinations and a common exterior approach. It
does not fix the location, orientation, branch count, mechanism or style.
The installed `karst:Karst` supplier uses a dry 25 by 35 m minimum graded
parcel **plus** one free exterior entrance station. No growth operation
or automatic capability broadening applies to a restored installation.
For supported grades, topology, limits and proof see
[branching dry cuts](../../builders/site/README.md#branching-dry-cuts).

For a **vertical** connection instead, an installation can provide
[`descentSitePack({ fallMm: 4050, gradePermille: 225, bank: "either" })`](descent.ts)
and the director can request `{ id: "deep", form: "fold:LowerGallery" }`.
Changing the mechanical profile changes the pin. This authorises a
separate [dry, stacked walk](../../builders/site/descent/README.md), not
a multi-room dungeon or a new capability of a saved single-level owner.

For a dry weathered entrance on coarse relief, the optional
[`rift` 1.3 metric shoulder](../../builders/site/descent/README.md#metric-interior-shoulders)
is selected by `descentSitePack({ fallMm: 4500, gradePermille: 205, bank: "either", throatMm: 4850, talus: 38, throatFit: "metric/v1" })`.
It still serves `rift:NarrowDescent`. It is not interchangeable with the
original 1.2 pin or permission to replace signed neighbour terrain.

For graded strips crossing an exact field sample, add
`floorFit: "phase/v1"` to the metric offer to pin the
[optional 1.4 field frame](../../builders/site/descent/README.md#keeping-graded-strips-clear-of-lattice-ties).
It retains the same director request and physical checks. Omitting it
keeps 1.3 unchanged, including its refusals.

## Optional connected field

[habitatSitePack](habitat.ts) registers a `habitat:basin` provider of the
existing `site:Surface` output. At most one package may own the connected
terrain proposal. The installer validates the declaration, captures its
version and seals the executable link outside the serialized catalog.
When installed, both [planning](planning.ts) and [cold recipe binding](history.ts)
use its real provider and package digest. Historical installations still
select their original surface. See [the grading contract](../../site/README.md#watershed-provider).

For new opt-in `habitat:basin` installations, [evergreenSitePack](habitat.ts)
retains the riparian terrain policy under its own 1.2.2 pin. It changes
only the [branched conifer foliage](../../builders/site/README.md#opt-in-branching-evergreens).
Do not install it alongside another owner or substitute it on restore.

For **new** Worlds only, `installSiteProviders([districtSitePack, runnelSitePack])`
selects [dry cliff runnels](../../builders/site/README.md#dry-cliff-runnels).
The installer authenticates the finite incision pressure alongside the
directional crown assessment. A different pressure or omission needs a
different lock; it cannot re-interpret the same checkpoint. The installed
provider still owns `site:Surface`, not a new request or a camera flag.

For [individually seated dry rocks](../../builders/site/README.md#measured-mineral-beds),
install `beddedSitePack` in place of `runnelSitePack`. The 1.13 supplier
seals its burial fraction along with the directional terrain assessment.
The 1.12 supplier remains a distinct owner for restoring earlier worlds.

For [facet-seated grass](../../builders/site/README.md#grass-roots-on-dry-slopes),
install `rootedSitePack` instead of `beddedSitePack` for a new survey.
The 1.14 seal includes `bladeSeat: "facet/v1"`; it requires the complete
dry bearing policy and does not reinterpret an archived 1.13 World.

For [dry rocks beside water](../../builders/site/README.md#rock-contact-beside-clipped-water),
install `shoreSitePack` instead of `rootedSitePack` for a new survey.
Its 1.15 `bankSeat: "clipped/v1"` requires the `headwaters/v2` clipping
contract and a sealed `rockBurial` fraction. The original 1.14 supplier
still reconstructs its original cluster scale and contact faces.

Use [`bendSitePack`](habitat.ts) instead of `shoreSitePack` on a new
unreserved river survey to keep [signed corners above water](../../site/README.md#freeboard-around-signed-bends).
The 1.16 seal includes `bendCollar: "diagonal/v1"` and requires
`headwaters/v2` plus `upland/v2`. It has no signed tributary grant. Terrain
with a road outlet or a signed street or plot reservation keeps its prior
grading. This is not a Standard change or an upgrade of saved Worlds.

### Independent bank and road envelopes

[`screenedBankSitePack`](habitat.ts) offers habitat 1.17 as an opt-in
alternative to 1.16. Its `bendCollar: "screened/v2"` requires both
`headwaters/v2` drainage and `upland/v2` shoulders. A disjoint road need
not disable a [dry corner repair](../../site/README.md#freeboard-beside-a-separate-road).
No change to Standard, imported recipes, or earlier catalog locks.

[`thicketSitePack`](habitat.ts) is a separate habitat 1.18 alternative
to 1.17. Its `crownFan: "sectors/v2"` reuses the directional tree
assessment and the existing protected-bed grant, extending the [dry
response](../../builders/site/README.md#connected-understory-on-dry-facets)
to shrubs only on complete free facets. It neither amends the issued
1.17 edition nor adds an implicit Standard or Player installation.

### Requiring a route across the declared river

A crossing in a region and an ordinary connection are independent goals. When the path must actually use that crossing, install [traverseSitePack](traverse.ts) alongside [districtSitePack](district.ts). Its only additional hard predicate is `traverse:via(fromRole, toRole, riverName)`. The high-level link `{ from: "camp", to: "well", kind: "connect", distance: 1, via: "swift" }` requires a separate named river feature `{ id: "swift", kind: "river", zones: ["pass"], crossing: true }`. The solver chooses the banks, crossing station, both approaches and orientations. Omitting the link’s `via` field preserves the previous meaning; a missing bridge declaration or an older catalog cannot silently turn a via into a plain link.

The [placement check](../../site/solve.ts) rejects opposite-bank contradictions at the actual door station rather than a parcel centre. An odd cycle of required traversals of the same river cannot be split into two banks. [Routing](../../site/roads.ts) tries scoped spans, prices unique door approaches, reserves one common deck per requested river and connects both banks without first crossing that river elsewhere. The graph, surrounding elevations and mandatory paint share a rollback and work budget. A search limit remains an unresolved request, never an impossibility proof.

[Readback](../../site/crossings.ts) starts from the final grade-checked road network. It removes one named channel at a time and reconstructs approach components from dry stations, allowing other water only along supported straight spans. Every expanded pair must reach the **opposite dry bearings of the same deck**. This proves a walkable route exists, not that it is shortest, exclusive or a vehicle navigation path. The inspector reports the channel, deck stations and verified pair count. [Tests](../../../../tests/integration/settlement/site-traverse.test.ts) cover disconnected positive-looking spans, independent water bodies, cold replay, population expansion, conflicts and bounded refusals.

### Distinct bridges on one river

An explicitly linked [reachSitePack](reach.ts) adds two hard predicates for
a **new** survey. `reach:cross(deck, river, region)` names a separate pedestrian
crossing of an existing `site:feature` river. Repeated regions intersect only
for that deck. `reach:via(from, to, deck)` requires the actual entrance pair
to reach that deck from opposite banks without crossing this river elsewhere.
There is no additional river and no mutable bridge entity. The legacy
`district:cross`/`traverse:via` pairing still denotes one shared deck under
the river's own name. Both conventions can coexist but cannot be aliases.

The [public sketch](../../site/sketch.ts) supplies `decks: [{ id, river, zones }]`
plus `connect` links with `via: id` and distance 1. Supply zone names, never
preselected stations. The [compiler](catalog.ts) resolves names after reading
the declarations; masks and the [measured station pairs](../../site/README.md#distinct-pedestrian-crossings-on-a-shared-river)
cross the worker boundary. The caller and worker must link the same deployment.

This path and the optional [ordered course edition](../course/README.md) retain a [normalized typed source](typed-source.ts)
once on the original terrain recipe. The source is the unexpanded admitted
command, not raw text, a draft, solved masks or a worker explanation. Its
canonical UTF-8 size is capped at 64 KiB before search. On restoration, match
the actual receipt hash, catalog, command, World, timeline, prior revision,
scope, seed and ground owner. [Reprojection](reach-source.ts) checks the
recorded count vector against the original declarations, reconstructs its
named members, reprojects polygons, fields, paths and approach pairs and
compares them with the retained request. No alternate plan is searched.
A wider region containing the same valid bridge is still a changed demand.

A retained-site amendment or a local rule deriving a new pin or area on this
path is currently unsupported. Shape declarations and fixed predicates are
supported. The optional operator is not registered by default or added to the
player editor. See the [World and worker controls](../../../../tests/integration/settlement/site-reach-world.test.ts).

### Authored regional policy windows

The [opt-in scoped edition](../../../../apps/client/composition/site/scoped-continuation.edition.ts) retains one hard `continuation:region` plus at most four hard `continuation:override` windows in the original typed birth ticket. Overrides strictly refine the parent: their role is the same active type or an active subtype, their count and floor intervals are contained, and their pavement and retaining requirements stay unchanged. Windows align to the original survey's coarse grid, sit within the broad volume and cannot overlap. A shape or missing clause cannot authorize discovery on its own.

After `restoreSite`, use `selectSiteRegionalContinuation` with the verified `continuationPolicies` and two adjacent coarse addresses. Reversing the pair returns the same policy. A pair that straddles two authorities refuses instead of taking whichever side was visited first. The [integration checks](../../../../tests/integration/settlement/site-authored-regional-policy.test.ts) use two local scales plus the original broad demand, native stock measurement, independent receipt verification and exact historical v1 archives. This contract selects read intent only; it does not activate a flight menu, change Standard defaults or grant World reservations or publication.
