# Player World input and authority

[Integration suites](../README.md) · [Player route](../../../apps/client/player/README.md)

Tests the ordinary public terrain gateway used by the player's typed form and raw director
JSON. Both modes have one normalized command hash. Real generation persists that hash only
after geometry checks. Wrong seed/frame/catalog, duplicate keys and unsupported requirements
never allocate substitute geometry or widen host authority. The [browser cases](../../browser/player-world.spec.ts)
test lazy launch, editing, cancellation and cold checkpoint resume.

[Upland crossing](upland-crossing.test.ts) reauthors the [same mixed
survey](../../../apps/client/player/examples/upland-crossing.json) through
the resident room and bend-aware catalogs separately. Both cold plans
match. Retained near and far indexed corners match outside the revised
mineral shells. The new Worker output has 522 Nature stations and a
connected street with one deck. A single Havok walk visits the Levels
approach, the deck twice and the shop approach on 1,476 native steps.

Continue opens the actual 25-block upstream window on one Node Worker.
At dry station [10, -6] the new ground is 41.68 cm above the old surface.
The short native rays hit the raised corner, not the old level or the
water at [11, -7]. The displayed water batch matches the old upstream
packet. The check uses the storage seam and NullEngine, not a WebGL
capture or a mobile performance claim.

[Thicket trail](thicket-trail.test.ts) rebinds an [editable lake survey](../../../apps/client/player/examples/thicket-trail.json)
and rejects a foreign digest. A vegetation edit round-trips without changing
the paint. One committed World is checkpointed and reopened through Continue.
A single Node Worker rebuilds its retained geometry without planning again.
The indexed tip in the [shrub section](../../../asset-packs/settlement/builders/site/thicket.png)
remains 69.3 cm above the earth among 457 Nature stations.

Starting at the ordinary ground entry, 798 native Havok steps visit both
ends of the path and return across a 4.53 m range of capsule heights.
The final dry cell reads as path; a short ray across the next cell's visible
shallows misses solid ground. This checks a terrain path, not a Roads asset,
with an in-memory checkpoint and Babylon NullEngine, not a browser run.

[Rooted upland](rooted-survey.test.ts) rebinds the actual
[portable sketch](../../../apps/client/player/examples/highland-brook.json)
and checks that unauthorized digests remain inert. In the initial 26 × 26
survey, 584 stations cover four tree forms, shrubs, grass and rocks.
Of the eligible dry strips, 250 used to have every vertex more than
5 mm above grade. Both the fresh and cold transferred meshes seat those
roots while preserving every contact input byte from habitat 1.13.
Eight short Havok rays per pass hit soil beneath them.

The [shared flight observer](site-flight-observer.ts) runs the real
25-block resident window. The upland test uses a separate Node Worker on
each side of the checkpoint. A fresh planning comparison is not replayed
on Continue. Both views measure the river seam, prove the signed camera
and display digests agree and verify actual indexed mesh bindings. The
storage seam is in memory and Babylon runs on NullEngine, not WebGL or
a phone. This does not measure arbitrary distant excavations or the full world.

The nonurban view has one running page slot. By contrast, the
[mixed banks control](mixed-banks-flight.test.ts) already schedules three
preparations for its four urban districts. Its previous one-slot assertion
did not match the existing scheduler. This test checks exactly three slots
and fewer trips than page loads while retaining the delayed handoff checks.
These are concurrency and batching counts, not a claim of three Workers.

[Walkable interiors](walkable-rooms.test.ts) rebinds the published room graph
to a fresh Player address and reopens it as an editable sketch. The review
hash and exported preset survive. A real Site compute job crosses the local
transfer harness, the cold journal restores against an independent install,
and the foreground mesh drives a Havok walk along both turns and all steps
back to the original street. Standard refuses the foreign command.

[Held-out interiors](interior-relays.test.ts) checks a different graph with
two hard street stations under that same tool. The optional three-storey
provider is installed separately for the second walk, not added to the menu.
Both walks start after checkpoint recovery and use the real stationary furniture.

