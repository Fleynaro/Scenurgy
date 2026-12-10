# E2E-001 — The sealed dispatch across the river city

> **Kind:** End-to-end architectural thought experiment; future executable integration/browser specification.
> **Date:** 2026-12-10.
> **Reviewed baseline:** [b70c82a](https://github.com/Fleynaro/Scenurgy/commit/b70c82a015386c4157d4f4099c0428bf01bb7aec).
> **Verdict:** Expressible with the current design, conditional on implementing its contracts; one cross-subsystem operational gap and several previously tracked risks remain. **No engine code, runtime test, screenshot or benchmark has been executed.**

## 1. Purpose and test boundaries

Exercise the actual director → validated semantic IR → rule resolution → generation coordinator → independent providers → spatial plan → parallel chunk preparation → authoritative World → runtime activation → actions/choices/cameras → feedback → adaptation → save/restore loop. Test a story rather than individual algorithms in isolation. The scenario must not require a courier, bridge or city special case in engine core.

Read the normative [engine plan](../IMPLEMENTATION_PLAN.md), [semantic plan](../SEMANTIC_LAYER_PLAN.md), [entity/ECS plan](../WORLD_ENTITY_ECS_PLAN.md), [builder plan](../BUILDER_ARCHITECTURE_PLAN.md), [spatial plan](../SPATIAL_LAYOUT_PLAN.md) and [ADR 0001](../adr/0001-narrative-execution-and-continuity.md). The [semantic](../SEMANTIC_LAYER_STRESS_TESTS.md) and [narrative](../NARRATIVE_DIRECTOR_STRESS_TESTS.md) suites are complementary focused counterexamples; the [central register](../PROJECT_ISSUES.md) owns issue statuses. This document is not a new normative API or ADR.

All names, JSON fields, rule combinators, event names and IDs below are illustrative shorthand for proposed validated schemas, not implemented endpoints. Every predicate and capability must be registered, including its parameter types, units, realization/evidence and execution contract. A missing implementation must return a classified error. Use a scripted director and tiny finite fixture catalog first; a live LLM, realistic city, procedural human and advanced vehicle physics are unnecessary to prove the contract. An eventual real-browser test must use actual registered navigation/collision, mechanics and render readiness, not mock success flags.

## 2. Story and initial fixture

A courier named Mara receives a sealed dispatch from the keeper of an east-bank inn. The dispatch is needed at a west-bank signal tower. The director wants a short tracking shot, a conversation and a player choice: deliver the message unopened or inspect it. Midway through the journey a storm closes the only guaranteed pedestrian crossing. The director receives the actual failure, chooses a ferry alternative if one can be proved and authorized, and finishes the delivery. The camera cuts from the river to the tower. We save, reload and revisit the inn.

The director wants a late-medieval river city, with an unusual antique/futuristic chair in the inn (a deliberate fictional style blend), not a fixed catalog of prefabricated scenes. The chair must still support a seated adult. Exact chair placement, district streets and background population are delegated to the engine. No automatic conspiracy, weather progression, NPC delivery, ferry departure or plot effects are permitted: every plot-relevant action is director-authorized.

Fixture assumptions (not production targets):

| Input | Value |
| --- | --- |
| World | New timeline T1; seed 41017; revision 0; no prior city facts; ordinary genesis explicitly authorized |
| Coordinates | Local surface frame, metres, Y up; X increases east, Z increases north; provider conventions validated; no entire planet mesh |
| Bounded planning scope | X in [-128,128], Z in [-96,96]; finite vertical ranges declared for each provider |
| Chunk partition | 64 m half-open cells using floor division, including negative X/Z; chunks are not entities |
| River | North–south flow towards south; channel X=-8..8; fixture water surface Y=0; bank landings Y=2 |
| Initial guaranteed route | Inn entrance near (48,2,16), public road to fixed bridge crossing at Z=16, tower entrance near (-48,2,16) |
| Bridge | Deck spans X=-14..14 at Z=16; extends across chunks X=-1 and X=0, one canonical feature/owner; actual clearance, grade, supports and navigation checked |
| Ferry candidate | Optional, not promised: dock envelopes near (+12,2,-32) and (-12,2,-32), compatible water path; no vessel committed initially |
| Provider catalog | Pinned fixture versions/hashes of terrain/hydrology, district/road, bridge, building/interior, door, furniture, character/clothing, dispatch/container, mechanic and camera packs; optional dock/boat pack |
| Budgets | Illustrative harness limits: 2 workers, 32 candidate branches per bounded solve, 2 stale retries plus one 250 ms virtual-clock-authorized safe window, 2 alternative story proposals per beat; residency admits only required inn/approach initially |
| Time | World ticks, not wall time, for effects and chronology; monotonic wall/virtual time for deadlines; deterministic test scheduler and seed derivation |
| Final acceptance | Exactly one dispatch identity, one completed transfer to intended tower keeper, no unauthorized disclosure, no teleport, no committed history rewrite; blocked branch is a valid explicit outcome |

The numeric fixture is a coarse witness candidate, not a claim of collision-free geometry. The test provider must actually validate clearances, routes and contact poses; tolerances are pinned to its contract. The alternative route is deliberately not assumed feasible. In failure runs the fixture removes the ferry provider, changes water clearance or reduces budgets.

## 3. Director discovery and opening intent

The LLM is an author/controller, not a builder or direct World writer. A director server first discovers vocabulary, operations, capability/mechanic contracts and provider support; queries the relevant bounded World scope, completeness and revision; determines whether to reuse or create. For a new World it may authorize a minimal frame ancestry required by terrain, not generate continents or unrelated districts.

Discovery response should distinguish an unknown type, a known capability with no provider, a supported but not yet realized capability, and a currently executable action on a specific entity. Example discovered vocabulary: City, River, Inn, Tower, Road, Bridge, Person, Dispatch, Container, Seat; open/close, walk, sit, talk, transfer, read, cross, board and operate ferry if installed. Query supported schemas rather than inventing strings. Names below are fixture-local.

The director persists decision D1 and its outbox before dispatch (N05). One possible opening request, with envelopes/units and genesis policies represented by the fixture:

```json
{
  "operation": "World.EnsureScene",
  "version": 1,
  "timeline": "T1",
  "commandId": "D1:0",
  "expectedRevision": 0,
  "scene": "courier-opening",
  "attempt": 1,
  "scope": "river-region-fixture",
  "entities": [
    {"id":"city","type":"demo:City","reuse":"bind-compatible","allowCreate":true},
    {"id":"river","type":"demo:River","reuse":"bind-compatible","allowCreate":true},
    {"id":"inn","type":"demo:Inn","reuse":"bind-compatible","allowCreate":true},
    {"id":"tower","type":"demo:SignalTower","reuse":"bind-compatible","allowCreate":true},
    {"id":"bridge","type":"demo:Bridge","reuse":"bind-compatible","allowCreate":true},
    {"id":"hero","type":"core:Person","reuse":"new"},
    {"id":"innkeeper","type":"core:Person","reuse":"new"},
    {"id":"recipient","type":"core:Person","reuse":"new"},
    {"id":"dispatch","type":"demo:SealedDispatch","reuse":"new"},
    {"id":"chair","type":"core:Seat","reuse":"bind-compatible","allowCreate":true}
  ],
  "require": [
    {"op":"inside","args":[{"ref":"inn"},{"ref":"city"}]},
    {"op":"inside","args":[{"ref":"tower"},{"ref":"city"}]},
    {"op":"eastOf","args":[{"ref":"inn"},{"ref":"river"}]},
    {"op":"westOf","args":[{"ref":"tower"},{"ref":"river"}]},
    {"op":"crosses","args":[{"ref":"bridge"},{"ref":"river"}]},
    {"op":"connectedPathVia","args":[{"ref":"inn"},{"ref":"tower"},{"ref":"bridge"},"walk"]},
    {"op":"inside","args":[{"ref":"hero"},{"ref":"inn"}]},
    {"op":"inside","args":[{"ref":"innkeeper"},{"ref":"inn"}]},
    {"op":"inside","args":[{"ref":"recipient"},{"ref":"tower"}]},
    {"op":"allDifferent","args":[{"ref":"hero"},{"ref":"innkeeper"},{"ref":"recipient"}]},
    {"op":"inside","args":[{"ref":"chair"},{"ref":"inn"}]},
    {"op":"supportsCapability","args":[{"ref":"chair"},"core:sit"]},
    {"op":"initialHolder","args":[{"ref":"dispatch"},{"ref":"innkeeper"}]},
    {"op":"initialSealed","args":[{"ref":"dispatch"},true]}
  ],
  "prefer": [
    {"op":"style","target":{"ref":"city"},"value":"late-medieval","weight":1},
    {"op":"styleBlend","target":{"ref":"chair"},"value":{"gothic":0.6,"futuristic":0.4},"weight":1}
  ],
  "spatialGuides": {"frame":"region-surface","guide":"river-fixture-v1"},
  "genesisPolicy":"fixture-initial-state-only",
  "commitment": {
    "verifyNow":["opening-inn-layout","initial-holder","chair-contact","bridge-route-geometry"],
    "reserveWithWitness":["tower-access-and-recipient","continuation-to-tower"],
    "allowPending":["optional-ferry"],
    "allowUnrequestedPartial":false
  },
  "activation": {
    "focus":{"ref":"hero"},
    "requiredScope":"inn-and-immediate-approach",
    "setup":[{"id":"sit","capability":"core:sit","actor":{"ref":"hero"},"target":{"ref":"chair"}}],
    "entryBarrier":["inn.ready","hero.ready","innkeeper.ready","sit.succeeded","camera.ready"]
  },
  "failurePolicy":"preserve-committed-facts-and-report",
  "budget":"fixture-bounded-v1"
}
```

The guide resolves to typed sparse shapes/field samples and topology data in the same IR: river strip/path, east/west district envelopes and crossing envelope; not a second pixel-rule language. Direction and road/dock connectivity must be expressed in a named common frame, and every guide indicates hard envelope versus preference. Style weights are illustrative named provider-compatible inputs, not a universal profile vector, not proof of visual style or permission for incompatible technology. Seat support and sealed state are hard; aesthetic weights can yield reported unmet preferences. The dispatch holder and seal are authorized initial state of a new object, not future action results. The hidden content is a committed initial fact (e.g. message text and designated recipient) accessible only to appropriate query audiences; the courier does not know it. A narrative wish to deliver later is not an already true delivered relation.

Before accepting D1: validate roles, finite scope, genesis/refinement authority, namespaces, types, units, quantifier completeness, initial state permissions, command hash and timeline/writer authority. No arbitrary JS in director payload. Repeating the exact command coalesces or returns its durable outcome; different payload under the same ID is rejected.

## 4. Semantic expansion, context and joint search

The typed graph uses Entity, Constraint and Rule; roles are scoped typed reference variables, not published instances. Rules are trusted registered typed authoring helpers over the same canonical IR. Examples (pseudocode):

```ts
rule("demo:inn-layout", match(Inn), inn => [
  ensure(inn.hall, Room), inside(inn.hall, inn),
  ensure(inn.entrance, Door), accessible(inn.entrance),
  ensure(inn.counter, Counter), inside(inn.counter, inn.hall),
  ensureMany(inn.seats, Seat, range(2, 6)),
  forAll(inn.seats, seat => inside(seat, inn.hall))
]);
rule("core:usable-seat", match(Seat), seat => [
  requirePart(seat, "seat"), supportsCapability(seat, Sit),
  requireContactAndClearance(seat, "seat"),
  preferFacingNearbyTable(seat)
]);
rule("demo:public-crossing", match(Bridge), b => [
  ensure(b.eastApproach, RoadPort), ensure(b.westApproach, RoadPort),
  compatiblePorts(b.eastApproach, b.westApproach, "walk"),
  requireTraversableDeck(b)
]);
rule("demo:tower-access", match(SignalTower), t => [
  ensure(t.entrance, Door), ensure(t.receivingRoom, Room),
  accessible(t.entrance), connectedPath(t.entrance, t.receivingRoom)
]);
```

- Rule-derived chair roles and the explicit chair may unify when policies permit; the hero's assigned seat has capacity one and no other occupant. Other seat slots are distinct as required. Repeated rule firing adds support, not another chair (F03). An independently required seat survives rollback of a failed family (F04).
- City culture informs building and furniture defaults; the explicit chair-local style preference competes according to normal precedence. A compatible chair builder maps named style features to geometry, not to a claimed semantic label. Chair design is intrinsic after commitment; walking it to a different district does not restyle it (F02).
- Use joint alternatives rather than choose each provider independently. Finite fixture: table surface height 0.76 m; declared chair fit interval 0.41..0.51 m. Candidate chair A has 0.56 m seat, B has 0.46 m. If the selected seat is used at that table and the fixture's fit constraint is mandatory, reject A and retain B; do not make a universal human ergonomic law. The interior solver may reject B's footprint near a door and request another valid position or alternative. An exhaustive tiny catalog oracle checks the allowed assignments.
- Inn, bridge and tower roles bind only inside their authorized scope. Unknown/ungenerated districts are not empty. Current committed facts are read-only, future deliveries are temporal goals, and provisional choices may be backtracked. Rule guards carry provenance and branch support; obsolete proposals cannot publish.
- The recipient is a durable identity at the promised abstraction, even if no ECS row, skeleton or GPU resource exists yet. No independent NPC in the tower builder. Clothing is a compatible character/clothing provider choice, not a new subclass per style.

The coordinator narrows domains, selects provider candidates via manifests and typed bindings, prepares immutable descriptors and asks specialists to resolve owned variables. Specialist results distinguish witness, proven cut under assumptions, rejected exact assignment and unknown. A heuristic no-fit is not Unsatisfiable. Failed branches release provisional buffers/reservations; only stable committed IDs leave the session.

## 5. Spatial planning, builders and actual generation

```mermaid
flowchart TD
    D[Persisted director intent] --> S[Semantic role and constraint resolution]
    S <--> G[GenerationCoordinator]
    G <--> R[Regional field and topology provider]
    G <--> H[Terrain and hydrology providers]
    G <--> L[District, road and bridge providers]
    G <--> I[Building, interior and placement providers]
    G <--> A[Chair, door, character and prop providers]
    G --> V[Joint validation and scoped evidence]
    V --> W[Serialized authoritative World commit]
    W --> P[Runtime preparation and activation]
    P --> X[Actions, simulation, camera]
    X --> W
    W --> F[Structured outcomes and event feed]
    F --> D
```

Each provider declares versioned input/output types, bounds, semantic bindings, required context queries, dependency ports, geometry/part schemas and resource costs. No provider mutates World, invents an unrequested hero or synchronously blocks a worker waiting on another provider. Dependency cycles use bounded coordinator feedback, not nested waits.

| Provider job | Inputs / owned output | Verification or feedback |
| --- | --- | --- |
| Regional layout | Bounded scope, river/settlement guides, route obligations | Shared feature IDs, parcels, topological connections and ownership |
| Terrain/hydrology | Canonical river profile, banks, crossing constraints | Coherent surface/flow, stable boundary samples, supported landings |
| Road/bridge | Shared endpoints, grade, width, deck/profile ports | Actual traversability, support, clearance; incompatible elevation/port yields cut or exact rejection |
| Building/interior | Parcels, entrances, hall/receiving room, circulation and prepared object bounds | Door-wall compatibility, valid interior path, non-overlap; revise provisional layout if required |
| Furniture/prop | Typed style, dimensions, part keys, contact/holding interfaces | Seat/handle geometry, collider, compatible capabilities; dispatch seal state is World data |
| Character/clothing | Rig, proportions, clothing attachment schema, appearance context | Rig fit and contact compatibility; executable mechanic registration independently verified |

The river, road and bridge share one frame-aware regional plan. One bridge entity spans the chunk boundary; stable owner determined from canonical feature key (fixture can assign anchor X=-14 to chunk (-1,0)); both chunk jobs reference the same bridge and compatible port contracts. Boundary keys include feature ID and crossing identity, canonical face, frame, version and needed profile data. Use shared samples and finite halos, not independent random guesses. River flow and connected roads remain coherent even where only coarse plan exists. City envelope does not allocate every building/mesh.

Illustrative schedule:

1. At R0 prepare coarse witness, inn and required geometry; workers A=(-1,0), B=(0,0) return proposals with R0 and session/branch tokens. Reverse order and concurrent completion are equivalent for a pinned plan.
2. Joint validation checks river/road/bridge seam, canonical entity ownership, empty-space queries, route topology, collisions and full tower/entrance/recipient feasibility at the requested abstraction. If witness requires exact geometry, prepare it now; defer mesh upload only. A graph line alone is not proof of physical access.
3. Commit one compatible batch at R1 with static facts, pinned recipes, IDs, reserved route/site/layout evidence and D1 outcome. If a separate valid mutation wins at R1 first, both old authoritative proposals are stale. Revalidate/recompute at fresh R1 and commit at R2, never publish a stale result because its write set is disjoint. Cached artifacts require complete input/query fingerprints and fresh verification (P10).
4. For first scene, materialize the inn and local surroundings only; bridge/tower may be logically committed with retained geometry witness but unloaded. Preserve far reservations independent of GPU residency. Release unused branch resources. Any job that was canceled or lost its writer epoch is fenced.

Representative static result (IDs are symbolic stand-ins for real opaque committed references):

```json
{
  "commandId":"D1:0",
  "timeline":"T1",
  "status":"Satisfied",
  "committedRevision":1,
  "bindings":{"hero":"E-H","innkeeper":"E-I","recipient":"E-R","inn":"E-INN","tower":"E-T","bridge":"E-B","dispatch":"E-D","chair":"E-C"},
  "verified":["inn-layout","dispatch-initial-holder","chair-contact","bridge-route-geometry"],
  "obligations":[
    {"id":"O-ROUTE","status":"reserved-witnessed","scope":"walk-to-tower","assumptions":["bridge-passable","route-clear"],"evidence":"pinned-route-witness"},
    {"id":"O-TOWER","status":"reserved-witnessed","scope":"receiving-room-and-recipient","evidence":"pinned-tower-witness"},
    {"id":"O-FERRY","status":"pending","scope":"optional-alternative"}
  ],
  "unmetPreferences":[],
  "runtime":{"phase":"PreparingRuntime","ready":false}
}
```

This is Satisfied only for the stated commitment and permitted pending goal. The route is a conditional guarantee, not a promise that later actions cannot alter it. Report evidence scope explicitly; do not expose provisional IDs or raw meshes through RPC. A failure before commit does not create entities. Failure after commitment retains those IDs/facts and reports the precise activation phase.

## 6. World/ECS, runtime activation and director feedback

World holds the canonical logical identity, type membership, relations, components, initial sealed content and reservations. The ECS supplies live systems/query projections of relevant active components; Babylon adapters own resources. Component examples: pose/frame, locomotion, inventory/holder, seal/open state, seat occupancy, door openable, actor authority and bridge access. The exact storage ownership and projection synchronization are still an open P07 design task: there must never be independent semantic and ECS truths.

The action registry binds a semantic capability to a concrete compatible mechanic and semantic parts. For example the chair descriptor exposes a stable seat part and contact frame, while the Sit mechanic checks actor rig, occupancy and clearance, then updates pose/occupancy through the event pipeline. An entity with an unloaded mesh or unavailable contact pose is not necessarily actionable now. The opening phase follows N01:

| Phase | Required behavior |
| --- | --- |
| StaticCommitted | Logical assignment accepted; no scene/choice exposed as ready |
| PreparingRuntime | Pin/load required resources; actual colliders, nav, characters/animation, camera targets available |
| SetupRunning | Start director-authorized Sit, wait for actual success and appropriate contact/occupancy event |
| ReadyToEnter / Active | Recheck entry barrier and scene/authority token; expose shot/choices only now |
| Activation failure | Preserve R1 facts, report failed dependency and action status, release unnecessary leases, retry same scene with stable IDs and deduplicated setup or negotiate |

Representative feedback: `SceneReady(scene=courier-opening, revision=R_s, evidence=[inn.nav,chair.contact,hero.seated,camera.ready])` after ordinary action effects, not after mesh generation alone. A canceled setup or failed GPU upload produces no false SceneReady. If static request is accepted but action acceptance later fails, the director must see the distinct outcomes. Runtime preparation can retry without generating another hero. All plot mutations remain authorized by the director; no ambient NPC sends the dispatch independently.

## 7. Directing the actual film

Use validated operation discovery and stable World references. The director follows action completion/condition barriers, not RPC acceptance or estimated animation duration. The following is a transcript of a scripted director; each row is a separate durable decision or explicit action dependency. Query responses do not themselves mutate World.

| Step | Director request | Engine behavior and response |
| --- | --- | --- |
| 1 | GetPerception(observer=E-H), GetEntity(E-I), discover usable affordances | Return visible keeper, accessible parts and current revision/observation time; sealed contents not in hero-facing projection |
| 2 | Camera.Execute(tracking shot toward seated hero and keeper) | Resolve actor/part targets, check frame and runtime readiness; shot completion separate from World effects |
| 3 | Action.Start(Talk, hero, keeper, authored dialogue) | Validate channel ownership; dialogue delivered at actual barrier; dialogue statements do not establish truth automatically |
| 4 | Action.Start(Transfer, E-D, from E-I, to E-H) | Validate possession, reach, hands, seal/identity; actual transfer commits holder change exactly once; response returns action ID and later outcome |
| 5 | Player.OfferChoices(keep sealed / inspect) | Bind choice set to scene, actor and epoch; only offer after transfer actually succeeded |
| 6 | Player chooses keep sealed | Validate choice epoch; record accepted choice once, send director event; choice is input, not autonomous action |
| 7 | Action.Start(Stand), then Walk to bridge approach | Real Stand frees seat; Walk requires support/navigation; camera tracks actor; route prefetch pins approaching corridor |

An illustrative mutating action envelope after the dialogue:

```json
{
  "operation":"Action.Start",
  "timeline":"T1",
  "commandId":"D4:0",
  "scene":"courier-opening",
  "expectedRevision":"R_before_transfer",
  "capability":"core:transfer",
  "args":{"item":{"worldRef":"E-D"},"from":{"worldRef":"E-I"},"to":{"worldRef":"E-H"}},
  "guards":["holder-is-E-I","transfer-reachable","authorized-actor-channel"]
}
```

Example accepted response: `{commandId:D4:0, actionId:A-transfer, status:Accepted}`. This does **not** mean the courier owns the item. Later the committed effect and action outcome include stable action/command/decision correlation, revision and monotonic event sequence:

```json
{
  "event":"ItemTransferred",
  "timeline":"T1",
  "sequence":42,
  "revision":"R_transfer",
  "causation":{"commandId":"D4:0","actionId":"A-transfer"},
  "item":"E-D","previousHolder":"E-I","holder":"E-H","sealed":true
}
```

Sequence 42 is an illustrative cursor, not a prescribed revision/sequence mapping. Durable terminal outcome and relevant events can arrive separately; director reconciles by stable IDs and cursor, not packet order. Do not send hidden message content to the actor or player. Director-private truth, attributed knowledge and disclosure are distinct N03 projections. If inspect is chosen, the director must issue actual opening/reading actions, commit seal change and disclosure only when those effects occur, and adapt dialogue accordingly. A canceled opening before its effect leaves the seal intact. On keep-sealed branch, it stays sealed until any later explicitly authorized opening.

At the effect boundary, the action scheduler rechecks authority, relevant live state, contact, occupancy and capability source. Do not assume a query snapshot still describes the World. Movement to another chunk or camera cut does not change dispatch ownership, intrinsic clothing or entity IDs. The player cannot issue direct movement in this V1 fixture; only choices are supported.

## 8. Crossing, parallel streaming and the deliberate failure

The hero travels to the east approach. N07 runtime residency combines hero, camera, active action and required destination/frontier demands. N02 prioritizes reachable corridor, uses bounded exact-revision retries and an authorized safe planning window if needed, and stops at the last safe support if not ready. If fixture latency is 0.3 s and walking speed 2 m/s, the lower bound for prefetch distance is 0.6 m before braking and safety margins; actual admission uses the complete measured activation latency and stopping policy. No guarantee under arbitrary delays. Geometry, collision, nav, transition mechanics and dynamic passability are independent.

Now inject a director-authorized storm/bridge access closure through a registered mechanic (not a static generation rule). The fixture uses a gate/control action, not actual structural destruction; if the pack lacks it, report NoProvider and use a separately authorized equivalent fixture. The gate changes bridge passability at an effect tick while the hero is still safely on the east approach. The path was valid when witnessed at R1. It is not now executable.

A synthetic trace for the intended behavior:

| Boundary | World and feedback |
| --- | --- |
| Before effect | O-ROUTE witnessed under bridge-passable; E-H holds E-D; walking intent active or waiting at gate |
| Effect transaction | Commit gate closed and navigation/access change; preserve bridge entity and geometric recipe; invalidate or mark affected live route evidence unavailable according to its lifetime and authority (see gap below) |
| Scheduler | Stop before unavailable edge, interrupt/replan Walk as permitted; no crossing event; report actual position and reason |
| Feedback | Director receives committed gate change, action interruption and affected obligation status/assumption with actual revision; no claim that delivery succeeded |
| Query | Existing route geometry still true, currently executable route false or unknown; recipient/tower reservation unchanged; ferry still pending |

Illustrative failure response, proposed shape:

```json
{
  "actionId":"A-cross",
  "status":"Interrupted",
  "reason":"RouteUnavailable",
  "revision":"R_closed",
  "at":{"worldRef":"east-approach"},
  "affectedObligations":[{"id":"O-ROUTE","evidence":"invalidated","failedAssumption":"bridge-passable"}],
  "preserved":["E-B","E-D","E-T","O-TOWER"],
  "alternatives":[{"kind":"query-alternate-route","status":"not-yet-verified"}]
}
```

If A-cross was never accepted because closure won the race, return rejection instead of inventing an interruption. If crossing already completed before closure, preserve the actual west-bank location. For simultaneous ticks, use documented deterministic action ordering and effect-time validation (N04). A camera may not silently jump the actor to the other side. A pending alternative is not a path.

**Finding:** the architecture explicitly recognizes conditional F06 assumptions and runtime changes, but does not yet specify the concrete cross-subsystem contract by which a runtime effect invalidates a previously published feasibility witness, dependent running action and director continuation. This is the key new operational risk exposed by the integrated scenario; see [P11 below](#p11-runtime-invalidation-of-deferred-witnesses).

## 9. Adaptive director repair and frame transitions

Director consumes the committed events and terminal status, persists D-next with processed cursor, queries actual current state and discovers alternatives. It is allowed two distinct repair proposals within the fixture budget. It does not repeatedly request the same impossible bridge route. It chooses to ensure a ferry if the pack supports it. A generation request is not an instruction to spawn a boat at an arbitrary convenient position or rewrite a closed bridge.

```json
{
  "operation":"World.Generate",
  "timeline":"T1",
  "commandId":"D-ferry:0",
  "expectedRevision":"R_closed",
  "scope":"river-alternate-crossing",
  "entities":[
    {"id":"eastDock","type":"demo:Dock","reuse":"bind-compatible","allowCreate":true},
    {"id":"westDock","type":"demo:Dock","reuse":"bind-compatible","allowCreate":true},
    {"id":"boat","type":"demo:Ferry","reuse":"bind-compatible","allowCreate":true}
  ],
  "require":[
    {"op":"accessibleFrom","args":[{"ref":"eastDock"},{"worldRef":"east-approach"},"walk"]},
    {"op":"compatibleWaterRoute","args":[{"ref":"boat"},{"ref":"eastDock"},{"ref":"westDock"}]},
    {"op":"accessibleFrom","args":[{"worldRef":"E-T"},{"ref":"westDock"},"walk"]},
    {"op":"supportsCapability","args":[{"ref":"boat"},"demo:transportPassenger"]}
  ],
  "commitment":{"requireWitness":"alternate-route-geometry-and-ports","allowUnrequestedPartial":false},
  "budget":"fixture-bounded-v1"
}
```

Any new dock/boat must be causally valid within authorized genesis/refinement scope and not appear contradicting an earlier complete observation (N03/F08). If history already established no docks exist, the director must authorize actual construction/arrival or use another alternative; generation cannot retcon. Query existing entities first. The ferry's initial position is authorized only for a new genesis object; moving an existing ferry to the dock requires action. Static evidence does not mean a boat is moored or ready now.

Generation reuses river plan and existing tower reservation, checks shoreline, hull draft and water clearance, dock interfaces, frame conventions, navigation, compatible provider versions, dependencies and negative occupancy. New chunk work uses the current exact revision; it cannot invalidate unrelated commitments. Successful output gives committed IDs E-DE, E-DW, E-F and route witness with assumptions. The director then issues ordinary ordered actions (actor and operator explicitly bound, compatible authority; for fixture use a director-controlled ferry mechanic with no autonomous plot decisions):

1. Walk to E-DE; ensure runtime docks, ferry and forward water corridor ready.
2. Bring ferry into actual docking state if required; wait for Moor/Dock effect, compatible contact and clearance. Board via N06 transition from surface frame to moving deck frame; verify support, local pose and velocity, commit actual crossing once. Dispatch remains held by E-H.
3. Start ferry movement; camera may track E-H in local frame or cut to river, without altering simulation authority. Maintain explicit residency/activity for route, boat and destination. Wait for actual arrival/mooring; do not treat travel duration as arrival.
4. Disembark via the corresponding frame transition; wait for actual west-dock support and then Walk to tower. No teleport, double frame membership or dropped actor when boat LOD changes.
5. Activate tower, its receiving room and recipient using retained witness. Door.Open if needed; actual entry transition and contact checks. Transfer E-D from E-H to E-R; verify holder at effect time. Recipient gets the sealed item on main branch. Camera frames the handover and closes scene only after completion; the story objective is marked achieved on actual transfer, not on scheduled intent.

If the ferry is unsupported, geometry impossible, search exhausted or resources cannot be activated, return distinct NoProvider, Unsatisfiable (proof within fixture), BudgetExceeded, or runtime failure, respectively. The director may order the bridge reopened via actual mechanic if allowed; otherwise it emits a blocked beat with valid state intact. No endless repair loop, no silently relaxed requirement, no fake ferry. The alternative is a test extension pack, not a mandatory M2 production asset. A reduced milestone test can stop at the valid blocked state; full success requires actual transport mechanics.

## 10. Save, reconnect, replay and revisit

Save after ferry disembark and final transfer at an authorized safe barrier (no non-restorable crossing, no unresolved required transaction). Quiesce director outbox; reconcile command outcomes; capture matching World/timeline/revision/event cursor and director checkpoint ID/hash (N05). Record stable entity/part IDs, pinned packs/recipes and non-reproducible artifacts, route and obligation lifecycle, reservations, sealed/holder state, bridge closed, knowledge/disclosure, action outcomes, choice and committed plot goal. Persist blob assets before atomic metadata/event publication per F11. A partially written slot is never published over previous valid slot.

Crash variants:
- Lose transfer response after client commit. Reconnect with same D4:0 or final transfer command: return recorded outcome/action ID; no extra event, no second item.
- Crash director after choice consumption or dispatch: recover persisted decision/outbox and cursor; do not resample LLM decision. Reject altered payload under same command identity.
- Quota failure before commit: no dangling reference, no success response; previous valid save intact.
- Restore after browser restart using pinned versions. Rebuild World indexes, obligation state, dedup and ECS/runtime resources; no live historical animations, audio, transfer or gate closure effects.
- Restore older save before closure into separate continuation T2, with new writer/scene authority and only matched historical checkpoint. Reject T1 late worker/command/choice and abandoned future outbox. T1 history remains unchanged.

Revisit the inn after unload/reload: same inn/seat/innkeeper IDs and intrinsic chair shape, unoccupied seat on completed Stand branch, no replacement dispatch in keeper inventory. Tower keeper holds E-D exactly once; bridge remains closed until actual authorized change. Verify state via logical queries even if tower or inn is unloaded. Compare canonical domain snapshots/events across replay, excluding transient handles and legitimate timeline identity change; compare stable resource/geometry digests where deterministic, not GPU pixels across different hardware.

## 11. Assertion oracle and fault matrix

A future runner records every request, response, event sequence, World hash, role binding, assumptions/evidence, revision and fence, action state, resource ownership and bounded retry. Script virtual-time interleavings and independently verify the resulting state rather than trusting provider-declared success. Use fixture seeds, versioned catalog and actual rendered outputs (browser Playwright) once implementations exist.

| Gate | Fault or variation | Required oracle |
| --- | --- | --- |
| E2E-001-A | Invalid schema, unknown vocabulary, untrusted payload, unavailable mechanic | Classified rejection before unauthorized mutation; no arbitrary code execution |
| E2E-001-B | Duplicate seat rule, chair branch backtracking, incompatible style/technology | Canonical role support, capacity and final verified geometry; unmet soft preference explicit |
| E2E-001-C | Bridge ports mismatch, impossible grade, heuristic no-fit | No fake route; sound proof versus unknown; no abandoned resources |
| E2E-001-D | A→B / B→A / simultaneous chunks, warm/cold cache, negative X, multiple crossing keys | Same pinned-plan boundary/owner/identity facts; actual geometry, collision and nav seams |
| E2E-001-E | Stale/canceled jobs; continuous commits; expired safe window | Exact F11, bounded N02 pause/retry, finite safe failure; no late publication |
| E2E-001-F | GPU/nav/camera failure or canceled Sit after static commit | No premature SceneReady or choices; committed IDs preserved; actual retry outcomes |
| E2E-001-G | Lost response, duplicate transfer/choice, stale epoch, interrupted Open | At most one effect per identity; seal/holder/knowledge reflect actual committed events only |
| E2E-001-H | Gate closes before/during/after crossing admission | No unsafe crossing; distinguish historical geometry from live availability; invalidation/notification consistency (P11 proposal) |
| E2E-001-I | No ferry, blocked dock, unsupported transition or memory budget | Typed rejection/blocked beat, no silent substitutions or teleport, finite negotiation |
| E2E-001-J | Board/move/disembark; camera cut, unload, stale callback | One frame/contact owner, correct world/local pose and motion, action leases, stable item/actor IDs |
| E2E-001-K | Crash/restart, older save, unavailable historic pack | Reconcile outbox, identical domain effects, matching checkpoint, explicit missing-package failure and fenced timelines |
| E2E-001-L | Normal sealed delivery and revisit; alternative inspect branch | Recipient holds original dispatch; sealed flag and disclosures correspond to real branch; no regenerated item |
| E2E-001-M | Provider ignores chair part or claims fake capability; stale ECS projection | Actual capability/part/World checks reject; no independent truth or invalid action |
| E2E-001-N | Long travel, speculative remote loads, tiny residency and worker budgets | Bounded queue/leases, no full-world generation, no implicit offscreen plot, safe frontier |
| E2E-001-O | Crash between route-closing effect and dependent invalidation/report | Durable obligation cannot remain advertised as live-valid on recovery; reconciliation observes the same authoritative outcome |

Capture fixed-seed screenshots of inn, two bridge sides and seam overlays, boat boarding contact, tower handover; inspect them, plus geometry/collider/nav metrics. Capture OpenTelemetry spans linking director decision, command, solve, role propagation, provider/version, worker, commit, runtime readiness, action and event/recovery. Track branch counts, prepared scope/chunk counts, retries, pause time, time-to-ready, memory/resource leases and cleanup. Do not claim thresholds achieved until measured. The finite fixture oracle compares logical invariants; it is not a proof of arbitrary procedural world performance.

## 12. Findings and limitations

### P11: Runtime invalidation of deferred witnesses

**Proposed status:** OPEN; high severity (critical before claiming live route guarantees during mutable worlds). Central status: [P11](../PROJECT_ISSUES.md#p11). Related: [F06](../PROJECT_ISSUES.md#f06), F10, F11, N02, N03, N05, N06 and P08.

**Counterexample:** D1 publishes an F06 route witness under assumption bridge-passable. The mechanic closes the gate after that commit, legitimately changing a dependency. A separate action/route service may stop the courier, but a durable deferred obligation and director's stored plan may still expose the old witness as current. Conversely, rejecting every action that might invalidate any future goal would make the director unable to stage ordinary drama. A fresh generation revision check, cache invalidation or local action failure alone does not repair a published promise. A crash between effect commit and updating dependent metadata makes the inconsistency durable.

**Existing mitigation:** [Semantic plan §11.1](../SEMANTIC_LAYER_PLAN.md#111-commitment-scope-and-deferred-obligations-f06) already requires assumption/lifetime/authority metadata and says authorized future actions invalidating commitments must be handled. [Engine §8](../IMPLEMENTATION_PLAN.md#8-spatial-planning-semantic-fields-and-streaming) preserves reservations, N06 requires actual readiness and F11 serializes publication. The missing detail is an end-to-end effect/invalidation/notification contract; this is a refinement of F06, not a repudiation or duplicate implementation of it.

**Minimal proposed repair (requires owner approval):**

1. Classify obligation lifetime at creation: immutable historical/static fact at a revision, protected future reservation, or conditional live feasibility witness. Record stable assumption/dependency keys and required evidence scope in the existing obligation record. Reuse typed predicates and dependency indexes; no new rule engine.
2. At any authoritative effect that can change assumptions, check affected protected obligations. Reject an unauthorized breach; permit a director-authorized change only according to declared lifetime/authority. A protected parcel or hard guarantee cannot silently disappear. Conditional passability evidence can become invalidated/pending without rewriting historical bridge geometry or automatically canceling independent tower commitments.
3. Atomically publish the effect and authoritative invalidation/status transition, or a durable dirty marker that makes current evidence unusable until checked, in the same F11 transaction. Bound impact processing; if dependencies cannot be safely enumerated, conservatively invalidate the declared scope before reporting live validity. Persist actual event/cause and affected IDs for the director. Derived indexes/caches can update later but must not serve stale positive truth.
4. Running actions still validate live conditions at effect/traversal boundaries; the scheduler stops safely and records interruption/outcome. Do not make the metadata event itself move actors or cancel unrelated work. Director sees actual action and obligation updates through existing cursor/reconciliation; it explicitly chooses repair. Replace/revalidate witness only via authorized fresh evidence; never regenerate committed history.
5. Recovery restores invalidation/dirty status before queries or director dispatch; test action/commit crash, replay, alternate route and unrelated reservations. The proposal deliberately leaves exact enum/record names and invalidation index strategy open.

If the owner instead defines all route promises strictly static-at-revision, the same distinction must be visible in responses and live queries, and director cannot interpret them as guaranteed runtime access. Either approach needs explicit lifetime semantics and testable behavior. Proposed gate: E2E-001-H/O with concurrent effect and generation, crash at each durable boundary, proof that an old witness is never returned as currently valid and a legitimate story action is not blocked by a mere contingent goal.

### Previously tracked risks exercised by this scenario

| Existing ID | Concrete exposure | Assessment |
| --- | --- | --- |
| [F01](../PROJECT_ISSUES.md#f01) | Chair claims Sit without valid contact; ferry claims transport without mechanic | OPEN; require observable realization and actual execution |
| [F02](../PROJECT_ISSUES.md#f02) | Clothing/chair design changes with district/frame | OPEN; per-property lifetime/context contract |
| [F07](../PROJECT_ISSUES.md#f07), [F13](../PROJECT_ISSUES.md#f13) | Expanding city/unknown predicate or repeated search | OPEN; finite scope, typed validation, no proof from timeout |
| [F08](../PROJECT_ISSUES.md#f08) | Convenient ferry appears despite complete earlier observation | OPEN; N03 mitigates, historical refinement boundary still needs verification |
| [F09](../PROJECT_ISSUES.md#f09), [F12](../PROJECT_ISSUES.md#f12) | Style blending/scoring and historical part/recipe recovery | OPEN; pin fixture weights, versions and IDs, no general quality promise |
| [P06](../PROJECT_ISSUES.md#p06), [P08](../PROJECT_ISSUES.md#p08) | Boarding/transfer contacts, mechanic dependencies lost in flight | OPEN; reusable scheduling/contact and invalidation policies |
| [P07](../PROJECT_ISSUES.md#p07) | ECS holder/nav state conflicts with canonical semantic relation | OPEN; one authority and consistent projections |
| [P02](../PROJECT_ISSUES.md#p02), [P03](../PROJECT_ISSUES.md#p03), [P05](../PROJECT_ISSUES.md#p05) | Character quality, device memory, detailed traces | OPEN; measure, use finite packs, bound instrumentation |
| [F03](../PROJECT_ISSUES.md#f03)–F06, F10–F11, [N01](../PROJECT_ISSUES.md#n01)–N08, [P09](../PROJECT_ISSUES.md#p09)–P10 | Identity, backtracking, joint spatial verification, deferred evidence, action/commit/activation/continuity/recovery, ports and cache | DESIGN_ACCEPTED at baseline; not implemented or verified here |

No new issue is asserted merely because an API name, physics library, exact tolerance, pack or benchmark is undecided. No existing issue changes status as a result of this thought experiment.

## 13. Conclusion and implementation gates

**Stage 1 extraction.** Use the river, bridge, parcels and two approaches above as a generation fixture. At R1 commit the joint geometry and the tower reservation. Close the gate with a controlled World command at R2, then query both revisions and reopen storage. R1 may report the verified historical route. A current query at R2 must return the measured closed/blocked state or unknown pending a fresh check. The tower reservation survives. This is a runnable target for the static portions of H/O and the G12 recovery test. Actual interrupted walking, boarding, live obligation notifications and director reconciliation retain their runtime gates. [Stage 1 verification](../STAGE_1_WORLD_GENERATOR_PLAN.md#8-verification-fixtures-and-oracles) · [P11](../PROJECT_ISSUES.md#p11)

**PASS (model):** generic rules, typed reference roles, scoped style preferences, shared spatial constraints, modular providers and World/ECS/action contracts can describe the full story without a separate semantic subsystem, a universal builder or plot-specific core dispatch. **Conditional:** actual scene activation, crossing mechanics, causal refinement, cache/port interoperability, event persistence and director recovery must satisfy the adopted gates. **GAP:** runtime invalidation of published conditional feasibility evidence (P11) needs an operational contract. **LIMIT:** seamless progress, realistic aesthetics and arbitrary mechanics cannot be guaranteed without provider support and finite resource budgets; report safe blocked outcomes honestly.

Build the fixture incrementally with the roadmap: M1 logical IR/identity/events and exact commit; M2 focused provider contracts and small finite joint solver; M3 terrain/road/bridge plans, seam ownership, reservations and persistence; M4 mechanics, contacts, actual navigation and frame transitions; M5 scripted director activation/choices/feedback/recovery and browser E2E. Full ferry sequence is conditional on compatible pack availability; test the blocked branch before it exists. Reuse existing F/N/SL/B/E subsystem gates rather than replace them. Promote E2E-001 to a runnable test only once its fixture contracts exist; record actual test evidence in the central register, never mark a design thought experiment as VERIFIED.
