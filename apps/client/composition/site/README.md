# Exact Site readers

[Composition parent](../README.md) ? [Settlement Site contract](../../../../asset-packs/settlement/specialists/site/README.md) ? [Stage 1 recovery](../../../../docs/STAGE_1_WORLD_GENERATOR_PLAN.md#architecture-recovery-checkpoint--mandatory-before-more-content-integration)

This directory owns the build-time declaration and loading of opt-in, exact-lock Site readers. Start with [siteForLock](../site-installation.ts), used by the [renderer and player](../../player/capabilities/site.player.ts) and [compute receiver](../../compute/site/worker.ts) in their separate realms. Current bundled stock and historical namespace recipes still resolve at that boundary. A packet from the initial protocol without an edition lock resolves only the built-in stock.

Each `*.edition.ts` file default-exports an array of [SiteEditionLink](editions.ts) declarations. A declaration pairs one released catalog digest with a trusted lazy factory that reconstructs the installation from installed pack exports. For example, the [measured walk and signed-road readers](settlement.edition.ts) check different capabilities after linking their pack pins. The common registry verifies the complete result against the declared digest. A new reader supplies another declaration file. A player option, authority to run generation, or permission to install a road's physical bodies requires its own grant.

The build imports declarations only from this directory. Catalog data cannot name modules or initiate a supplier import outside the registry. Duplicate or malformed declarations fail at link time. A request for an unknown digest runs no opt-in loader. Concurrent reads of a known lock share its installation result within one realm. A rejected or mismatched loader remains rejected for that realm. The registry retains at most one promise per declaration, rather than caching arbitrary requests. Physical work and the lifetime of workers, views and journal claims belong to their callers.

The [Connected districts edition](walk-network.edition.ts) additionally registers the
opt-in authoring and worker lock for bounded pedestrian networks. Its writer uses the
ordinary Site coordinator, so the tool adds no additional World publication path.

Run `npx vitest run tests/integration/spatial/road-worker.test.ts tests/integration/spatial/district-cave-worker.test.ts tests/integration/player/course-deployment.test.ts`. These tests cover real packet and cold readback paths at the released locks, distinct player authorities, and an independently linked alternate terrain installation. They also check mismatched or duplicate declarations, unknown locks and lazy loading. This registration layer does not derive a shared semantic or physical dependency graph.

[Walkable interiors](walkable-rooms.edition.ts) keeps the installed Standard
pins used by the native connection reader **except** for the rooms entry.
It replaces only that namespace with the measured [1.9 stair supplier](../../../../asset-packs/levels/site/README.md#walk-a-named-graph-from-the-street).
The Writer, planner, worker and restored Player all select the same digest.
The choice is a separate authoring tool, not a reinterpretation of a saved
Standard command. The [editable example](../../player/examples/turning-courts.json)
contains just ordinary requirements and two named graph shapes.

[Imported walkable interiors](sampled-rooms.edition.ts) identifies a
separate, exact release of Standard with the rooms slot upgraded to
[1.11](../../../../asset-packs/levels/site/README.md#sampling-independent-furnishings).
The [Forest wing and Three decks imports](../../player/examples/README.md#import-walkable-interiors)
use the existing sketch author, aggregate layout registration, worker
reader and Continue path. They do not replace the 1.9 menu tool or make
a saved 1.9 world eligible for new placements. No graph, title, filename
or client-supplied fallback can select a different recipient.

[Mountain cleft](metric-rift.edition.ts) grants an exact dry-ground
[1.3 shoulder profile](../../../../asset-packs/settlement/builders/site/descent/README.md#metric-interior-shoulders)
with separate district, river, orientation and underground suppliers.
The [editable file](../../player/examples/metric-rift.json) asks for a
narrow descent, not a recipe, mesh, pose or named path. One painted
border station can nominate a road; only a native continuation proof
admits the neighbouring ground. The excavation remains inside the
survey. This is an explicit [import grant](imported-sketches.ts), not a
change to the Standard throat, a menu option or a signed cut writer.

[Resident rooms](resident-rooms.edition.ts) keeps the remaining 30
sampled companion pins. It pairs the [1.12 room graph](../../../../asset-packs/levels/site/README.md#resident-stairs-without-a-terminal-turn)
with the 1.14 terrain supplier. Only the [separate explicit grant](imported-sketches.ts)
gives this reader a lazy writer and an editable import. The [Ridge courts file](../../player/examples/ridge-courts.json)
contains no stair poses, attachment registry or foreground route.

[Rock ledge](rock-ledge.edition.ts) keeps 29 sampled companion pins and
pairs seated land with [Levels 1.16](../../../../asset-packs/levels/site/README.md#independent-upper-receiver)
and [Hollow 1.2](../../../../asset-packs/settlement/specialists/site/README.md#raised-rock-ledge).
The [import file](../../player/examples/rock-ledge.json) uses a 6 m upper
datum and one selected graph arrival. Only this exact digest is added
to the shared imported-sketch grants. No new menu, runtime switch,
online module lookup or automatic migration is involved.

[Shifted homes](shifted-homes.edition.ts) links the
[asymmetric fit](../../../../asset-packs/buildings/README.md#a-fitted-ground-floor)
to independent Levels partitions, furniture, indoor stock, public seats
and land. The ground entrance is at −217 mm along the local X axis.
This is part of the exact compiled recipe, not a new wire field. The
[portable map](../../player/examples/shifted-homes.json) remains an
ordinary sketch. Its digest has one [import grant](imported-sketches.ts);
the Fitted dwelling tool and its centred entrance retain their old digest.

## Detached single-page excavation review

[The read-only host](excavation-review.ts) answers a physical question:
can the selected dry part of **this** retained carrier be replaced by an
installed, independently verified underground provider? It requires a
separate host read grant for the exact normalized intent, page, carrier,
recipe and writer epoch. A camera address, a broad authoring envelope,
a saved report or a prior review is not that grant.

This opt-in installation adds only the review symbol and requires the V1
typed continuation reader for the original Site. The normalized proposal
must link the existing surface to one new role with a hard
`excavation:review` and may pin an exact design or orientation. Its XZ
scope must match all nine station cells per axis, not a shifted 8×8
cell claim; the two submitted detail tiers must fit the vertical scope.
Only the sole original committed carrier with complete empty occupancy
and no later history, reservations or standing growth policy is eligible.

One transferred near page from the host pool must match an independent
rebuild. The host computes far from the same retained source, not from a
second Worker message. [The candidate](../../../../asset-packs/settlement/builders/site/dry-pad-candidate.ts)
pairs each original surface with the exact retired face ordinals, outside
complement and page-local replacement. The result binds the catalog,
provider and seed, visual streams and actual solid inputs in canonical
data. Reopening compares a full independent reconstruction, never a
preview array supplied by the caller. A writer fence invalidates the
observation even without a semantic edit.
[Verification and limits](../../../../tests/integration/settlement/excavation-review.test.ts).

**No publication.** Existing F11 reservation claim/use and additive asset
binding do not retire original terrain facets. A durable replacement requires
an authorized substrate claim and atomic, versioned replacement of the
original draw and contacts in the player, Worker and recovery paths. The
ordinary signed district refusal remains in force.

## A joined native workroom recipient

The [optional checked-in floor-recipient edition](floor-recipient.edition.ts)
opens the same ordinary World.Generate coordinator. It does not change the
default or historical Workroom locks, and is not a menu, Save/Continue viewer
or editor mode. Use the exact opt-in lock in a host that registers
[joined-floor.deployment.ts](../joined-floor.deployment.ts). First author an
ordinary Workroom so that its installed native producer and first service
relationship have actually been verified.

The later ordinary JSON ticket names one explicit existing Room owner, one
fresh recipient type (such as the independent Interior seating capability),
and its exact expected revision. Supply three hard facts: the existing directed
service relation, the complete receiver body inside an authored XYZ volume, and
one to three independently clear use volumes in the same floor frame. The
[request codec](floor-recipient-contract.ts) accepts arbitrary role/shape names,
and the registered receiver owns the additional typed clearance predicate. The
lower Y coordinate of each volume must equal the independently observed floor
datum in this edition; it is not snapped to a substitute plane. All volumes
must lie inside the authorised outer scope. The fresh posed body must fit the
small body box without using the associated clear standing area.

The [ordinary F11 verification and cold reader](floor-recipient.ts) authorize
one exact directed relation and one real SDK body, both in the same World batch.
Other effects or another previously attached receiver are not supported by this
first deployment. Recipe construction includes the original bounded command in
the receiver namespace. On recovery, re-admit it under the original receipt,
reopen the native room before the birth, remeasure both clearances and actual
SDK contact, and verify the complete new event batch. An unrelated or reversed
relation cannot be dropped to recover a partial success. The old owner and
its other relationships are preserved; a read-only before projection cannot
issue a live lease or winner. The
[public-path integration](../../../../tests/integration/generation/site-joined-floor-recipient.test.ts)
covers both native room suppliers, a too-narrow body and a forged persisted edge.
Run the test directly with Vitest; it needs neither a browser nor a renderer.

## Join an appliance to a retained native worktop

The [optional tabletop edition](tabletop-recipient.edition.ts) registers an
exact lock and the [same F11 World.Generate writer](floor-recipient.ts) as the
room recipient. A fitted Buildings room may already service a separately
installed Furniture Workbench in ordinary Site. An explicit follow-up names
its retained identity, an abstract kettle, a hard directed `site:servedBy`
edge, its occupied volume, and one to three `cookware:keepUseClear` use
volumes at the measured support height. The outer scope cannot stand in for
the required clear use area, and naming a surface/pose in a recipe does not
authorize it.

The [independent native surface reader](tabletop-recipient-support.ts)
reopens the original table and qualifies each installed compatible receiver.
Actual regional electric supply can qualify a native dock, but wealth, hue,
an adjacent powered region, or a copied receipt cannot. The alternate
independently modelled kettle uses three hearth feet and needs no electric
supply; an explicit concrete electric request cannot become a hearth kettle.
One chosen proposal publishes the entity, binding and relationship together.
A measured geometric refusal can try another complete grant through the
same F11 trial, with no discarded events. The cold reader authenticates the
real before-publication prefix, repeats the installed selection and contact
check, and compares the entire stored batch rather than trusting its claimed
output type. Original room, table and unrelated editions are unchanged.

Run [the focused joined tabletop integration](../../../../tests/integration/generation/site-joined-tabletop-recipient.test.ts)
with one Vitest worker. It checks two real near/far models, local context vs
copied unrelated power, explicit denial, changed native recipe and envelope,
plus independent original Workbench custody. This bounded operation places
one receiver, not an arbitrary layout or electrical simulation. The explicit
host API and retained cold reader also serve
[two portable Player imports](../../player/README.md#compare-two-kettles-on-the-same-worktop-opt-in).
Their normal explicit preview uses the same physical read without issuing a
lease. Apply still goes through the exact authenticated F11 path. Post-join
Player remains optical, with no default activation or new menu. After the
whole retained outcome matches, the chosen provider may resolve its exact
recipe-local appearances through the shared PBR adapter. Missing names,
foreign names and invalid factor vectors refuse the display, not acquire a
generic finish. Constant surface factors neither change the saved receipt
nor make an emissive slot a light source.

## Pin a retained supplier version

[The Site resolver](../site-installation.ts) selects exact namespace and
version pairs from the current and retained inventories. Its historical
roster inherits a fixed release baseline plus per-edition overrides,
never whichever version happens to be installed. A missing or ambiguous
address makes that particular historical edition unavailable. The entire
reconstructed catalog digest must still equal its saved pin. This index
does not load or reinstall historical catalogs for an unrelated current
or separately pinned request.

The [public-space change](../../../../asset-packs/public-space/retained-site-stock.ts)
adds Civic 1.2 as an available exact version. Civic 1.0 stays Standard
and every earlier Site lock remains readable. The
[focused regression](../../../../tests/integration/player/civic-site-edition.test.ts)
checks the original lock census with both versions present and opens a
fresh editable 1.2 plaza through the normal import recipient.

## Authorize an imported sketch without a menu tool

[Imported sketch grants](imported-sketches.ts) name exact compiled digests,
not provider names or sketch formats. The list authorizes the standard
sketch editor, cold Player and [lazy aggregate layout](../imported-sketch.deployment.ts).
Each listed digest still needs a separate verified reader. A declaration
can recreate a fixed initial revision header and bind an independent
measurement to the same journal head and view. It must still use the
ordinary writer. Neither an imported digest nor a read-only Worker link
can grant publication. The older sampled-room grant stays under its
original deployment.

[Bend settlement](bend-settlement.edition.ts) uses resident Levels rooms
and [habitat 1.16](../../../../asset-packs/settlement/site/README.md#freeboard-around-signed-bends)
with the same 30 companion pins as the resident edition. The [mixed
import](../../player/examples/upland-crossing.json) combines a connected
neighbourhood and a signed river bend. No item, crossing, seed or region
name grants access. The plain imported sketch uses no extra port or
separate generation path.

[Thicket trail](thicket-trail.edition.ts) links district and habitat 1.18
only for their exact imported catalog. [The editable survey](../../player/examples/thicket-trail.json)
uses ordinary land, paint and feature constraints. Its trail ends on dry
terrain by the lake. No extra pack, revision grant, menu entry or Standard
upgrade is needed; older surveys keep their own readers.

[Rooted habitat](rooted-habitat.edition.ts) combines district constraints
and [habitat 1.14](../../../../asset-packs/settlement/specialists/site/README.md)
for [imported terrain](../../player/examples/highland-brook.json). The
same ordinary Site author and renderer handle other valid requests under
that lock. It does not switch Standard, interpret preset names or combine
the other optional urban, room and excavation contracts.

[Dry walk approach](walk-approach.edition.ts) is linked for [an editable
import](../../player/examples/shaded-walk.json). Only this catalog's author
preserves an explicit revision-zero precondition on every edit.
[The binding](walk-approach.port.ts) takes the Player's existing compute
loan; an independent aggregate caller borrows the same shared pool only
while F11 needs the measured read. A closed or moved journal cannot
adopt the reply. Cold Continue opens the exact recorded provider geometry
and native contacts through the ordinary renderer, without issuing again.

## Reviewed unpainted bearing preflight

[The regional bearing host](regional-bearing.ts) does not install a new edition
or writer. An embedding host that already linked the exact centered-reservation
edition can supply its existing Site Worker and one committed v2 hold.
[Reopening that hold](../settlement-hold.ts) reconstructs the same seeded
decision, the original carrier and the exact complete XZ reservation union.
A camera address, copied intent, altered stock receipt or old logical chart
does not authorize this read.

The supported profile tries a 2–4 m constant-height native strip on the
selected axial spine, within a 64 m local span. The actual indexed soil
roof is split between its original page owners at station centres, which
are **not** the held cell boundaries. World endpoints use exact signed
millimetres; subtraction precedes conversion to native floats. Only 2–4
incident signed pages can be requested, under the reviewed sample, page
and byte limits. A cached source miss uses the existing bounded cold
binding. The host rebuilds and compares the actual original near page
before interpreting its opaque and contact ranges. Both complete soil
streams must bear the requested plane; actual Routes near/far top and
bottom are independently checked in capped subrectangles. A real
nonlevel triangle on an otherwise complete retained patch is
`NeedsEarthworks`; absent context, foreign faces, insufficient budget
and unrelated obstruction are distinct refusals. No flattener or
alternative collision shape substitutes for the land.

[The two-region test](../../../../tests/integration/settlement/site-regional-bearing.test.ts)
reopens the result from a cold journal and verifies native Havok rays
on both sides of the boundary. The 52 m and 58.5 m strips sit at
6,772 km and 7,723 km from the origin; each reads only two original
pages (40,552 bytes) and samples 512 scoped terrain stations.
This is a _non-publishing_ construction
preflight. Lots remain reserved, not built. Neither the new strip's
ends nor a privately chosen lot frontage become authenticated access
ports. Real settlement publication needs an atomic checked terrain/road
ownership and frontage update under ordinary World generation; notably,
a nonlevel parcel needs a shared cut-and-fill replacement before its
old and new native contacts can coexist. The ordinary Player and
streaming field are unchanged.

## Publish one verified held frontage

The opt-in [regional frontage package](regional-frontage.ts) composes with
the ordinary Site GenerationCoordinator and the existing native Routes actor
recipe. After separately approving the centered v2 hold, a host can
review and submit a specific native strip and side aperture. An installed
operation name or copied review cannot acquire authority. There must be an
eligible, complete flat dry bed on the original field. No original terrain
contact is removed, replaced, or moved.

A new edge has one durable road owner keyed by the held boundary, independent
of the requested command nonce. The exact Asset.Bind, Reservation.Use and
versioned evidence on the prior terrain carrier commit in one F11 batch.
The underlying app independently reopens the same signed soil and both Routes
tiers at the final barrier. The actual local 1.5 m opening in the pavement's
side registers an SDK AttachmentPort facing the selected candidate lot.
The outward collar does not acquire an invented pavement. The required
attachment retains
the same identity at both visual tiers and both tiers retain exactly the
same collision. The 125 mm collars are checked from real indexed optical
and native streams and their complete unmodified ground, not from a metadata
claim. Only the 2–4 incident pages and original finite survey are consulted.
This first profile requires that the side aperture belongs entirely to one
of those pages.

[The World regression](../../../../tests/integration/settlement/site-held-frontage.test.ts)
publishes a 52 m by 2 m road about 6,772 km from the root scope, without
a pre-existing authored route. It verifies both exact saved LODs, the
original unchanged Terrain, all old reservations, no new nonce against
the used hold, and refusal of a raw/copy command and a shifted worker face.
Havok hits the retained road within the reviewed side and correctly misses
outside it. The operation stays dormant in Standard/Player; loading or
flying cannot authorize generation. The aperture is a physical recipient,
not an already built route to a dwelling, proof of circulation, or a
permission to spend the remaining held plot.

## Reach an existing held dwelling from the owned frontage

The dormant [parcel edition](regional-lot.ts) makes one separate explicit
World.Generate after the existing road is committed. The approved original
deterministic plot supplies the installed building constructor and exact
pose. [Preparation](regional-lot-stock.ts) reads only the authenticated
terrain and road scope, follows the actual SDK aperture into the held lot,
and measures the complete old ground below the new footprint. It reads the
native building's actual attributed apron, not a guessed entrance from its
AABB. The [common exact transition verifier](../../../../asset-packs/settlement/transport/literal-transition.ts)
joins the two measured endpoints; it does not snap the actual +45 mm
apron onto the road’s +125 mm or use the legacy lattice-only profile.
Both visible tiers and native contact prove the same full supported
connection. Local subtraction precedes any native Float32 conversion.

[The SDK binder](regional-lot-binding.ts) retains measured stock ranges,
the actual near collision and the independently sealed ramp. It does not
cast the historical finite Site binding into an SDK recipe. The existing
F11 transaction adds only one real dwelling/approach asset on a disjoint
subarea of the approved v2 hold. A versioned evidence appendix on the live
prior road records the mate without changing the road or terrain recipe.
Ordinary unapproved delivery remains powerless. Cold recovery revalidates
the same original survey, both owned bindings, both display tiers and
their immutable subarea uses; replay is not a new placement authorization.

[The cross-owner regression](../../../../tests/integration/settlement/site-held-frontage.test.ts)
binds one native dwelling approximately 6,772 km from the start, without
intervening chunk generation. Its walkway changes from 125 mm to the actual
45 mm indexed apron over one metre and leaves the original dry ground
untouched. This is exterior access to a real housing shell, not access
through a door, furnished interiors, arbitrary terrain grading or default
expansion on flight. Only an exact bounded one-page dry existing bedding
datum and an already adopted frontage qualify on this edition.

## Choose a regional settlement before nominating geometry

The opt-in [regional selector](regional-selection.ts) accepts the exact World
seed and catalog, one coarse region, a bounded host policy and an abstract
building demand. It does not take a road, lot, entrance, explicit adjacent
direction or camera permit. Tile coordinates use signed floor division. The
seed fixes the paired direction for each 2×2 tile so that either member
nominates the same shared edge. Director boundaries still veto the pair;
nothing visits temporary terrain between the root survey and the two regions.

One existing district scout ranks up to two alternatives. Its independent
readback must agree. A candidate overlapping a real, complete live reservation
is rejected before spending any native geometry budget. The independent
[bearing](regional-bearing.ts) and [lot](regional-lot-stock.ts) kernels then
check the exact original Worker pages, indexed soil, native Routes tiers,
one installed building's two actual aprons and the ramp. The shared SDK
reader additionally validates the prepared geometry and both materialized
tiers. The selected edition can hash a native contact vector in at most four
ordered 40,000-item bands, with at most 160,000 bytes of explicit hash scratch
(one band at a time). It does not split or simplify the physical collider,
raise the common buffer limit, or change the short-vector historical digest.
Unknown, changed
or missing evidence is not a cheap alternative. Verified conflicting
heights report the need for earthworks, not a historical terrain change.
The total sample cap charges both visits (1,024 stations in an unblocked
pair); candidate pages share one capped address set; byte allocations for
failed candidates are not forgotten. The receipt retains only a small digest
and factual readout, not typed arrays or World capabilities. The reported
planned parcel count and one measured reachable premises are different.

An embedding author can explicitly link the [measured-choice hold marker
and adapter](../settlement-hold.ts). Only the original in-memory selection
on the same unchanged World can request a review. The same ordinary claim
writer independently restores and verifies the chosen member's plan before
reserving it. Cold recovery compares that exact member and its complete
retained footprint rather than choosing again against newer occupancies.
Unmarked centered-v2 archives still select their historical first member.
The previously checked road and premises writers independently remeasure
their respective geometry and require separate explicit reviews. No camera
visit is an authorization and no default catalog/UI changes.

[Focused selection and recovery](../../../../tests/integration/settlement/site-regional-selection.test.ts)
checks two previously unpainted distant regions in reversed order and from
their opposite sides on cold sessions. The two concurrent requests share
the existing two-demand signed delivery on one Worker realm, with the
original aggregate ComputePool budget. A separate real 125×125 mm hold
excludes one choice; the alternate holds and then adopts the actual
road and dwelling, which cold-recover at the same exact thresholds. A
tampered Worker packet, copied receipt and denied or underbudget policy
cannot select or mint a hold. Run `npx vitest run --maxWorkers=1 --minWorkers=1
tests/integration/settlement/site-regional-selection.test.ts`.
This remains a dry flat support and exterior-access proof, not arbitrary
earthworks, a cross-tile network, or multiple populated distant regions
in the same World. The current complete occupancy bound, single untouched
carrier preflight, absence of a spatially scoped read index and no default
Player authoring remain hard constraints.

## Atomically release one already held raised pair

An embedding director can explicitly review the chosen retaining profile
and submit its hold first, then use the [paired release reader/writer](regional-pair.ts).
A live exclusive prior grant is indispensable: putting a new claim in the
same batch, or looking at a chunk, cannot qualify as physical permission.
The hold's edition pins the detached optical/collision digest before F11.
The normal reviewed road writer grants only the named compatible co-birth
from the same installed catalogue and prior claims. The two constructors
independently remeasure the checked source meshes and encode a joint
witness on the existing Terrain. Their two subarea uses, two entities
and two asset bindings commit in one CAS batch or not at all.

Cold reconstruction named by either real asset compares both immutable
uses, both actual SDK bindings and the entire ordinary birth batch. A
native independent ground/road/wedge/threshold walk in the linked
selection regression verifies both directions. A standalone route remains
valid under its historical edition, but cannot masquerade as half of a
co-birth. An altered signed page, wrong World, or later revision cannot
spend the review. This is an opt-in scoped root operation on released
native stock; it does not authorize automatic publication or extend support
across unmeasured foundations. The same [Player tool](../../player/README.md#review-the-next-region-during-free-flight)
can recover both native occupants on ordinary Continue, or leaves the
original survey unchanged if it cannot authenticate the whole group.

## Inspect a disjoint second region after the first co-birth

The [bounded repeat inspection](regional-selection.ts) reuses the ordinary
[native roster reader](regional-pair-occupancy.ts) for one previously
approved co-birth. It reads the complete bounded occupancy and checks the prior event and terminal receipt,
checks both native bodies and their unchanged initial Site and holds, then
retrieves a second region's broad policy from the same original typed
Director source. The request must fit entirely outside existing exclusive
reservations on the integer millimetre chart, including their unbuilt
remainder. An unrelated body, unproved prior pair or exhausted census is
incomplete, not vacant. This does not enumerate intervening chunks.

The [independent repeat test](../../../../tests/integration/settlement/site-repeat-region.test.ts)
uses two addresses 576 m apart in the same authored far envelope. On
independent replay branches each region can be approved and built first;
the other is measured read-only with exact native output matching the
opposite branch's real bound pair. A cold fork preserves the same result.
The second proposal has no writer receipt, does not consume the old hold,
and does not authorize either a new reserve or another build. The normal
live Flight and Continue capabilities are unchanged. Native evidence can
include four signed pavement pages; the current [Continue renderer](regional-companion-mesh.ts)
only projects a one-page road or a two-page road with one shared seam. A
different retained layout may remeasure physically without displaying yet.
The observer is
bounded to one previously built pair and a short retained prefix, not a
general spatial history index or a second cumulative publication.

## Review and publish a second disjoint region on one timeline

The explicit [native sequence edition](regional-sequence.edition.ts) adds
no default generation or new World command. Its [second hold reviewer](../settlement-hold.ts)
starts a fresh measurement of the saved Director policy. It does not accept
a detached candidate or a copied earlier receipt. First explicitly submit
the new reviewed reserve, then separately review and submit the existing
[native F11 pair release](regional-pair.ts). The original lock retains its
single-pair authority.

The saved `continuation:region` authorizes candidate review within its
scope, not publication. Even a qualified seed-selected candidate with
an exact admitted Reserve draft cannot reach F11 geometry preparation
until the named, previously committed live hold is independently read
with the same selection qualification. An unvisited cell in the same
scope after the second release remains outside this edition's authoring
sequence. Neither case changes the journal or dispatches a Worker read.

The second hold pins one exact prior native co-birth witness. Its original
birth is independently recovered from its own authenticated event and
terminal receipt cursors. Both previous owners, their whole exclusive
holds and their exact live uses must survive. Only those prior residents
can enter the extended occupancy check. The entire new surveyed rectangle
must remain disjoint from prior reservations on the signed millimetre
chart; the new road and house still consume only their own verified hold.
No search or reservation of intervening chunks is needed. The ordinary
CAS writer cannot partially birth the second pair.

The [cold sequence reader](regional-sequence-read.ts) verifies both native
pairs and the complete terrain/owner/hold census, or returns no pair set.
The prior native result already verified by the second replay crosses a
single-use handoff inside that one read. Its exact World, head, view,
catalogue and hold must still agree at the final census. Nothing is
cached across calls, views, or G movements; live authoring continues to
run its own independent measurements.
The [targeted integration](../../../../tests/integration/settlement/site-regional-sequence.test.ts)
publishes both road/house pairs on one timeline, each with its own
separately approved Reserve and Build, then restores them from a cold
child. The sites are 576 m apart over 7,700 km from the starting survey. Edited prior history, changed ground packets, overlap
and a history over the 16-terminal-receipt bound are refused. This is
a two-pair native authoring and readback proof, not unlimited city
expansion or a camera grant. The experiment also uses the same
[Composer and Flight panel](../../player/README.md#review-two-regions-in-one-live-world).

The same integration also overlaps two exact far-address reviews on the
original live head, then reverses their addresses. The shared bounded
Worker accepts the later review's first page before the earlier review's
final page, without changing either signed plan. The memoized wire
itself stays on one realm; this is interleaved physical readback, not
parallel publication. A cancelled or moved review never becomes a
reservation. One explicitly approved Reserve invalidates an already
qualified competitor and a still-pending reply at the old head.

Ordinary **Continue** also recognizes these exact two-pair archives.
Its [companion loader](regional-sequence-companion.ts) projects both whole
groups before exposing a viewport; each road must fit the existing
one-page or one-seam/two-page native compiler. An incomplete archive or a
road needing another splitter refuses the sequence viewport rather than
displaying half of it. In **Free flight → G**, only the selected bookmarked
region's bounded 25-page window is active. The other region remains
signed history until inspected. Both viewpoints use the same immutable
save, no additional residency grant or browser/mobile performance claim.

## Read-only sparse signed regional windows

An optional [window planner](regional-window.ts) reopens the existing
signed v2 Director charter and exact inner overrides. A query is a union
of up to four explicit coarse windows, not its enclosing rectangle or
a camera radius. At most 16 input cells, 64 incident edges and 128 local
terrain samples are allowed. It reserves every candidate edge's sample
and wire credits before opening the source and rechecks the encoded
result (at most 128 KiB). It builds no geometry pages.

Both sides derive the same partition, world/seed/metric edge identity and
transverse observation slot. Out-of-charter and split-clause edges are
reported without sampling them. A wet, retained, unknown or over-grade
station is a deferred observation, not proof that all of that edge is
closed. An opportunity records two signed station samples, not a road,
verified bearing surface, free lot, reservation or writer permission.
The world/seed edge identity does not change on a local policy refinement;
only the affected planning records take a new decision hash.

The [two translated hold-outs](../../../../tests/integration/settlement/site-regional-window.test.ts)
prove the same commitments from opposite endpoints, overlapping unions,
reordered declarations and a cold authenticated root (no new saved
record). Each visits 3 coarse cells and 12 terrain stations more than
1,500 coarse cells apart, with no intervening generation; no default
catalog, Player control or F11 authority is added. A separately invoked
[portable receiver](../../compute/site/README.md#portable-sparse-regional-window)
can plan these same signed rows in independent realms under the existing
shared Worker pool. The separately installed [one-shot Flight author](flight-window-release.ts)
uses this portable read in the existing regional panel. Only a new explicit
approval can bind the measured provider and station for the ordinary
writer. Its [Player checkpoint path](../../player/README.md#approve-one-scoped-sparse-expansion)
independently verifies both native owners on a read-only fork.

### Read-only sampled corridor suggestions

An explicit [connected Scout projection](regional-corridor-suggestions.ts)
keeps the verified station paths' ordered coarse cells and real sampled
boundary transitions. It ranks at most two existing sampled alternatives by
length, then sampled peak grade. Reversing the requested direction reverses
the travel list, not the suggestion's canonical identity or a boundary's
address. Missing required evidence is unknown; an authenticated disconnected
sample graph produces no suggestion. The original bounded Worker query and
raw terrain report are unchanged. No detail page, road alignment, land-use
decision or write entitlement follows. The [held-out regression](../../../../tests/integration/settlement/site-regional-connected-scout.test.ts)
crosses two distant requested windows, reverses Worker delivery and checks
the same chosen cuts after cold replay.

## Native dry access planning from one sparse edge

The optional [native receiver](regional-window-candidate.ts) borrows one
original, still-current signed observation. Its canonical adjacent edge
and exact authored v2 clause enter the ordinary terrain, Roads and
Buildings solvers without address-based re-pairing or a held reservation.
The sparse transverse sample is advisory. The actual crossing is reported
separately, in World millimetres. An explicit transverse station can only
narrow the bounded ranked search; a different crossing is never substituted.

The [literal cut probe](regional-window-evidence.ts) verifies a one-metre
pavement patch across the logical cut in both native and visible streams
at both LODs, independent of the candidate's declared bounds. This is
not the half-pitch-offset native page seam. The existing independent
lot solver checks a one-metre passage with two metres of headroom,
actual foundation, doorway and reach in the original terrain frame.
The [opposite-endpoint test](../../../../tests/integration/settlement/site-regional-window-native.test.ts)
recovers the same native crossing and 58.5 m pavement run from both cold
neighbor reads; its advisory sample lies 40.5 m away along the edge.

No geometry is published and the scoped result is never registered with
the ordinary hold reviewer. Copy, foreign World, stale report and absent
opportunity cannot launch a new physical read. The exact native proof is
not a durable world record, F11 grant or default player behavior.

## One explicit live write from an authenticated sparse window

The opt-in [exact edition](regional-window-write.edition.ts) is separate
from Standard and the existing read-only v2 preview. An explicit
[host author action](regional-window-write.ts) requires the still-current
World, timeline, epoch and complete receipt prefix, plus one signed edge,
exact Buildings provider and transverse station. It remeasures the
native candidate with those hard pins. The old generic hold constructors
and standalone road/lot writers are not admitted on this edition. Neither
a camera position nor a valid
portable `PlanningOnly` report can itself request a write.

The first commit is the same independently verified held-region claim.
Its durable scope witness is checked against the original typed v2
clause, seeded edge observation and exact approved prefix on cold
readback. The second command requires its live one-shot effect fence,
uses existing F11, and atomically births both bodies against that one
live hold. Cancellation after Reserve leaves an exact reservation and
no new bodies; archive data cannot revive the write permit. The
[integration](../../../../tests/integration/settlement/site-regional-window-write.test.ts)
starts from the ordinary typed survey, uses a real portable sparse
Worker result in its positive native authoring path, then reopens the
exact co-birth from a saved root. The current exclusive, bounded
carrier census must be complete: unsupported prior residents never
look vacant. There is no revision ladder, standing expansion grant,
default change, or claim of an infinite World writer.

## Bounded lifetime debit of regional edges

The optional [typed budget reader](scoped-continuation.edition.ts) adds a
hard, explicit `continuation:releaseBudget(maxEdges)` to the original
retaining charter. The new cap is one to four distinct canonical holds,
not a target number of buildings, a finite population, an allowance per
visit, or an implicit position. Local refinements do not get separate funds.
A missing cap does not get filled in. This exact edition has neither the
old hold pack nor a scoped writer and is not selected by a default or
Player route.

The [debit census](regional-release-ledger.ts) charges the distinct
obligation at Reserve: a multi-rectangle hold counts once, including after
a cancelled build. It uses the World receipt index to verify the actual
earlier admission against the authenticated read-only publication boundary.
It rechecks the named canonical edge from the original signed terrain,
and checks both current co-born bindings and reservation uses against the
same admitted batch. Event-only history, unrelated members, missing
receipts and incomplete occupancy are unknown, not unused budget. This
is a bounded status reader: at most 16 retained root receipts, 64 frame
records and four obligations. It can reconstruct a prefix per held edge;
this is not a hot-path spatial index and does not visit intermediate regions.
The older scoped one-shot edition keeps its original implicit cap of one.

The [budget check](../../../../tests/integration/settlement/site-regional-release-budget.test.ts)
reopens a two-slot Director charter and reads two disjoint windows in both
orders, without producing a hold. The [actual release check](../../../../tests/integration/settlement/site-regional-window-write.test.ts)
accounts for one genuine held or built choice on either side of cold
Continue. The next distinct window is still visible to sparse planning,
but raw native preparation cannot admit the existing residents into the
old exclusive census. The debit reader does not establish their geometry
or clearance and is not permission to write again.

The optional [native census lender](regional-native-census.ts) separately
reopens the previous genuine co-birth through the same native Roads and
Buildings receiver, compares its signed pages, exact bindings, claim use
and retained support to the current Site, then relinquishes its temporary
geometry. The only borrow is for a complete disjoint two-region envelope
in the original typed charter. Even unused parts of an old hold remain
occupied, and unlisted assets, partial holds, foreign or stale evidence
cannot supply the loan. A [second detached fit](regional-window-candidate.ts)
uses the ordinary pavement/lot solver and is equal from opposite demand
ends on an independently recovered root. The test observes no journal
change or extra Worker job for overlap/unexplained occupancy.

A cold debit receipt and measured next crossing alone do not confer F11.
The existing one-shot live edition still stops at one slot, and the
typed-budget reader by itself supplies no writing stock.

### Explicit repeated regional writing

The separate [native writing installation](regional-window-write.edition.ts)
supports a hard authored budget of one or two distinct regional edges.
This edition adds no menu/default or migration for older saves. Its exact
imported Player recipient reuses the existing Flight panel; review is
read-only, Reserve records only land, and Build requires a separately
approved live receipt for the exact same World, region, provider and
transverse station. The two native owners publish in the same ordinary
World.Generate/F11 batch, or neither does. Moving away or cancelling
construction leaves a committed reservation untouched. This profile
cannot resume a canceled hold or dynamically enlarge the Director quota.

The [repeat proof](regional-repeat-write-proof.ts) records exact previous
hold, two bindings and co-birth witness inside the next held declaration.
Reservation verification independently prepares current prior bearings
again and checks the whole new envelope is disjoint from the still-owned
claim ranges. Pair verification checks both binding hashes before any
native preparation. It then reopens the verified prefix immediately
before that hold as a query-only World, physically rebuilds the earlier
road and house under their historical custody, then compares both bindings,
uses, original terrain, and all retained rectangles to the latest view.
It does not use a privileged snapshot or a fixed revision number.

The [two-release check](../../../../tests/integration/settlement/site-regional-repeat-writer.test.ts)
exercises separate authorized requests 576 m apart on one root using the
same bounded Worker. The second Reserve and pair preserve the exact older
journal prefix. Cold replay can remeasure the older pair at its historical
publication boundary and the newer pair from the current verified root.
Duplicate held edges and a genuinely distinct third request cannot consume
any extra allocation. The [nearby import and Continue check](../../../../tests/integration/settlement/site-repeat-nearby-flight.test.ts)
uses editable Director JSON, two independent Flight decisions per region,
and the ordinary exact cold recipient. Both complete pairs can be restored
through bounded signed windows; a saved pending hold remains recorded but
cannot be turned into a displayed pair or resumed in Continue. This is
not an unbounded release or automatic generation on camera movement.

## One explicit bounded regional release

The opt-in [host prototype](regional-publication.ts) prepares one second
road/dwelling pair from a separate `site:regional-publication/v1`
Director request. It checks the exact live writer, source head and typed
saved scope, takes only the canonical seed-paired edge, and fails rather
than replacing an exact type, width or provider pin. Either endpoint
produces the same native qualification and normally admitted Reserve
command. A read result, camera address or copied approval is not a
write grant; the original owning host must explicitly apply this review.

Application runs the existing Reserve and independently verified F11
pair release. Both owners are born in one F11 batch, but cancelling
between the two stages leaves the first authorized hold and no new
assets. The [integration](../../../../tests/integration/settlement/site-regional-publication.test.ts)
uses actual retained terrain and verifies both paths. There is no UI
registration, default catalog change, standing authorization or third
release. The Director's narrowing request is a live host exchange,
not a newly serialized source language or a replacement for native
hold and binding evidence in a save.

## One owned road across the regional line

The optional [through-seam marker and physical checker](regional-seam.ts)
let the same explicit held-frontage command bind two opposed SDK ports at
one canonical shared coarse edge. The edge must coincide with the actual
seam of **two original signed Terrain pages**. No material is cut or
capped at the interior seam. The near and far native road stock and both
soil streams independently cover one closed, full-width collar on each
side. The verifier uses exact signed millimetres before native rebase and
rejects a lossy coordinate copy. It stores hashes of the actual nearby
indexed faces plus each source page's original receipt. Both opposing
ports name the same owned road, claim use, common rim, exact clearance
and signed append on the existing Terrain entity. It remains one
F11 World event batch and one owner, not two overlapping reservations.

[The side-specific read](regional-frontage.ts) can reopen the same edge
independently in either neighbor's local origin. A nonincident coarse
address or far frame mismatches the existing recipe before any page
read. A prospective match still rebuilds and compares the real archived
World batch and local physical stock. By default Standard does not
install this marker. Selection, readback and observer motion never
authorize construction. Portable [road-seat preparations](../../compute/road-seats/README.md)
can check both detached soil collars under the same ComputePool on
one or two Worker realms. Stateful signed Terrain reads stay on primary;
those advisory results cannot replace the independent native verifier.

[The focused two-sided cold regression](../../../../tests/integration/settlement/site-regional-seam.test.ts)
uses two actual source pages at roughly 6,772 km. Both directions hit the
same road height via Havok from their distinct local origins and measure
nearby original soil. A bad preparation is refused without publication.
Run `npx vitest run --maxWorkers=1 --minWorkers=1
tests/integration/settlement/site-regional-seam.test.ts`. This is an
interior through-interface, not a terminal granting new geometry.
Joining **separate** neighboring owned roads would need exact terminal
ends, claims scoped to separate nonintersecting bearing regions and an
authorized common joint under F11. The current untouched-carrier census
does not establish that broader frontier occupancy proof.

## Separate approved owners on the same terminal

The optional [split-frontage adapter](regional-split-frontage.ts) takes one
original centered regional declaration and explicitly reviews one half at
a time. Each has its own Road entity, actual independently constructed
near and far stock, typed terminal SDK port and exact positive-area
`Reservation.Use` under the common hold. The two subareas can touch
only at their canonical edge. Either half can be approved first. Before
the second may bind, an existing sibling must independently cold-reopen
against its own original World adoption, native geometry and port. The
same held-road F11 writer changes no original Terrain, reservation or
existing road object. A stale peer review must be reacquired, and a
different exact width or an already occupied through aperture refuses.

[Preparation](regional-bearing.ts) reopens the original survey once, limits
both owners together to its shared finite page/byte budget and constructs
each half in the same small metric frame. The [paired seam reader](regional-seam.ts)
also independently proves actual terminal geometry and an empty outward
collar for each half before comparing their reciprocal through contract.
The outward empty space belongs to its own separate owner after a join;
it is not inferred from a material, road bound or vertex label. An
existing one-owner through seam intentionally cannot authorize this form:
its original owned geometry continues on both sides.

The [two-ownership regression](../../../../tests/integration/settlement/site-regional-seam.test.ts)
cold-reconstructs both adoption orders on one and two Worker realms
respectively. In the observed far X-axis case the two separately reviewed
roads are 28 m and 24 m long with the same 2 m width. Their own collision
meshes support the approaches to the common exact 125 mm pavement seam.
Only the two incident original page addresses are needed; maximum
geometry packet was 16,128 bytes. Immutable geometry and seam digest
match, but command history correctly retains whichever half was
authorized first. This is one shared explicitly held boundary, not a
general joint between arbitrary independent reservation records or an
authorization to commission roads when flying.

## Independently issued incident road grants

The optional [incident grant](regional-neighbor-grants.ts) issues two
**different** ordinary reservations, not one parent hold divided into two
uses. Each approved input names one coarse region. Both directions derive
the same canonical two-cell neighborhood, bounds and first verified spine
from the original seed, exact installed survey and typed broad scope.
The native split verifier prepares both terminal sections directly from
that scoped source; it does not reopen or invent a settlement hold.
Integral millimetres cut each exclusive footprint at the actual station
centre. The resulting rectangles may touch; a conflicting whole-cell
grant is refused by the ordinary World overlap check.

Each member commits only its own sub-cell grant, with its own identity,
physical birth batch and source-bound witness. A compatible already-issued
sibling is reconstructed exactly; a changed width, scope, seed or set of
native buffers is not accepted as a substitute. No geometry is placed by
grant issuance. Once both grants exist, the same
[held-road F11 adapter](regional-split-frontage.ts) can independently
review and publish each native road, consuming **its own** obligation and
failing closed unless an already present mate exactly reopens from its
earlier birth batch. The bounded source census admits only the two exact
known grant consumers, not arbitrary nearby bindings, and no default
Player action enables this path.

[The focused cold regression](../../../../tests/integration/settlement/site-regional-seam.test.ts)
rebuilds the same physical 125 mm seam in opposite authoring order on
one and two Worker realms. Each bounded physical read checks at most
the two original neighboring page addresses, with 1,024 scout/readback
visits and 40,552 bytes of indexed page evidence in the fixture. The
two peer permissions and their actual closest geometry are not a full
regional transport network: today both rights must be active before
the first physical commissioner, only the explicitly paired unpainted
dry soil can be used, and a general occupied-world source index,
earthworks, arbitrary cross-tile routing, and mobile performance remain
outside this result.

## Optional native lounge import

The [native lounge edition](native-lounge.edition.ts) links the existing exact
fitted Building/Levels, tabletop Furniture and lounge supply. This is an imported
Site edition, not a new generator, default, or authoring tool. To use it in Player,
open **Custom presets**, import
[`native-lounge.json`](../../player/examples/native-lounge.json), review the
editable requirements, then Generate. Its exact optional catalog is reused by
Save and Continue. The file supplies declarative roles, independent style controls
and floor relationships; it cannot choose executable builders or claim a new
authority.

The bundled Standard's independent stock offered SpindleChair, Stool and
WaitingSeats for rest; LeafTable and WritingDesk for work; PanelBed for
sleep; Bookcase, LinenChest, Hamper, Pail and TravelChest for storage, plus a
standalone Depot. The separate light offering was StreetLight. Built-in
fallbacks also include bench, seat, table, bed, shelf and lamp. These are
catalog capabilities, not proof of powered interior illumination. An actual
Standard Wing housed a Bookcase and Hamper and selected WaitingSeats for
an abstract Rest role. No native sofa was selectable there. The optional
edition leaves those same Standard providers and readers untouched.

[The focused Player test](../../../../tests/integration/player/native-lounge.test.ts)
round-trips the ordinary edited import, publishes two independently fitted
homes, and reopens their genuine checkpoint through Continue. It checks the
worker's transferred near and far contact and cushion geometry. A separate
tight fitted room accepts abstract rest, but the exact sofa cannot be silently
substituted. The headless bookmark seam does not test browser IndexedDB.
