# Integration tests

## Suite map

- [Asset packs and runtime](assets/README.md): Independent mesh, registry, light-map and authored asset checks.
- [Two-bank crossing](crossing/README.md): The bridge edition through World.Generate, exact ground and water readback, and actual native capsule sweeps.
- [Shared generation and solver](generation/README.md): Cross-package catalog/rule, role binding, coordinator, capability dispatch, canonical evidence and publication fences.
- [Two-storey hall](hall/README.md): Geometry proofs for apron, shell, stair and route; typed World generation, cold replay and independent native contact.
- [Terrain, hydrology and vegetation](nature/README.md): Actual terrain tile windows, elevation and water surfaces, deterministic distribution and scenery correctness.
- [Optical reference](perception/README.md): Bounded, ordered static surface queries, aperture and unknown coverage.
- [Native physics queries](physics/README.md): Shared Havok construction and query fixtures.
- [Release preflight](release/README.md): Candidate identity, suite-qualified assertion coverage and fail-closed external evidence checks.
- [River site, cottage and parcels](settlement/README.md): Ground survey, frontage, paving, geometry readback and atomic river/named-cottage proofs.
- [General physical access](spatial/README.md): single-cell dry support, verifiable spans, clipped water clearance and independent material/contact evidence.
- [Telemetry and deterministic replay](telemetry/README.md): OTLP and trace boundaries plus the recorded echo-evidence replay cases.
- [World state and checkpoints](world/README.md): Cross-layer tests for transaction authority, read queries, spatial reservations and cold browser checkpoint data.

[Tests](../README.md) · [Telemetry](../../packages/telemetry/README.md)

[Trace test](telemetry/trace.test.ts) checks actual OpenTelemetry provider correlation with a serialized parent. Run npm run test:integration. The real worker boundary is tested in Playwright, not simulated here.

[OTLP cases](telemetry/otlp.test.ts) use an ephemeral loopback HTTP receiver to validate official SDK trace, log and metric bodies and ensure HTTP 400 responses do not prevent subsequent operations. No production telemetry server or Docker is required for these cases.

[Transaction tests](world/transactions.test.ts) cover in-memory same-revision named-subject races, duplicate replies, hash conflicts, writer fencing, cancellation and independent verifier refusal. They are initial G11 prerequisites, not full physical/IndexedDB acceptance.

[Role binding and logical sessions](generation/role-binding.test.ts) exercise admitted role identity relations against a committed World and compare every small pinned assignment with a direct equality and inequality oracle. Negative controls cover an extension evaluator, property operands, an incomplete candidate scope, and rule budget exhaustion across rejected branches and scheduler yields. The same fixture checks open versus closed membership, authored effect IDs in refutations, and equal soft scores across seeds and slice sizes. The [OTLP fixture](telemetry/otlp.test.ts) checks solver attributes and explicit dispatch parentage on real SDK wire bodies.

Logical cancellation tests retire attempts before work, after a yield and during trusted callbacks. They check that pending policy and provisional objective scores cannot obscure cancellation. The loopback OTLP case also verifies that cancellation reaches the SDK as its own terminal outcome.

The [specialist graph OTLP case](telemetry/otlp.test.ts) covers a successful cyclic plan and a missing producer under the same parent trace. It verifies aggregate graph attributes and the absence of job keys from the wire payload.

The [first-genesis role fixture](generation/role-binding.test.ts) exercises the actual public lookup and admission against an empty World. Both authorized named reservations bind to one identity and publish one event through the in-memory journal. Distinctness over the named roles fails without a World mutation. Two anonymous roles requesting the same design can choose separate IDs.

The same suite serializes bounded role reads and runs the real logical session against the detached copy. It checks tombstones, explicitly missing keys, unrelated World records, a writer fence change and a compatible receipt-only advance. The browser transport is a separate integration.

The [revision-policy fixture](world/query.test.ts) checks omitted and explicit-zero preconditions on real generation tickets. It prepares two proposals at R0, advances to R1 with a third command, rejects both stale certificates and publishes a fresh binding only for the unchanged omitted-revision command.

[Claim schedules](world/transactions.test.ts) redeliver while a verifier is suspended, test a conflicting active payload, replay the committed receipt, and verify attempt retirement and the bounded claim budget. The [OTLP fixture](telemetry/otlp.test.ts) verifies the actual claim signal and outcome classifications.