[Vertical circuits](relay-circuit.test.ts) compare the unmodified 1.12
import catalogue with the optional [straight relay](../../../asset-packs/levels/site/README.md#three-levels-without-a-free-terminal).
The same three-floor request without a free terminal previously had no
eligible provider. Two new cold walks cover all 9 or 14 named connections
in both directions and check the actual levels of each circuit. An extra
ceiling on just the far intermediate landing invalidates the offer.
A third walk uses the [calibrated reader](../../../asset-packs/levels/site/README.md#independently-measured-deck-heights):
the second staircase has a shorter rise, but the controller must still
visit all 62 physical steps in both directions. The same recovered plan
rejects a changed target, a transposed pair of rises and a one-ULP shift
of the upper landing on the far stream.
Run `npx vitest run tests/integration/player/relay-circuit.test.ts --maxWorkers=1 --minWorkers=1`.

[Paired upper passages](raised-receiver.test.ts) binds a directed graph
edge to a second owner's raised deck using an optional
[Levels edition](../../../asset-packs/levels/site/README.md#paired-upper-passages).
The two independently surveyed rectangles meet on an exact uploaded sill
and crown. A cold Babylon/Havok walk covers both halves in both directions.
Tests also remove a support, shift a lip, insert an overhead obstruction,
drop a contact on the far tier after save, cancel the local search, and
refuse unmatched, closed and incorrectly directed requests atomically.
The same test installs an independent [rock receiver](../../../asset-packs/settlement/specialists/site/README.md#raised-rock-ledge), rebuilds both providers before restore and compares the five shelf cells to one unbroken upper lip at Y = 6 m. It walks the near contact stream through the shelter and back. The far tier is read independently, not walked. A shifted or optical-only lip, missing cover, changed edition and closed or legacy counterpart each refuse.
Run `npx vitest run tests/integration/player/raised-receiver.test.ts --maxWorkers=1 --minWorkers=1`.

[Hard chamber footprints](room-footprints.test.ts) registers an optional
Levels supplier for the existing authoring interface, not a Player menu.
A west-facing, two-floor fork and a south-facing loop both retain their
metric box and circular terminal through re-editing and cold reconstruction
at both details. The first case walks to three sealed ends and back on
native ground. A centimetre of substituted width invalidates either
witness. Conflicting or out-of-policy requests leave the journal empty.

[Neighbouring venues](neighbouring-rooms.test.ts) joins a cyclic hub to a
branching annex. They reuse local node and edge names; their entrances,
desk-and-chair pair and hamper remain owner-scoped. One cold actor walks
every edge both ways, checks the sealed ends, crosses the 16 generated
road stations and returns without a second spawn. Near and far receipts
are checked separately. An attempted exchange of identically named
floor parts between the two owners fails readback.

The ordinary Standard case uses two single-floor graphs (six sealed
ends). Walkable interiors 1.9 adds a second storey, two explicit terminal
bends and one measured 31-riser flight (five sealed ends). **The older
Standard 1.6 stock does not issue stair contact groups.** It can emit
a stepped two-floor mesh but its first riser may block the resident;
successful geometric admission does not imply climbability. A separate
test asks for a rise where the compulsory entrance would leave no valid
place for the loop's shared neighbour. That request publishes nothing.

A separate opt-in [1.12 straight-graph check](../../../asset-packs/levels/site/README.md#resident-stairs-without-a-terminal-turn)
uses the same walk across two real flights with overlapping local IDs.
One upstairs route has no selectable terminal bend. Borrowing even one
coordinate from the other flight fails the native receipt at both tiers.
This last case invokes the installed Site writer, **not** a Player menu.

**A mountain cleft and the road outside.**

[The editable request](../../../apps/client/player/examples/metric-rift.json)
uses one authored dry road station at a western boundary, a separate
river and a ground cut on the original hillside. [The Player test](metric-rift.test.ts)
checks the exact recipient, unchanged re-export, a palette edit and
rejection under Standard and Rock ledge. It then commits, saves,
cold-continues and lets the normal ground controller choose its spawn.

The signed window joins both river stations and the road. Across 1,720
successful ticks, a capsule passes from survey to signed ground, back
to the survey, down to the lower gallery and out again. Loading never
credits a step. Returning to survey fails outside. The final handoff
is 0.84 m from the spawn; eight steps on ordinary survey contact must
still be needed to return. A snap to the old position fails this test.

![Near mesh cut and outbound native path](rift-section.svg)

[The CPU exporter](rift-section.ts) intersects the restored indexed
triangles with the initial walking plane. Only supported outbound points
in that plane are drawn in section; the plan shows the full descending
turn. Two optical probes distinguish stacked floors and vaults on one
owner. This checks a real Node Worker and Havok with NullEngine, not
browser input, disk storage, WebGL, phone performance or a remote cut.
Regenerate only on demand:
`SCENURGY_WRITE_RIFT_SECTION=1 npx vitest run tests/integration/player/metric-rift.test.ts --maxWorkers=1 --minWorkers=1`.

[Imported rooms](sampled-rooms.test.ts) covers the independent 1.11
reader with two portable documents. A full sketch is recovered directly;
a three-floor graph keeps additional rows linked across a typed edit.
Each re-enters the public registry, loads the actual cold Continue fork
through the host storage seam and transfers its own plan and geometry
using the Site worker. Native solids, optics and the two stair flights
are exercised headlessly. This is not a browser or disk-persistence test.

The same test imports [Ridge courts](../../../apps/client/player/examples/ridge-courts.json)
through the production preset handler under its separate 1.12 + 1.14
recipient. Re-edit and export keep both owners' shapes. Standard,
Walkable interiors 1.9 and the 1.11 importer refuse the foreign request.
The unchanged file goes through the aggregate World writer and Continue.
On the transferred near packet, one resident climbs both flights via
the intervening street. A vertical optical ray must also hit the actual
rock at the raised exterior mark; checking the density alone would miss
a buried or missing outcrop.

[Rock ledge](../../../apps/client/player/examples/rock-ledge.json) also uses
the linked editor and a fresh installation for Continue. The prior
resident import refuses this command. The transferred near-tier walk
climbs the two real 31-tread flights, crosses the adjoining rock shelf
and returns from inside the cavity. This is a headless check of an
editable file, not a viewport capture. For the separate far-tier and
obstruction checks see [the paired receiver](raised-receiver.test.ts).

[Shifted homes](shifted-homes.test.ts) rebinds a portable
[two-house sketch](../../../apps/client/player/examples/shifted-homes.json),
re-exports it after recovery in the ordinary map editor, issues it through
the aggregate writer and reopens the checkpoint with Continue. The cold
test reconstructs both openings and all six floor targets from the two
transferred Worker tiers. One near Havok resident follows the solved street
from the waiting seats to both back rooms and returns without resetting.
The original centred tool rejects the foreign lock. This is a local Player
test using an in-process Worker transport, not a browser capture.

![Unfolded near-mesh section and measured Havok positions](rock-section.svg)

The [section exporter](rock-section.ts) uses only the restored near mesh
and the resident's outbound capsule centres. It cuts the two owners'
triangles along the walk from the hall into the stone. Corners are unfolded
at equal scale. The dots are individual measured positions, not an artificial
ramp or a line drawn from node heights. The side room and return to the
street are walked but not plotted. This is a CPU section, not a screenshot.

From the repository root, run
`SCENURGY_WRITE_ROCK_SECTION=1 npx vitest run tests/integration/player/raised-receiver.test.ts -t "joins a real Nature" --maxWorkers=1 --minWorkers=1`
to regenerate the SVG. Ordinary test runs never write the figure.

[Pressure cases](sampled-pressure.test.ts) re-author both portable inputs.
Each accepted row checks near/far solids and optical corners, the aisle and
the exported survey, then compares live and cold renderer bytes. The
cardinal direction below is the room's entrance, not the street target.

| Seed | Pitch (m) | Room / floors | Entrance | Loose role | Outcome |
| --- | ---: | --- | --- | --- | --- |
| 59143 | 5.12 | Wing / 2 | W | Bookcase | Whole station |
| 17071 | 5.56 | ThreeWay / 1 | S | Linen chest | Quarter inset |
| 72689 | 5.78 | FourWay / 2 | E | Stool | Quarter inset |
| 72547 | 6.14 | Gallery / 1 | N | Linen chest | Quarter inset |
| 51437 | 5.1 / 7.95 | Wing / 1 | S | Panel bed | Quarter inset at both pitches |
| 51437 | 6.35 | Wing / 1 | S | Panel bed | No usable bank for this pair |
| 40213 | 5.9 | Linked graph / 3 | E | Linen chest | Quarter inset |
| 61187 | 5.35 | Linked graph / 3 | W | Stool | Whole station |
| 40213 | 5.9 | Linked graph / 4 | E | Linen chest | Unsupported height |

The bed case is intentionally non-monotone. At 6.35 m the nearest setback
crosses the aisle and the next station overruns the measured floor. The
open home roster returns `BudgetExceeded` after its bounded alternatives;
binding the same two home roles to one exterior choice isolates a
`RejectedAssignment`. Neither failure publishes. Varying pitch changes
the site's metric extent; each request keeps its own exact 31 × 31 survey
with the authored pin and, where present, all 22 woodland cells.
A bank failure is not a proof that the whole brief is impossible.

[Forest wing to the west shop](forest-wing-route.test.ts) combines a measured
interior, named woodland, two western dwellings and an east-facing shop.
The ordinary Standard writer chooses the wing station and all road cells.
After cold restore, the test checks real chair-to-floor contact and walks
between the two actual entry slabs and back under Havok. These are distinct
Director requests: 35 × 4.7 m preserves the 31 × 5.3 m field's coverage but
rounds the old [6,14] pin to [7,16]. On the original grid, an explicit
desk/seat pairing keeps the first pin; a loose chair cannot reach a legal
whole-cell station. A separate opt-in [registered grant](../../../asset-packs/levels/site/README.md#sampling-independent-furnishings)
keeps the same five identities, 5.3 m pitch and [6,14] pin without the
desk. It checks near and far native floor/seat contact before walking the
original approaches. No automatic grid conversion or menu change.

[The held-out watershed](p20-nature.test.ts) goes through installed Standard, cold recovery,
real transfer buffers under local scheduling and [independent material probes](p20-nature-probe.ts).
The [director brief](p20-nature-input.ts) contains only outlines, area and proximity goals,
field pressure and survey samples. It never chooses a specimen or calls a builder.
See the [measured comparison](../../../asset-packs/settlement/builders/site/README.md#forest-pressure-across-a-river-and-a-scree-field).

[Twin basins](p20-basin.test.ts) reuse the [indexed Nature census](nature-census.ts)
on [two lake surveys](p20-basin-input.ts). [Four-sided ground readings](p20-basin-edges.ts)
and the [Havok ring](p20-basin-ring.ts) distinguish retained materialization from
the separately versioned seam receiver. See [measurements and reproduction](../../../asset-packs/settlement/builders/site/README.md#two-lakes-and-signed-root-support).

[Branching hillside](p20-karst.test.ts) uses the [same Standard gateway](montane-author.ts)
with a [dry network and river basin](p20-karst-input.ts). Both received levels
must preserve [rock partitions](p20-karst-probe.ts); the native near survey must
support every walk and the return. See the [cold view and costs](../../../asset-packs/settlement/builders/site/README.md#branches-inside-a-standard-watershed).

[The gallery examples](gallery-examples.test.ts) exercise the ordinary installed player path for High country and Three hollows, cold recovery, four physical descents and the return to the same exterior stations.

[The portal projection test](portal-projection.test.ts) feeds the frame and mesh recovered from
a real World.Generate commit into the independent static-surface preflight. Reinterpreting
the same vertices under a foreign local frame fails. This is the CPU handoff, distinct from
the native contact and browser rendering tests.

[Named interior graph](p20-circulation.test.ts) fits two connected junctions from a directed tree without authored coordinates. Both recovered tiers must preserve named connections, service placements and actual storey access. A swapped branch, foreign operation, displaced stair or cycle cannot substitute for that graph.

The same [circulation tests](p20-circulation.test.ts) use the live structured editor to close a second route into a common landing. Both recovered tiers need continuous support and clearance on both returns, a separate stair and the requested furnished service floor. An archived 1.3 supplier must still refuse this circuit. A triangular loop cannot close and must leave the World untouched.

[Independent paths](p20-circulation.test.ts) cover two loops joined at a chamber, two joined along a shared span beyond a single stair, and an impossible three-way common neighbour demand. The checks derive both endpoint planes directly from every cold mesh, reject a missing sill or blocked return even when a detour survives, and prove the archived 1.4 reader does not accept the new connections. See [the network contract](../../../asset-packs/levels/site/README.md#connect-several-paths-without-prescribing-a-layout).

[Branching interior](p20-branching.test.ts) requests a four-way circulation pattern through structural constraints, furnishes the lower floor, cold-loads both geometry tiers and checks that a shifted crossing or lowered beam invalidates the proof.

[Capability registry and passage authoring](capability-registry.test.ts) exercise alternate axes, raw/form receipt equivalence, exact-lock discovery, unchanged historical terrain roots and refusal of ambiguous or unauthorized input. The menu never dispatches a scenario by preset name.

[Larger interior graphs](p20-circulation.test.ts) fit a 12-room floor with 17 links and an 11-room branched upper network with 14 links through the same ordinary Composer. Both recovered detail tiers require every portal, furniture support and intact circulation. A competing four-junction tree cannot fit and leaves the journal empty. See the [bounded station contract](../../../asset-packs/levels/site/README.md#fill-the-parcel-without-prescribing-room-positions).

[Portable preset tests](custom-presets.test.ts) round-trip two different installations without a browser, disk, model or World writer. They check fresh IDs, precise decimal tokens, a 128-bit seed, omitted and explicit seed/revision assertions, malformed files and independent catalog/scope authority.

[Schema-driven requirements](requirement-editor.test.ts) compares edited surface and passage constraints with independently authored form hashes, checks scoped catalog pagination and a renamed installation, and rejects bad operand fragments, dimensions and preference priorities.

[Graph operands](graph-editor.test.ts) add a named room tree to a live map, edit shared and private graphs, and re-export an identical portable preset under a fresh root. A retained catalog still edits undirected streets without admitting the new room predicate. Invalid endpoints, cycles, unsupported targets and attempts to overwrite another row's graph leave the original draft usable. Removing local advice does not change the recipe digest.

`roles.test.ts` exercises scoped entity discovery, creation, renaming, removal,
and atomic rejection of dangling references through the production gateway.

[Spatial sketch recovery](site-sketch.test.ts) reconstructs fields under a rebound command identity and rechecks complete intent hashes. Advanced preconditions, named obligations and soft preferences outside the basic form stay in the exact Director draft.

[Issued Site review](site-issued-review.test.ts) admits and commits an independent 43 × 43 typed survey, then reopens its exact linked volume without repeating the original admission. A no-edit body keeps the whole hash and World plan, while a real palette edit preserves the volume, scoped inventory and pin after cold recovery. Clones, foreign authors and wrong addresses must still admit independently.

[Large preview delta](site-preview-delta.test.ts) reuses the ordered shape census of a real Standard request for paint, invalidates it on scope order/size/pitch changes, and compares against an independent cold projection. A moved exclusion reports the existing conflicting pin and Undo restores the original result. Normal generation and cold recovery separately verify the exact paint, population counts and unchanged pin.

[Independent region populations](regional-populations.test.ts) runs two unequal-area density scopes through the normal installed gateway. Ordinary compact input produces the same request and committed plan as explicitly declaring both groups; changing only one polygon changes its member count. The old one-group intersection still refuses disjoint polygons. Invalid, duplicate or unavailable names and ambiguous shared pins or memberships fail at input, not after stock has been placed.

[Metric population bounds](director-precise-volume.test.ts) sends two independent mixed-scale requests through the ordinary Standard prompt and World generation. An off-grid volume and an unrelated aligned volume crossing the signed survey edge both retain their exact authored predicates. A local rectangle, named member and shared palette remain editable. The cold plan checks full containment for the two unexpanded populations and real autonomous feeder roads for four outer plots. A narrow, independently edited pin that violates a retained volume fails without changing the original checkpoint.

[Example deliveries](example-delivery.test.ts) feed every menu input through the portable codec, exact-lock discovery, command review, physical generation and a second idempotent delivery. Headless joinery uses the production geometry over the CPU fixture. The [browser suite](../../browser/player-examples.spec.ts) separately exercises the player, WebGL, worker and teardown lifetimes.

[Independent presentation discovery](pack-presentation.test.ts) builds an isolated player registry with a [pack-owned access survey](pack-presentation.fixture.ts). Its form reaches ordinary prompt admission and its projection reads the committed construction again on restore.

The [archived valley](reach-v1.json) is an actual previously downloadable
preset. The [two-edition walk](valley-example.test.ts) reopens each grant,
checks the one deliberate relationship change, removes the bridge station
from a fresh road graph, then walks a complete route and returns on
native support. The [registration tests](site-editions.test.ts) also exercise
signed districts, exact older readers and refusal of changed grammar.

[Walk entrances](course-entrances.test.ts) keeps an ordinary marker connection valid, observes the measured qualifier refuse it and checks a dormant service before and after a use. A distinct lighting subtype with real reserved access then passes the worker, native measurement and cold read. It does not extend the deployed catalog.

[Map attribution](live-field-map.test.ts) checks strict containment, partial overlaps, explicit overrides, independent hard courses, capacity diagnostics and custom structured field IDs without duplicating authority.

[Live fields](live-fields.test.ts) binds [an independent survey](live-field-input.ts) to the optional strata catalog. Manual form, compact input and Director review must recover the same request. A second isolated installation also measures an assigned bridge journey both before and after moving a child region. Translation responses are scripted; physical checks use the actual worker and native reader. No extra player grant is installed.

[Exact worker grants](course-deployment.test.ts) use the actual worker resolver for the earlier measured walk and the independent layered edition. The [survey](course-fields-input.ts) adds outer density, a single hand exception and an inherited road through the named deck. Replacing the source catalog and rehashing the recipe must not obtain a new native lease or change the recovered world.

[The hand-drawn valley](handmade-valley.test.ts) pairs [two original polygons](handmade-field.ts) with two independent samples, a variable group, a regional wooded patch, a named creek and a natural gallery in the public Standard edition. No positions, suppliers, channel path or deck station are supplied. The cold worker read is checked against the original corners, then each selected house needs a continuous native walk across the required deck, beneath the cave vault and back. Removing that channel station must disconnect every house. A separate control demonstrates why this is **not** a combined regional-default and gallery tool: Standard refuses a region field default, while Layered regions refuses this gallery request.

[Signed frontage authoring](signed-fields.test.ts) supplies an independently linked feeder
edition to the ordinary Composer. The exact reviewed revision and request hash publish one
atomic batch. An independent cold World fork retains the local owners and rebuilds the indexed
road seam and exterior lot through the real worker protocol. A namesake feeder and an older
edition cannot infer the missing outlet. One otherwise legal local road with its only eligible
side closed is a known refusal with no batch or terminal receipt, not a spent search budget.
This headless test exercises the World archive format, not browser IndexedDB or a live rezone.

[Mixed signed frontage](mixed-frontage.test.ts) sends identical plot bounds
for two dwelling and two shop obligations through the real Composer compiler and
detached Worker. It measures the unpaid red under the old grammar, independently
reconstructs the exact prior recipes, draw and native input bytes under the
new grammar, and reopens the fresh checked commitment cold. Wrong editions,
partial intersections, duplicate physical pads and a block too narrow for the
hard counts refuse without changing retained authority.

### A local exception in a public market

[The market form](market-input.ts) supplies a trading district instead of
positions or an explicit count. At 5.23 m per cell the L-shaped 340-cell gross
area and the requested density imply three merchants. One named shop counts
once, inherits the trading duties, must fit a second intersecting region and
can have its own architectural finish. The [comparison](market-contrast.test.ts)
drops just that finish on the same seed and journal address.

After checkpoint recovery, [independent checks](market-inspection.ts) count
the union of rotated lots, inspect each directed light assignment and read
the indexed vertex colours transferred by the worker. At seed 28753497 the
observed shop walls and trim were `#D4DCD0` and `#3E5384` with the exception,
versus `#E0C8A0` and `#785C42` without it. Both detail levels retained the warm
`#FFDF99` light lenses. These are material values, not screenshot pixels.
The tests do not require identical positions or orientations between solutions.

Three singly changed forms replace the merchant with an office, forbid its
shop type, or forbid all lighting. Each must fail assignment without a worker
request or a partial journal write. Run
`npm exec vitest run -- market-contrast --maxWorkers=1 --minWorkers=1`.

[Linked counted members](linked-populations.test.ts) exercise a reviewed exact density row and an already-authored membership. Ordinary Standard generation and cold replay witness two worktables, including the pinned member, and their separately checked seat relationships. A linked field edit keeps the exact clauses and original bindings; rebinding or dropping the member fails, and a conflicting pin cannot publish.

### Retained tabletop evidence

[The paired Player test](p20-joined-tabletop-player.test.ts) opens and reviews
the two portable input Worlds through the same ordinary request gateway. It
compares the published and usual cold **Continue** geometry. Opt in to the
reproducible [two-column plate](tabletop-plate.svg) from the repository root:

```sh
SCENURGY_WRITE_KETTLE_PLATE=1 npx vitest run tests/integration/player/p20-joined-tabletop-player.test.ts --minWorkers=1 --maxWorkers=1 --no-file-parallelism
```

The [test-only adapter](tabletop-plate.ts) verifies exact agreement between
the accepted and recovered triangle, normal and tint streams, keeping the
native Workbench and kettle in their original shared metric frame. It crops
the same real CPU projection for both details, not re-fitted geometry. The
bench is deliberately hidden only in an unpublished subject mask that chooses
the crop rectangle. The image uses the existing CPU card raster with fixed
studio light; it is not a browser/GPU capture and adds no runtime work.
