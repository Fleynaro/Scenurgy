# Logical World and journal

## Module map

- [Protocol and queries](access/README.md): Owns World command/read authorization and bounded query indexes. A request or observation is not itself a committed event.
- [Durable history and journal](history/README.md): Owns exact-revision transaction publication, deduplicated receipts, replay and pin checks. The same journal receives authorized proposals from any installed provider.
- [World state and transitions](state/README.md): Defines the event model, pure reducer, checked proposal representation and planar reservations. It does not own persisted browser archives or execute a generator.

[Packages](../README.md) · [Stage 1 T03](../../docs/STAGE_1_WORLD_GENERATOR_PLAN.md#9-implementation-order) · [Entity architecture](../../docs/WORLD_ENTITY_ECS_PLAN.md)

The initial [model](state/model.ts) distinguishes World head, entity identity, named subject, events and outcomes. [Persistent index](access/index-tree.ts) uses immutable AVL path copying rather than copying the complete entity map or history on every update. [Reducer](state/reducer.ts) creates an immutable logical projection with exact type and scoped subject lookup; tombstones preserve identity. It is renderer-independent and does not execute historical effects. This reducer alone is not a mutation authority: use the transaction boundary when implemented. Spatial completeness, relation/role indexes, durable storage and solver evidence remain pending.

[In-memory journal](history/journal.ts) captures a host grant and exact head at admission, prepares an immutable candidate and pure joined post-state outside commit, requires an independent trusted verifier, and atomically publishes the new projection, batch and outcome through one synchronous state-pointer swap. Exact revision/writer epoch/cancellation fences and hash-aware dedup prevent stale or repeated writes. [Transaction tests](../../tests/integration/world/transactions.test.ts) exercise competing named-subject genesis, lost replies, stale writers, cancel/commit ordering and rejected work. This slice supports genesis and destruction only; no spatial/physical verification, IndexedDB, worker branch tokens, transient-observation barrier or historical restore yet.

[Proposal decoder](state/proposal.ts) rejects unknown event fields, normalizes type sets and freezes detached data before reduction. Named genesis requires an explicit subject grant. [History replay](history/history.ts) rebuilds projection and dedup outcomes from paired integrity-verified prefixes. A receipt-only success advances the command cursor and preserves the World revision, event sequence and view. `WorldJournal.replay` imports the earlier event-only format with unknown historical normalizer pin. Use `WorldJournal.recover` for checkpoints with independent receipt tails. It compares both saved cursors and pins after replay. Recovery executes pure reducers without calling live verifiers or effects. Checkpoint integrity hashes, durable historical dependency retention and IndexedDB recovery remain pending.

The pure reducer and journal also accept typed `Relation.Add`/`Relation.Remove` events with explicit edge grants, live endpoints on addition and persistent forward/reverse indexes. A removal deletes only its immutable index paths; old read views retain the prior edge. Direct edge pages are factual lookups, not proof of complete generation scope. Inverse vocabulary resolution, relation signature constraints, closure/completeness records and public read authorization remain later work.

`Scope.Close` records trusted witness digests for one exact direct logical membership selector, with explicit host closure grants and the ordinary independent verifier. `WorldView.completeness` returns unknown or closed independently of pagination; empty pages alone cannot establish closure. Adding/removing an edge invalidates only affected outgoing/incoming selectors; old snapshots retain historical evidence. Destroyed scope owners report unknown. This does not establish spatial coverage, physical route validity, temporal facts, or protected future obligations. Those require the specialist and authority contracts in later tasks.

[Read-only query gateway](access/query.ts) captures one immutable head/view pair, validates the exact host visibility grant, catalog and revision, and reads entities, named subjects or direct relation membership. Pagination is bounded and cursor-fenced to the selector and revision; missing identities or unclosed membership stay unknown. No generation or mutation callback exists in the query path. [Query tests](../../tests/integration/world/query.test.ts) exercise scope isolation, empty unknown collections, closure, paging and no hidden writes. Historical/spatial queries and a common protocol dispatcher remain pending.

A host-controlled transient observation epoch is captured by every attempt, included in its verification fingerprint and checked after asynchronous verification and at commit. A relevant transient change invalidates in-flight work even at the same durable revision. This is a conservative fence only; simulation integration must call it at the actual effect barrier. No real pose, door sweep or physics witness is checked yet.

[World protocol](access/protocol.ts) dispatches discovery, read-only query and generation admission through one public JSON/TS entry. Generation is explicitly host-authorized and returns a pending immutable ticket bound to the current World, seed and catalog; no solver or physical receipt is fabricated. The journal still requires independent host grants and checked publication. Common generation execution and role binding verification remain pending.

For JSON generation, the dispatcher forwards the original wire text after selecting the operation. The contracts gateway uses its original numeric tokens to compare hard bounds and hash canonical units. The query integration fixture exercises a bound that native parsing alone would round onto the authority limit.

The generation ticket separates an optional client revision from its captured attempt head. An unchanged request with no explicit precondition can be rebound from a fresh head with the same command ID and hash. Explicit zero fails once the World advances. Both original proposals remain fenced by their exact base revision. The [R0/R1 fixture](../../tests/integration/world/query.test.ts) runs competing commands against the real writer and verifies a new proposal with a different binding.

The writer synchronously claims one active command ID with its canonical hash before issuing a dispatch handle. Matching active deliveries return progress and mismatching hashes fail before further work. A fresh attempt can replace retired or stale work under the same identity after authority is checked again. Retiring an attempt by handle preserves the identity for retry. Host-authorized terminal cancellation goes through `WorldProtocol.cancelGeneration` and the same writer barrier as publication. Cancellation first leaves a receipt with no events or bindings. Publication first returns the identical committed receipt. Matching public redelivery returns the recorded result. The [command observation](history/command-observation.ts) reports outcomes and counters without request IDs. Interrupted-claim recovery and storage-backed race durability remain open.

[Receipt tests](../../tests/integration/world/transactions.test.ts) create two checkpoints at one domain revision, then destroy the bound courier after the receipt-only revisit. Recovery validates the revisit against the live historical view at its cursor. Redelivery after destruction returns the old binding without running a new effect. A later proposal verified at the unchanged domain revision survives the intervening receipt.

`WorldJournal.fork` structurally shares the recovered prefix and issues a new timeline and writer epoch. The child starts at the parent's saved counters and retains original ancestor receipt IDs through the exact saved cursor. Trusted reconciliation can use `inheritedReceipt` with the original timeline. The mutable command entry rejects parent work and inherited IDs. Use `recoverFork` with the exact recovered parent and child-only suffixes. Page events after the parent's next sequence minus one and receipts after its command cursor when exporting that suffix. The in-memory fixture forks both saves at one revision and confirms that a child tail cannot recover against the other prefix.

An isolated `Catalog.Update` advances the active lock and exact World revision through the writer. The host grants the exact previous and successor digests, and its independent verifier checks the installed successor before publication. The maintenance batch and receipt retain the admitted lock, and recovery derives the successor head from the event. Already committed entity records and role bindings keep their identities. An outstanding attempt under the old lock cannot publish after the change. A host may still settle that claim through terminal cancellation, which preserves its original pin.

For public redelivery, construct `WorldProtocol` with the active catalog and supply verified older metadata through `historicalCatalogs`. The gateway checks current World, timeline and authority, normalizes with the matching receipt's admission version and catalog, and compares the canonical hash. Missing historical metadata or an unknown legacy normalization pin returns `PackageUnavailable`. A new request needs the active lock even while older metadata is loaded. The [lost-reply fixture](../../tests/integration/world/query.test.ts) removes an alias in the successor, retries the original JSON, and recovers both receipts and the active lock. Run `npm exec vitest run tests/integration/world/query.test.ts tests/integration/telemetry/otlp.test.ts` for the protocol and telemetry probes. Automatic artifact retention and migration of pinned recipes across incompatible pack releases remain later work.

### Planar reservations

`Reservation.Claim` protects an exclusive rectangular resource in a declared plane. The [projection](state/reservations.ts) checks host-approved owner, obligation, frame and bounds through the writer, then checks existing and same-batch claims in the accepted post-state. It stores the original verified revision, catalog and constructive witness digest. An authorized claim may publish with the facade that owns it. Its immutable frame index narrows the lower-X search using the widest known same-frame interval and stops at the proposed upper bound. A wide earlier interval may enlarge the scan, so pair visits are bounded and an exhausted comparison cannot certify availability. Geometry in a different frame needs a trusted projection before comparison. Shared boundaries are permitted and positive-area overlap is rejected.

`WorldView.reservation` returns historical claim evidence by exact stable ID to a trusted caller. Paired recovery rebuilds protection without rechecking live geometry. The [reservation schedule](../../tests/integration/world/reservations.test.ts) independently measures the accepted layout, confirms that an incompatible claim fails after recovery, and checks authorization and historical stamps. Run `npm exec vitest run tests/integration/world/reservations.test.ts tests/integration/telemetry/otlp.test.ts` to reproduce. The planar contract covers writes explicitly represented as claims or their uses. Release/replacement and IndexedDB transactions are not covered.

`Reservation.Use` is an opt-in publication link, not a new builder or a
release. The host grants one exact asset owner, pinned recipe, scope and
bounded set of live prior claims with their common witness. The same
atomic proposal must bind the actual initial construction to that owner
in the same frame. A trusted F11 verifier still measures the geometry,
physical support, applicable environmental constraints and complete
occupancy. The World conservatively checks the asset's transformed
envelope and exact rectangle coverage by the exclusive claim union;
it cannot establish native support or pavement topology itself.
Neither a new same-batch claim nor an expired or foreign witness can
authorize the use.

The immutable use index rejects overlapping realizations and never
releases the original enclosure. Only the exact bounded footprint is
bound to the new asset. Untaken portions retain the original claim,
and ordinary `Asset.Bind` callers do not automatically inherit the
new authority or consult the use index. Recovery preserves the link by
asset ID, with the same revision and recipe; it never reruns a builder
or treats repeated delivery as another realization.

The [native Routes integration](../../tests/integration/spatial/native-connect-world.test.ts)
links one real **local** connector between two retained dry pavement
terminals, covering a subarea held by two claims. It independently
rebuilds actual visible and collision streams and exercises an unlevel
source, a different claim, a too-small footprint, missing authority
and binding, repeat/stale delivery and cold recovery. This test-only
host does not activate a recipient for this event in Standard or adopt
new far regional routes.

[`Asset.Bind`](history/asset-binding.ts) records the initial frame and pose and the full asset recipe under a live owner. Host authority names the exact owner, frame, provider and package. The writer checks the historical catalog, decodes and folds the proposed events into an isolated post-state, and recomputes each recipe address before running the independent verifier. The verifier reads `candidate.after.asset(owner)` and checks the actual planned placement and required evidence. Only the existing serialized, revision-fenced barrier can publish the binding with the owner and receipt. Scope and index validation are traced with aggregate binding counts.

The common recipe envelope retains all canonical provider-specific fields and excludes runtime handles and typed geometry buffers. `WorldView.asset` gives trusted callers the accepted initial binding, including historical lookup on a tombstone. Restore expects an integrity-verified event prefix and reconstructs the binding through pure reduction. Rematerialization uses the pinned provider and catalog with the SDK's construction validation. Older batches without an asset event still replay. [The chair integration case](../../tests/integration/assets/chair.test.ts) checks joint publication, a modified native field, out-of-scope and replacement attempts, paired replay and rebuilding with a fresh provider. Production coordinator admission, browser storage, migration and durable artifact retention remain pending.

### Small root-timeline checkpoint capture

`captureRootCheckpoint()` takes both prefixes without yielding and refuses a fork, more than 100 terminal receipts, or an unresolved command (including a retired attempt that can still be retried). The host must also establish a safe simulation barrier. Capturing a read view alone cannot prove quiescence. The [checkpoint regressions](../../tests/integration/world/root-checkpoint.test.ts) compare two receipt prefixes at one revision and reject truncation. The [client archive](../../apps/client/world/root-checkpoint-store.ts) persists completed captures. To authorize a larger history explicitly, pass a safe nonnegative receipt budget to `captureRootCheckpoint`. For example, `captureRootCheckpoint(214)` captures up to 214 receipts and all corresponding batches under the same writer barrier. Both indexes retain their distinct cursors. This snapshot grant does not change the 100-row public query pages, site-specific recovery budgets, unresolved claim fence or fork rules. Reserve memory and run large archive work off the player thread.