The paired-replay schedule in [transaction tests](world/transactions.test.ts) saves an existing-subject receipt at the same World revision, destroys the subject after saving and confirms that reopening returns the old receipt alongside the current tombstone. It rejects missing and reordered command prefixes.

The same schedule forks both saved prefixes, rejects late parent attempts in the child, and recovers a child-only tail against its exact parent. Substituting the other parent is rejected even though both have the same domain revision.

The command-cancellation schedule retires a checked result and a suspended retry for the same command, then exercises publication winning in the reverse order. It checks hash conflicts and both terminal outcomes after checkpoint recovery. The [protocol case](world/query.test.ts) verifies permission and public historical redelivery.

[Commitment coverage](generation/commitment.test.ts) admits a JSON request through the catalog gateway. It checks that a required route promotes its crossing, an independent cave may remain pending with permission, and a promised room needs a constructive envelope witness. Cyclic reads, incomplete specialist evidence, revoked authorization and work caps have separate controls. The fixture supplies checked-candidate evidence for policy testing. The regional providers and physical witness generation will have their own fixtures.

[Reservation recovery](world/reservations.test.ts) verifies actual rectangular allocations in the joined journal projection, keeps the claim unpublished until its owner commits, and rejects subsequent overlap after rebuilding the writer. It checks failure for missing host authority and a forged acceptance revision. [OTLP coverage](telemetry/otlp.test.ts) checks the reservation comparison span and its aggregate count on the exporter wire. The schedule uses in-memory paired prefixes.

[Catalog rule effects](generation/catalog-rules.test.ts) ground a pinned program over committed membership closure. A scoped replacement survives one branch rollback and leaves the other seat and original support invariant governed by the catalog. Aliased replacements intersect. Missing programs and exhausted replacement checks produce unresolved outcomes. Provider property values are explicit fixture observations supplied through the read port.

[Asset registry execution](assets/asset-registry.test.ts) checks subtype and setting eligibility, cold discovery without factory calls, an exact pinned build across registry reopen, altered provider-specific recipe fields and cancellation of a suspended prepare. The fixture declares intentionally empty render geometry for exercising the operation boundary.

[Joinery chair construction](assets/chair.test.ts) loads the real pack manifest by digest and executes the linked provider. Independent probes read the emitted convex stock to measure floor contact, parent-relative transforms and overlap at each declared join. The two forms retain their identities and match their prepared recipe across near/far builds. See the [provider guide](../../asset-packs/interior/builders/chair/README.md) for scope and replay.

The [chair asset fixture](assets/chair.test.ts) publishes a real provider recipe with its owner and checks an independently measured floor contact in the proposed post-state. It verifies out-of-scope, tampered and repeated writes, then reconstructs the same far geometry from paired World history and a fresh registry. Run `npm exec vitest run tests/integration/assets/chair.test.ts`. This uses the in-memory writer and CPU buffers.

[Generation coordinator schedules](generation/generation-coordinator.test.ts) run unchanged public requests through real writer attempts with explicit promise barriers. They exercise active redelivery, stale retries under implicit versus exact revisions, terminal receipts and the cancellation race.

The [static chair placement cases](assets/chair.test.ts) compare transformed emitted bounds to an independent axis permutation, and check required floor ports, a forged port, the full triangle crossing a tiny floor and the distant non-crossing control. The same probe also checks the recipe read from the journal's proposed post-state.

The [view demand race fixture](assets/asset-view.test.ts) uses the [shared real chair registry and manifests](assets/chair-fixture.ts) with the production materialization codec and worker operation. A controlled transport holds an already generated representation until after an entity delta, writer change or receipt-only publication. Late stale geometry is discarded. Receipt-only order still permits the exact 168-triangle representation.

[Joinery table checks](assets/table.test.ts) independently measure actual top geometry, grounded stock and finite clear access for two recipes. They probe dimensional and budget boundaries and verify that an additive furniture catalog can still load the retained exact chair manifest.

[Static GLB import](assets/static-glb.test.ts) checks actual authored typed arrays against an independent axis mapping. It distinguishes missing byte identity, a validly re-pinned but misplaced part, malformed binary bounds, invalid triangle indices and budget exhaustion.

[Kestrel verification](assets/kestrel.test.ts) checks actual original Atlas bytes through the registry. It measures the hull envelope, all ground contacts, the docking port on its authored surface and the coarse shape across corresponding meshes. It rejects an unrelated setting, a different design and a substituted resource.

[Solid primitive activation](physics/primitive-physics.test.ts) installs the real chair provider's collision recipe into the pinned Havok WASM backend. A renderer-free ray pair checks the assigned seat height and open under-seat space at a translated instance; a second fixture checks capsule dimensions in nested rotated frames. Rejected activation and repeated release must leave no body along the probe ray. Run `npx vitest run tests/integration/physics/primitive-physics.test.ts`; this uses real native collision queries, not a fabricated renderer or a full streaming-readiness certificate.

[Terrain collision](nature/terrain-physics.test.ts) checks the exact STC1 byte contract and injects malformed **correctly re-pinned** data, so a valid digest alone cannot pass. The actual Havok WASM backend must preserve a triangular hole, support a falling sphere, place both sides of a mixed-detail relief seam within the fixture's two-millimetre vertical tolerance, reject late installation and never turn missing coverage into a certified miss. The headless engine is used for rendering only; contacts and rays use native Havok shapes. Run `npx vitest run tests/integration/nature/terrain-physics.test.ts` with the locked dependencies.

[Vegetation distribution](nature/vegetation-distribution.test.ts) checks negative/remote cells, explicit finalized-ground reads and two-tile raw-priority competition against independent fixed vectors.

[Relief-backed vegetation ground](nature/vegetation-ground.test.ts) compares actual emitted terrain vertices and normals with accepted anchors, and independently checks trunk-disc exclusion, tangency and bounded context.

[Upright capsule sweeps](physics/capsule-sweep.test.ts) run against the pinned Havok WASM. A one-metre doorway passes a centred actor, catches its offset shoulder even when a ray fits, and becomes blocked when a real panel is installed. The fixture measures the independently predicted contact fraction and verifies overlap-at-start, insufficient envelope coverage, stale epochs, missing ownership and disposal.

[Parcel siting](settlement/parcel-site.test.ts) checks complete indexed terrain cells, exact Euclidean clearance, every frontage direction, stale evidence and whole-footprint relief against independent geometry oracles.

[Surveyed river reaches](nature/river-reach.test.ts) probe the actual terrain and transferred water triangles with independent vertical rays in both orientations and far signed frames. Mutated indices, levels, collar and shoreline heights cannot release the water footprint; the verified positive fixture transports that rectangle into a dry approach search.

[Ground approach planning](settlement/ground-approach.test.ts) independently measures a returned full-width road detour, checks grade thresholds, and compares outcomes against exhaustive simple-path enumeration on small, partially surveyed grids.

[Tree lease tests](nature/tree-lease.test.ts) inspect actual Babylon thin-instance matrices, scale, sparse half-open ownership, bounded allocation, stale pins, empty tiles and idempotent release. NullEngine bookkeeping is not GPU or physical-device evidence.

[Static generation publication fences](generation/publication-fence-fixture.ts) hold a real checked candidate after verification and before publication. A competing **public** request takes the same finite identities; explicit revision and implicit retry follow different paths, neither of which may add a losing batch. An abandoned delivery is retried while its old certificate is withheld; the winning paired prefix must recover and redeliver without starting another attempt. A separate negative case injects a valid-looking but wrong design into the detached event proposal and confirms the real verifier rejected it. The [one-role terrain entry](generation/terrain-publication-fences.test.ts) runs these cases without a synthetic writer, no-op verifier or direct Genesis. These are in-memory static generation guarantees, not physical or render-readiness tests.

The [four-role publication suite](settlement/river-site-publication-fences.test.ts) runs those same schedules through the real river-site entry. Detached, still-well-typed proposal mutations distinguish generic grant/lock checks from the F11 geometry verifier: reordered bindings, omitted edges, a substituted witness or a one-millimetre footprint shrink must all leave every index and both journal prefixes unchanged. The [readback fault fixture](settlement/river-site-proof-fixture.ts) changes native triangles only **after** genuine planning, retaining the seed and sampler pin. A duplicated parcel triangle, a depressed pavement shoulder missed by every centreline station, and a sill inside the watercourse test actual geometry rather than optimistic labels. Sparse worker reports, stale catalog, incorrect units and a foreign frame are also refused. Run `npx vitest run tests/integration/settlement/river-site-publication-fences.test.ts`.

[Cold river-site surface probes](settlement/river-site-cold-surface.test.ts) first issue actual `World.Generate` requests requiring 8 m and 24 m setbacks, reopen paired event/receipt history, then read the accepted native meshes. The [independent oracle](settlement/river-site-surface-oracle.ts) clips every indexed terrain/water triangle against each full-width swept road rectangle. It checks continuous, exact zero-grade support including the start cap, absence of even zero-area wet contact, and the actual river-specific setback against the recovered parcel. The old terrace-edge departure is a negative control: its otherwise level centreline hides over 70 cm of unsupported pavement. Both reconstructions also query all three semantic links by their committed identities. [Oracle controls](settlement/river-site-surface-oracle.test.ts) give an analytic sloping plane, edge-only tangency and a disjoint rectangle. These CPU fixtures establish static geometry, not a renderer, a navigable road collider or an arbitrary settlement layout.

[Cold cottage oracle](settlement/river-house-oracle.test.ts) runs the five-role edition through the real gateway, F11 writer and a separately recovered World. Both river-setback choices must return the awarded plot, approach and **house**, with all five relation reads and one compound reservation. A caller can omit design IDs and rename every role. [Contact probes](settlement/river-house-contact-oracle.ts) clip the final visible **and** collision triangles against the doorway volume and its surrounding frame. Real Havok WASM, with graphics only replaced by NullEngine, must pass a 0.35 m radius (including margin), 1.80 m high capsule from the road end inside the cottage; either offset shoulder collides even though a centre ray misses. The registered shell floor supports the interior, and the actual connector faces sit on surveyed, dry terrain. Boundary checks, verifier-only narrowed jambs, pessimistic worker data, a failing trace exporter, cancellation, concurrency and cross-edition restore distinguish static geometry from a false ledger success. Run `npx vitest run tests/integration/settlement/river-house-oracle.test.ts`. This fixture neither installs a playable character nor proves town-wide routing or runtime streaming readiness.

[Native hall access](hall/hall-native.test.ts) recovers a public `World.Generate` receipt, installs
the actual shell, apron and stair contact buffers in pinned Havok WASM, and continuously sweeps
the declared capsule up and down all sixteen measured steps. Multiple native support rays read
tread centres, edges and the upper-floor seam. Removing one physical tread must leave a
measurable support gap; a deliberately inserted slab cap must block the same climb with exact
body attribution. This checks a frozen chamber, not a player controller.

[Installed layout dispatch](generation/installed-layouts.test.ts) sends ordinary `World.Generate` commands to independent installed editions, then uses exact schedules to exercise caller mutation, forged pins, unavailable factories, cancellation, and a real F11 catalog update during opening. A recipe remains responsible for independent physical verification.

[Native two-bank crossing](crossing/crossing-native.test.ts) submits the five-role request through
`World.Generate`, discards the original journal, and reconstructs the actual terrain triangles
and both street and bridge contact buffers from a durable prefix. A [shared Havok chamber](physics/native-contact-chamber.ts)
casts a 0.35 m radius, 1.80 m high capsule along three lanes, 34 m each way, without restarting
at either seam. [Independent native probes](crossing/crossing-native-route.ts) measure the finished height,
dry banks, both footing undersides, real bed and 705 support samples. Offset travellers must hit
each real guard despite unobstructed centre rays. Two [isolated fault controls](crossing/crossing-native-damage.ts)
leave render buffers intact: splitting the deck makes support disappear where a horizontal sweep
still passes; sealing the east joint must obstruct both directions with the cap's actual body ID.
Run `npx vitest run tests/integration/{crossing,hall}-native.test.ts` (or give the two paths
separately). This is a frozen, bounded reference chamber, not a character controller, structural
engineering proof, dynamic bridge closure or river-town-wide routing certificate.

[Player request authority](player/README.md) exercises form and raw JSON against one generation contract.

The [motion catalog regression](motion-catalog.test.ts) renders poses numerically through SDK transforms, verifies event-specific expectations and independently checks an unseen composition on a renamed rig. Run `npx vitest run motion-catalog`. The [visual evidence](../../asset-packs/animations/previews/README.md) uses the same provider through Babylon.
