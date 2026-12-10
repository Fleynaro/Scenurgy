# Scenurgy — Narrative Bootstrap, Director Control & Adaptive World Stress Tests

> Status: adopted design repairs / executable test specifications, not implemented behavior.
>
> Reviewed baseline: repository tree at main revision `942634ca0fdab440670622d44daee24349ecdb2d`.
> Companion documents: [Engine Implementation Plan](IMPLEMENTATION_PLAN.md), [Semantic Layer Plan](SEMANTIC_LAYER_PLAN.md), [Semantic Layer Stress Tests](SEMANTIC_LAYER_STRESS_TESTS.md).
> Findings N01–N08 were adopted by the owner on 2026-12-10. The [engine plan](IMPLEMENTATION_PLAN.md) and [ADR](adr/0001-narrative-execution-and-continuity.md) are normative; [PROJECT_ISSUES.md](PROJECT_ISSUES.md) is authoritative for status. Original counterexamples and verdicts below are retained; none is an executed test.

**Central issue status:** [PROJECT_ISSUES.md](PROJECT_ISSUES.md#narrative-and-director-findings). The N identifiers in this review are preserved there; future status changes and accepted fixes are recorded in the project-wide register.

## 1. Purpose and baseline

Test whether the same generic director protocol can begin a story anywhere, including an already moving vehicle, an isolated space habitat, an ordinary apartment, or several simultaneous locations, and continue after unexpected player decisions without regenerating history or prebuilding the universe.

This is a second adversarial review, complementary to the sixteen semantic-layer stress cases. It concentrates on scene inception, temporal orchestration, world expansion, director continuity and the boundary between logical feasibility and actual playability. It does not repeat the previous review's F03/F04/F05/F06/F10/F11 findings as new defects. Those repairs are adopted design contracts, still awaiting executable validation.

Preserve the following baseline:

- A native typed TypeScript entity/relationship graph; Entity, Constraint and Rule are the three semantic concepts. No RDF, SPARQL, ontology reasoner, independent Template entity or fixed universal normalized profile vector.
- Types and ordinary guarded rules express coherent families; typed domains and constraints, scoped defaults, role bindings and reversible search select feasible assignments. Director JSON and trusted TypeScript combinators normalize to the same IR.
- One authoritative thick client per single-player timeline; all durable World facts commit through the event pipeline. A committed fact is binding even if no player saw it. Absence, unknown, deferred scope and residency are distinct.
- GenerationCoordinator coordinates specialists and evidence; exact whole-World revision checking, durable fencing and atomic command outcomes remain mandatory in V1.
- Semantic field, spatial graph, spatial constraints and nested coordinate frames serve different purposes. Regions, chunks and entity ownership are not interchangeable.
- Static generation can assign explicitly authorized initial state only to new entities; it cannot choose runtime observations, alter committed history or guarantee a future action outcome.
- Director authorizes narrative actions; no independent NPC story planner or hidden background plot engine. Physical simulation and authorized ambient behavior can run locally. V1 player input consists primarily of explicit choices; direct free movement, combat and vehicles below are forward-compatibility probes unless a milestone supplies their mechanics.
- Asset packs provide concrete vocabulary, builders, specialists, capabilities and mechanics. Core must not know story genres, train models, tavern logic or portal rules.
- Safe-point saves, pinned versions and reducer-only restoration remain the baseline.

Historical documentation discrepancy (P01): AGENTS.md formerly referred to “semantic RDF facts”. It was corrected before this adoption pass and is VERIFIED for documentation scope in the central issue register.

## 2. Proposed execution model and test notation

A narrative starts with an intent, not a planet. An opening request establishes a bounded initial playable scope and its prerequisites; the containment/frame dependency closure is determined by the requested entities. For a ground-level opening, a planet/region provider may supply a coarse frame and relevant field/topology. For deep space, a star system or sparse space-region frame can suffice; no planet is mandatory. For a train interior, the containing vehicle and relevant route segment are prerequisites, not the entire rail network.

The director owns mutable intentions, narrative arcs, secrets-to-reveal, planned beats and cancellation policies. World owns actual facts, event history, clock, current authority and durable commitments. Presentation owns loaded resources, shot playback and transient state. A scene is a bounded execution context in a continuing World, not a level reset. No new fundamental semantic concept is needed: scene orchestration is protocol/runtime metadata; role bindings remain solver state.

### 2.1 Common bootstrap / continuation protocol (proposed)

```mermaid
flowchart TD
    A[Director premise and scene intent] --> B[Discover supported catalog]
    B --> C[Query revision-consistent World]
    C --> D[Resolve bounded static requirements]
    D --> E[Specialist witnesses and preparation]
    E --> F[Validate and commit authorized scope]
    F --> G[Acquire scene residency and runtime readiness]
    G --> H[Execute setup and opening actions]
    H --> I[Actual start barriers satisfied]
    I --> J[Expose scene / offer choice or delegate control]
    J --> K[World events and director observation]
    K --> L[Replan next beat and prepare its prerequisites]
    L --> C
    D -->|Conflict or budget| M[Structured feedback / revise intent]
    G -->|Not ready| M
    H -->|Interrupted or failed| M
    M --> C
```

This is a logical protocol, not a proposed long database transaction. The static commit and runtime readiness barriers are different. An already committed World is not erased when materialization fails or an opening action is interrupted. Before a scene is exposed, confirm that required resources, colliders/navigation, mechanic implementations, actor control and intended initial camera are available at the declared quality and scope. Setup actions may require hidden preroll or a controlled transition before the first visible frame. Dynamic conditions are tested again at actual entry; a prepared scene can become stale.

### 2.2 Example notation

The following requests are intentionally illustrative, as in the existing semantic review. Namespaces, operation signatures, scope/commit metadata and action envelopes require registered schemas; they are not calls to existing endpoints. `require` is shorthand for the canonical hard constraint list; `{"ref":"role"}` is a local role, not a committed ID; `worldRef` is a separately validated stable World reference. A role's fresh creation must be authorized by its policy and scope. Every fixture declares finite bounds, pinned pack versions, unit/frame conventions, required guarantee level and budgets. Predicates in examples are assumed registered by the fixture, otherwise validation returns UnknownVocabulary/UnsupportedOperation. Generic example names do not imply that every provider exists in the first release.

Use a scripted director to produce requests and action graphs first. The actual LLM is a later exploratory consumer, not the oracle.

### 2.3 Common acceptance oracle

For every case, record:

- actual committed role IDs and facts, authorized scope and evidence level; no branch-local identities escape;
- satisfied hard constraints, independent verification and structured failure categories (including unknown, not just false);
- World revisions/events, command dedup outcomes, authority and actual action lifecycle;
- prepared/active/resident scopes, resource ownership, frame/route dependencies, readiness and cleanup;
- director checkpoints, player choices, perceived information and causal input cursor;
- deterministic fixture seeds and pack versions, allowed alternative outcomes, telemetry and browser screenshots where appropriate.

PASS (model) means the current design can express a case if its contracts are implemented. GAP means the review found a missing operational contract. LIMIT means the desired guarantee is not generally achievable and must be bounded, negotiated or rejected. No verdict below is an executed runtime test.

## 3. Scenario suite overview

| ID | Opening / continuation | Primary challenge | Verdict |
| --- | --- | --- | --- |
| NS01 | Forest tavern to capital; informant dies | Lazy planetary scope, causal continuation | PASS + N03 |
| NS02 | Wake on a damaged starship; steal shuttle | No planet prerequisite; bootstrap and landing | PASS + N01/N02/N06 |
| NS03 | Fight on moving train, then leave it | In-medias-res actions, frame transfers, streaming | GAP N01/N02/N06 |
| NS04 | Detective passes through a portal | Nonlocal transitions, return and provenance | PASS + N01/N06 |
| NS05 | Deep-space rescue, no nearby planet | Arbitrary entry frame, future interception | PASS + N02/N06 |
| NS06 | Submerged research station | Coupled physical volumes, pressure, escape | PASS + N01/N06 |
| NS07 | Locked-room mystery and hidden evidence | Historical and epistemic consistency | GAP N03 |
| NS08 | Civil war evolves offscreen | Authority, time, causal abstraction | GAP N03/N04 |
| NS09 | Ordinary family dinner, player refuses | Adaptive story, choice validity and knowledge | PASS + N03/N04/N05 |
| NS10 | Split party, remote cutaway and reunion | Multiple active focuses, memory budgets | GAP N02/N07 |
| NS11 | Free exploration into unplanned territory | Growth without director calls, bounded forward progress | GAP N02/N07 |
| NS12 | Flashback, dream and older-save continuation | Timeline identity and knowledge leakage | PASS + N03/N05 |
| NS13 | Director timeout, reconnect and crash | Durable narrative continuation | GAP N05 |
| NS14 | Unsupported mechanic and impossible opening | Capability validation, bounded repair | LIMIT + N08 |
| NS15 | Opening in a moving car; conflicting commands | Control lease, cancellation and safe handoff | GAP N04 |

## 4. Detailed thought experiments

### NS01 — Forest tavern, capital and a derailed conspiracy

**Premise:** a traveler meets an informant in a forest tavern; the informant knows of a conspiracy in the capital to the west. The director intends a trip to the palace but must cope with refusal, premature death or a different destination.

Static JSON sketch:

```json
{
  "version": 1,
  "scope": "opening-region",
  "entities": [
    {"id":"region","type":"nature:ForestRegion","reuse":"bind-compatible"},
    {"id":"tavern","type":"medieval:Tavern","reuse":"bind-compatible"},
    {"id":"capital","type":"medieval:City","reuse":"bind-compatible"},
    {"id":"palace","type":"medieval:Palace","reuse":"bind-compatible"},
    {"id":"hero","type":"core:Person","reuse":"new"},
    {"id":"informant","type":"core:Person","reuse":"new"}
  ],
  "require": [
    {"op":"inside","args":[{"ref":"tavern"},{"ref":"region"}]},
    {"op":"westOf","args":[{"ref":"capital"},{"ref":"tavern"}]},
    {"op":"connectedPath","args":[{"ref":"tavern"},{"ref":"capital"}]},
    {"op":"inside","args":[{"ref":"palace"},{"ref":"capital"}]},
    {"op":"inside","args":[{"ref":"hero"},{"ref":"tavern"}]},
    {"op":"inside","args":[{"ref":"informant"},{"ref":"tavern"}]},
    {"op":"distinct","args":[{"ref":"hero"},{"ref":"informant"}]}
  ]
}
```

Trusted rules (conceptual combinators over the common IR):

```ts
rule("medieval:tavern-services", Tavern, t => [
  ensure(t.hall, DiningRoom),
  ensure(t.counter, BarCounter),
  ensureMany(t.seating, Seat, range(2, 12)),
  ...forAll(t.seating, s => inside(s, t.hall))
]);
rule("medieval:palace-access", Palace, p => [
  ensure(p.entrance, Entrance),
  accessible(p.entrance)
]);
```

- Region provider establishes a bounded surface frame, forest field, site envelopes and a road connection. Ancestor planet identity/frame is resolved if the provider needs it. Planet continents outside the scope stay undefined.
- The capital can be committed at coarse scope. If a later palace visit is promised, preserve a sufficient route/site/layout witness and reservation under F06; otherwise identify it as pending. Generate tavern geometry, initial actors and necessary neighboring chunks only.
- Director setup seats actors through allowed initialization or actual Sit actions; start dialogue and offer choices after readiness. Information about a conspiracy is either a committed fact, an explicitly hypothetical plan, or a character belief; these must not be conflated.
- If the player refuses, pursue another local goal. If the informant dies through actual mechanics (future direct gameplay), invalidate that planned conversation. The director may order an existing witness to carry a report, or plan an alternative source with a valid history. Do not silently create an identical replacement informant.
- If the player leaves along a different road, preserve the capital and its commitments. Actual offscreen conspiracy outcomes require authorized events or actions; a narrative plan is not an outcome.

**Adversarial oracle:** generate chunks in both orders; palace site/road commitments survive. Kill the informant after the first clue, then save/reload: death, delivered clue, ownership, witness identity and unfulfilled goals remain consistent. Attempt a second incompatible history and reject it. A capital outside resident chunks must remain queryable. A player refusal in V1 is a valid outcome, not a failed test.

**Assessment:** structural generation fits the baseline; authoring and revising causal history/knowledge requires N03.

### NS02 — Damaged spaceship, amnesia and an unexpected landing

**Premise:** protagonist wakes in a medical bay; captain is dead, ship AI knows more than it reveals. Nearby planet is a potential destination, not a prerequisite of every space opening.

```json
{
  "version":1,
  "scope":"opening-ship",
  "entities":[
    {"id":"space","type":"space:SpaceRegion"},
    {"id":"ship","type":"space:Starship","reuse":"new"},
    {"id":"bay","type":"space:MedicalBay"},
    {"id":"hero","type":"core:Person","reuse":"new"},
    {"id":"captain","type":"core:Person","reuse":"new"},
    {"id":"ai","type":"space:ShipAI","reuse":"new"},
    {"id":"planet","type":"space:Planet"}
  ],
  "require":[
    {"op":"inside","args":[{"ref":"ship"},{"ref":"space"}]},
    {"op":"partOf","args":[{"ref":"bay"},{"ref":"ship"}]},
    {"op":"inside","args":[{"ref":"hero"},{"ref":"bay"}]},
    {"op":"inside","args":[{"ref":"captain"},{"ref":"ship"}]},
    {"op":"controls","args":[{"ref":"ai"},{"ref":"ship"}]},
    {"op":"near","args":[{"ref":"ship"},{"ref":"planet"}]}
  ]
}
```

Fixture defines near in the space frame, not walking distance. New-entity initial state may include damaged components, unconscious hero and deceased captain, with authorized genesis facts and consistent evidence. It must not mutate an existing captain or run historical death effects during load.

- Ship rules introduce required functional sections; coherent family selection respects atmosphere, available volume, life support, access topology and actual mechanic providers. A modular deck specialist solves corridors/portals and room envelopes before promising detailed access.
- Prepare bay, adjacent traversable corridors and visible planet representation. No surface terrain, full stellar system or detailed engine geometry is necessary unless demanded by readiness/guarantee scope.
- Setup actual alarm/light state and any actions; Wake and dialogue have actual barriers. The AI may lie; dialogue content is not automatically a World fact.
- If player steals a shuttle, its existence is not inferred merely from a type name: query existing hangar/vehicle roles or use a valid new role in undefined scope. Validate shuttle availability, pressure-compatible access, control authority, flight/landing capability and departure route. A sealed, absent or broken shuttle is a legitimate blocker.
- Prepare a destination landing envelope and a witnessed route where a guarantee is required. On actual landing, transition hero/shuttle to the surface frame, retaining identity, inventory and history. If generation fails, the shuttle remains in a valid physical state; report alternatives rather than teleporting the player or silently inventing a station.

**Oracle:** omit the planet role in a second opening; it must still succeed with the same core protocol. Compare a seeded ship with a hangar and a closed complete ship scope explicitly lacking one. The latter may not fabricate an extra deck. Inject GPU failure after logical commit; no duplicate entities on retry, no ready notification before valid resources. Exercise flight/landing only in a fixture with the corresponding mechanics.

### NS03 — In medias res: fight on a moving train

**Premise:** first visible frame is already mid-fight on the roof of a moving train, with a bridge ahead and pursuit by another vehicle. This is stronger than merely requesting a train and placing actors on its roof.

- Train/rail pack rules ensure connected wagons, roof contact surfaces, route topology, wheel/track constraints and supported movement. Require two distinct actors on suitable roof surfaces; reserve only the bounded forward route and bridge site needed for the opening.
- Geometry and semantic assignments establish prerequisites. A new train may have explicitly authorized initial velocity if supported, but velocity alone does not instantiate DriveRoute, its controller or resource ownership. A character pose alone does not instantiate a combat action.
- Stage simulation and action groups using actual action IDs. Run preroll with presentation withheld until the train is moving, actor contacts are valid, fight and pursuit are running, the initial camera is feasible, and the next reachable route corridor is ready.
- Give the fight an explicit interruption/authority policy. A player can take control in a later gameplay milestone; that is a scheduler handoff, not a second concurrent locomotion writer.

Illustrative action graph, separate from static generation:

```json
{
  "actions":[
    {"id":"drive","op":"rail:DriveRoute","actor":"train","route":"route"},
    {"id":"fight","op":"combat:Fight","actors":["hero","rival"],"after":[{"action":"drive","state":"running","condition":"VehicleMoving"}]},
    {"id":"pursuit","op":"vehicle:Pursue","actor":"pursuer","target":"train"},
    {"id":"shot","op":"camera:Track","target":"hero","after":[{"action":"fight","state":"running"}]}
  ],
  "entryBarrier":["drive.running","fight.running","pursuit.running","shot.ready","forwardCorridor.ready"]
}
```

These identifiers denote actual observed barriers; a scheduler must not equate acceptance or a speculative condition with success. The setup graph must declare failure/timeout/cancel policies and resource ownership in the eventual protocol.

**Counterexample:** chunk planning takes 300 ms of wall time while the authoritative simulation commits a relevant or unrelated event every 50 ms. Every generation plan is stale at publication under F11. Unlimited retries never load the bridge. F11 correctly preserves safety but does not ensure liveness. See N02.

**Frame oracle:** at a fixture instant, train velocity along world x = 20 m/s, hero relative x velocity = 2 m/s in a nonrotating train frame. On leaving roof support, the initial world x velocity must be 22 m/s, absent other impulses. A frame transfer preserving position but resetting velocity to 2 m/s fails. Include a rotating-frame case using the appropriate angular-velocity contribution, contact cleanup, and no duplicate ownership across chunks. Bridge/river geometry, destination support and physics must be ready before authorized entry. If player jumps, actual trajectory determines outcome; no scripted assertion that the hero landed safely.

**Assessment:** F10 handles temporal separation; opening preroll, dynamic residency and forward progress remain N01/N02/N06.

### NS04 — Portal between contemporary city and medieval world

**Premise:** detective enters a laboratory and uses a portal to a medieval planet; later returns. Portal transport is an ordinary pack mechanic, not a core genre-specific transition.

- Existing lab and portal have stable IDs. Portal rule exposes an endpoint role and capability; destination may be a separate frame, not Euclidean-near in the origin frame.
- If the director promises a particular medieval courtyard, resolve its endpoint, exit pose, traversable support/clearance and scope with a sufficient witness. Unspecified surroundings remain open; no obligation to generate the whole destination planet.
- Medieval culture is context of local generation; the detective's committed modern equipment and origin are not re-inherited from the new containment frame (existing F02).
- Prepare destination collision/nav/visibility and pin required resources; source remains usable until transfer outcome is committed. Validate destination again at transfer tick. Atomically record actual transfer, preserve item IDs and release source residency only when safe.
- Returning through the portal reuses the original endpoint and history. Any closed or destroyed portal requires real repair/replacement or another route.

**Oracle:** portal target unavailable, incompatible gravity, full exit volume, missing pack, cancellation immediately before/after transfer, repeated use command and save/reload. Exactly one authoritative actor location at each tick; before commit actor remains on source side, after commit target side is authoritative even if presentation crashes. A camera cut is not a teleport action. No regeneration of the lab on return.

### NS05 — Rescue in deep space without a planet

**Premise:** opening is inside a drifting escape capsule; a distant salvage ship transmits a rescue offer. There is no landable planet in the fixture's bounded region.

- Discover capsule and salvage craft families, actual docking interfaces, relative frames, life support and communication capabilities. A space-region frame with two trajectories is sufficient. Do not synthesize a planet simply because a universal hierarchy assumes one.
- A request for a reachable rendezvous is not an ordinary static distance constraint. Space specialist checks a bounded trajectory/propulsion envelope under explicit assumptions; the action runtime executes actual rendezvous and docking.
- Player can refuse rescue or choose a different signal. Future docking is contingent on target trajectory, control and power. No hard requirement may choose a convenient future ship position.
- For a simple one-dimensional fixture with relative closing distance 1000 m, no acceleration, and available closing speed at most 10 m/s, earliest interception is at least 100 s. A hard arrival deadline of 40 s is impossible under those assumptions; it does not establish universal infeasibility for all vehicle models.

**Oracle:** no planet roles exist after bootstrap; trajectory time and frame units are explicit; stale rendezvous plan cannot commit future docking as fact. A query for planets over an incomplete surrounding galaxy returns unknown, not global absence. A complete bounded region with no planet returns absence only for that region.

### NS06 — Submerged station and flooded exit

**Premise:** hero awakens in a research habitat below an ocean surface; one compartment is flooded and an airlock leads to a submersible.

- Ocean/terrain/room specialists coordinate station envelope, depth, surrounding water, dry/wet compartments, airlock portals and pressure constraints. Choose structural families jointly, not independently.
- In a finite fixture, two serial airlock doors cannot both be open when their mechanic's pressure invariant forbids it. Generation may establish a valid authorized initial pressure/state on new objects, not assign away a later flood.
- Initial scene only needs occupied compartment, adjacent transitions, visible exterior and an evidence-backed escape path if promised. No requirement for entire ocean floor geometry.
- Director orders evacuation through actual equalize/open/traverse/close actions. Player taking the wrong route can invalidate a planned rescue; the simulation must enforce its registered constraints.
- If pressure simulation or submersible mechanics are absent, return NoProvider/UnsupportedOperation before promising interactive escape; a decorative underwater model does not suffice (F01).

**Oracle:** impossible door/pressure combination rejected; flooded path invalidates access at action time; interrupted equalization releases resources without fabricating an opened door event. Preserve medium transitions and frame/velocity consistency.

### NS07 — Locked-room mystery, unopened drawer and earlier evidence

**Premise:** opening starts after a death. Director wants an unseen clue in a drawer, later learns that the player searched it already, and wants another suspect to be guilty.

Finite fixture:
- committed fact: drawer D is in room R;
- at tick 10 a successful complete search records D's contents as exactly {key K};
- at tick 20 player takes K;
- at tick 30 no authorized insert action or other causal event has occurred.

A request at tick 30 to discover a letter that was in D at tick 10 is impossible under this closed history. Lack of currently loaded drawer geometry is irrelevant.

Contrast: drawer E has an incomplete content scope and no conflicting fact/history. If generation authority and established obligations allow, a new letter may be specified as part of its unresolved genesis content with consistent provenance. The engine must not imply an arbitrary prior delivery or manufacturing event merely because a letter was generated. Explicitly distinguish creation of a previously undefined historical fact from an actual insertion at a later tick, and from a character's unverified statement.

- Bind victim, suspects and evidence identities. Establish only facts needed for coherence; unresolved authorial alternatives remain outside World. If guilt is committed, it cannot be changed retroactively. If it is only a plan, re-evaluate it against committed evidence and history.
- Character A saw K; B did not. B's query must not receive omniscient information through perception or conversation context. A lie does not mutate the authoritative truth it contradicts.
- Director may revise unrevealed intentions, arrange a genuine later insertion, introduce an independent clue elsewhere if allowed, or change the narrative objective. It cannot use ensure as a time machine.

**Oracle:** replay complete search + pickup and attempt three requests (historical discovery, current insertion via action, unknown drawer generation). First fails; second needs actual authorized action and new event; third may succeed with provenance. Verify separate World truth and character belief/knowledge, including false belief and disclosure history. N03 is broader than existing F08 inverse-generation checks.

### NS08 — Offscreen civil war without autonomous plot agents

**Premise:** hero stays in a village while the director plans a coronation crisis in a distant capital. Later travels there.

- Existing timeline contains king, faction roles, location and time; palace geometry is absent. Director proposes a future meeting, possible attack and succession consequences in its own plan.
- At a due world-clock barrier, evaluate preconditions against actual facts. Use an explicitly authorized abstract World command/mechanic for an offscreen outcome if supported, with declared participants, effects, time, evidence and constraints; otherwise execute an appropriate simulated action or defer. Do not call semantic generation to set an existing king's alive property.
- A remote outcome is allowed to use a lower-fidelity mechanic contract only if its semantics and authority are explicit. It must not pretend detailed combat or witnessed dialogue happened when only a coarse event was evaluated. Consequences need not generate meshes; later city materialization reads the recorded damage/control state and its permissible spatial witnesses.
- Player unexpectedly saves the king, or arrives while the offscreen command is queued. Revalidate preconditions and authority; do not apply a stale scheduled death. If visible/active and abstract effect semantics are incompatible, reject or reschedule through the active action path.
- V1 without an abstract mechanic can keep such future outcomes pending and process them through server-directed commands; no implicit NPC planner or automatic semantic-rule runtime effect.

**Oracle:** save before due tick; disconnect director, advance only according to documented clock policy, reconnect and consume actual events. Test both orderings of rescue and attempted death. No duplicate death, no silent elapsed-time plot evolution, no fabricated detailed history. If a remote district was committed intact and later damage is recorded, materialization must reflect authorized damage without silently replacing layout.

### NS09 — Family dinner where nothing explodes

**Premise:** opening is a family meal in a small apartment. Two relatives disagree; player refuses to discuss the subject and leaves the table.

- Use a room, compatible furniture, distinct actors and seating capacities. A tight single-location opening does not need roads, planets beyond necessary frame ancestry, or action-heavy drama.
- Director's private tension/relationship ideas are not facts until committed as appropriate. Use a bounded story checkpoint for established relationships, beliefs, conversation history and open intentions.
- Offer choices associated with the relevant actor, conversation and expected state. Choosing refusal is successful player input, not an engine failure. Director can change the topic or conclude a scene rather than force the same conversation.
- If direct control is available and player walks out, interrupt incompatible Sit/Talk actions cleanly; autonomous NPC plot behavior must not take over.

**Oracle:** duplicate choice submission produces a single accepted decision; late choice after actor departure cannot cause invalid dialogue. Revisit apartment after streaming; all established relationships and object identities remain. A statement that an absent relative is wealthy is not a fact unless separately authorized/verified.

### NS10 — Two separated actors, remote cutaway, later reunion

**Premise:** player is in a village; director wants a cinematic cutaway to an orbital ship where an antagonist acts, then returns to the player. Later both travel to a shared destination.

- Scene A and B may share one World/timeline but no common local frame. Maintain a bounded set of readiness/residency demands for camera, controlled actor, active action and upcoming destination, not a single radius around the hero.
- If the target device can host both regions, their relevant action clocks advance according to the same World clock and declared simulation policy. Otherwise stage cutaway through explicit suspension/abstraction or a controlled transition, never silently stop a relevant action because its mesh is unloaded.
- A cutaway might reveal a fact to the player but not the hero. The director checkpoint records that disclosure independently of character knowledge.
- Prepare B before camera cut; retain or safely unload A depending on its action dependencies and budgets. A frame-origin shift must not corrupt remote actor state.
- Reunion uses the same stable identities. No duplicate actor because a different scene reuses the label antagonist.

**Oracle:** fixture memory cap 100 units; A needs 60, B 60, both hard active simultaneously. Without a supported reduction/suspension strategy, report resource failure; do not claim both ready. Test a permitted 40-unit lower-quality B, then cancellation of cutaway and memory release. Verify causal ordering and absence of information leakage to hero.

### NS11 — Player runs beyond every prepared scene

**Premise:** future free-exploration milestone. Hero ignores the palace and walks toward an unnamed mountain; enters a cave, then follows a river out of the prepared region.

- A director-approved exploration scope and pack policy allow ordinary generation without a narrative command per tree. Existing World commitments, boundary records and reservations still constrain these requests. This is delegated content generation, not autonomous NPC plot advancement.
- Query sparse semantic fields and regional topology, solve a bounded next frontier. Ordinary details are chosen by rules and seed policy. Stable procedural IDs/recipes preserve changes; promote a meaningful altered tree to durable state if necessary without instantiating all forest trees as persistent nodes.
- Distinguish camera-visible, collision-reachable, interaction-ready, simulation-active and speculative regions. Prefetch by travel direction, speed and known route/portal crossings, not only distance to current camera.
- If the player outruns available generation, enforce a generic, explicit traversal readiness policy; e.g. bounded movement at an unready frontier or a visible loading transition. Do not insert an unexplained narrative wall, teleport or invent a quest. Director may adapt the plot but is not the low-level loading scheduler.

**Oracle:** replay out-and-back at fixed seed, reverse worker completion order, change camera independently of avatar, cancel speculative jobs, and force a slow provider. World remains consistent, no fall through missing terrain, no permanent memory growth. At a 40 m/s fixture speed and 2 s preparation/activation budget, distance traveled is 80 m; reserve additional safety margin and account for braking/reachable alternatives. A 20 m preload alone cannot ensure seamless passage.

### NS12 — Flashback, dream and return to older save

**Premise:** film opens with a later event, cuts to an earlier memory, then resumes the present. In a separate test the player loads an older save and makes a different decision.

- An opening set at a later fictional date may establish authorized initial facts and a baseline clock without simulating every preceding year. A director can specify antecedent facts or beliefs with explicit provenance; unknown history remains unknown, not a log of fabricated actions.
- A flashback/dream that is only presentation must not run domain mutations against the current World. If a historical snapshot exists, render a read-only reconstruction with the correct catalog and time. A fictional dream may use a separately scoped noncanonical scene representation; never let its generated items become present-world inventory.
- A genuinely interactive alternate past must have explicit timeline semantics. The baseline already supports separate continuation from an old save; reuse this concept rather than rewriting committed present history. Do not require interactive flashback/dream support for M5.
- Track player disclosure and character memories separately; define which information can carry into the resumed story. Loading an older save restores its narrative checkpoint rather than contaminating it with facts from the abandoned branch.

**Oracle:** present timeline event hash unchanged after read-only flashback. Dream pickup has no present-world effect. Loading revision R creates distinct timeline authority; stale commands/events from old continuation rejected. Committed original timeline remains intact.

### NS13 — Director disconnects after a choice or command

**Premise:** a player chooses to reveal evidence. Client commits the choice; director processes it and orders a character to hand over an item. Connection is lost at any boundary.

Trace:
1. Offer C at a safe scene barrier with stable ID and valid option guards.
2. ChoiceAccepted(C, option, event sequence E) commits once under the client authority.
3. Director reads E and makes a plan; it may issue commands with durable stable command IDs.
4. Client accepts item-transfer action A; actual ItemTransferred later commits.
5. Crash director before recording its event cursor, or after dispatch before receiving acknowledgement.

F11 makes retries of the same command ID safe. It does not make a regenerated LLM plan with a new command ID safe, or ensure that the director remembers a choice it already reacted to.

**Proposed minimum:** persist director checkpoint and input-event cursor plus a decision/outbox record before dispatch. Derive stable command IDs from persisted decision IDs/ordinal (or persist IDs directly); reuse them across reconnect. On recovery reconcile outcomes/action status with the client, consume only unprocessed events, and replan against current facts. Client commits remain authoritative; no distributed transaction spanning an LLM call. At safe save points capture a matching client revision/event cursor and director checkpoint including pending decision/outbox status or require them quiescent.

**Oracle:** crash at every edge (before outbox write, after write, after send, after client commit, after director receipt, after checkpoint). Assert one accepted choice and one intended transfer per persisted decision, no retry with new command identity, no story continuation on the wrong timeline. A new intentional decision can legitimately issue a different command; do not dedup by natural-language similarity.

### NS14 — Unsupported and impossible opening; negotiate instead of lying

**Premise:** director wants a levitating underwater cathedral, breathable vacuum, a time-reversal mechanic and a rigid 3 m object in a fixed 2 m wide room. No pack implements time reversal; physical invariant requires breathable medium or supported life support.

- Discover capabilities and precise operation semantics before planning. NoProvider is distinct from unknown vocabulary and a proven dimension contradiction. Under fixed projection and rigid geometry, 3 > 2 proves the finite fit constraint impossible. Search timeout does not.
- A compatible trusted fantasy pack may introduce a levitation/atmosphere mechanic and bounded rules; a director cannot override immutable physics or execute arbitrary scripts via local JSON. It may authorize a different setting, larger room or different supported narrative device.
- Structured feedback identifies affected local role, constraint source, result category, allowed alternative and required authority. Do not modify the original hard intent without explicit approval.
- Bounded repair: after K unsuccessful attempts, return a clear blocked scene result and allow director/user to choose another premise or continue the previous safe scene. Do not keep generating random alternate worlds or unboundedly re-prompting the model.

**Oracle:** impossible request leaves no partial dependent facts absent explicit partial authorization. Unsupported mechanic is never advertised as executable. A new authorized request changing room size succeeds if fixture permits; original result remains a rejection.

### NS15 — Moving car, conflicting director and player control

**Premise:** two characters converse in the back of a moving car. Driver is director-controlled; future player control is delegated mid-journey. The director simultaneously wants a stop and a camera shot while the player steers elsewhere.

- F10 static prerequisites and actual moving/conversation barriers apply. Vehicle control, seated actors and camera are separate resources. Director cannot claim player consent or successful exit as a static assignment.
- Before handoff, cancel or explicitly suspend conflicting driving action at a safe scheduler point, reconcile current pose/velocity/controller state, release prior exclusive control and grant a scoped lease to the new command source. A stop request must have an explicit authority/priority policy, not override player input secretly.
- Player steers off the planned route. Invalidate route-dependent camera/stop/arrival assumptions; director receives actual movement outcome and can adapt. Revoke control only through the declared policy and safe handoff; no instant pose reset.
- Emergency physical constraints remain local to the engine. They are not autonomous narrative decisions.

**Oracle:** interleave director Drive, player lease grant, late Drive callback, player steer, director Stop, cancellation, revocation and save barrier. Exactly one active exclusive controller per channel at each tick; obsolete callbacks cannot produce effects. No deadlock when Stop coordinates with an active Drive action; report conflict/interrupt result according to policy. V1 choice-only analogue: one active conversation choice set, invalidated when relevant actors/conditions change.

## 5. New findings and recommended repairs

The original review priorities below identify the scope of the defect; the repairs are now adopted at design level. Critical means the corresponding contract and executable gate are mandatory before the affected feature ships, not that an already implemented engine is broken.

| Finding | Severity | Missing guarantee | Proposed repair |
| --- | --- | --- | --- |
| N01 | Critical | No explicit first-scene/transition activation barrier joins committed facts, actual runtime readiness and in-progress actions | Generic scene preparation/activation lifecycle with preroll, readiness evidence, failure/retry and non-destructive recovery |
| N02 | Critical | Safe global revision validation can starve generation during active simulation; no guaranteed traversal-safe fallback | Bounded progress policy, authoritative safe commit windows, separate durable/transient changes, priority and reachability budgets; retain F11 |
| N03 | Critical | Undefined content is not unrestricted historical freedom; director truth, beliefs and offscreen effects lack explicit contracts | Time-scoped facts/completeness, genesis provenance and causal checks; minimal actor knowledge/disclosure projections; authorized abstract actions |
| N04 | Critical for direct control; high for choice-only V1 | Action reservations alone do not define ownership transfer, race resolution and clock/disconnect policy | Scoped authority/lease epochs, safe handoff, explicit event ordering, cancellation and due-condition revalidation |
| N05 | Critical | Client command idempotency alone cannot recover director decisions or ensure narrative checkpoint coherence | Durable director event cursor and decision/outbox, stable command IDs, reconcile actual outcomes, matched save checkpoint |
| N06 | High (critical before seamless vehicle/portal traversal) | Containment/frame hierarchy and connectedPath are insufficient for actual cross-frame transitions | Typed transition/route contracts: endpoint frames, traversal capability, pose/velocity/contact/time, readiness and atomic crossing |
| N07 | High | Single-focus streaming or implicit simulation LOD cannot preserve multiple concurrent narrative contexts within budgets | Multi-source residency demands, dependencies, explicit simulation/activity policy and bounded prioritization |
| N08 | High | A capable static catalog does not guarantee a coherent next scene or termination of director repair | Capability/feasibility discovery and bounded negotiation; distinguish hard requirements, narrative goals and optional preferences |

### N01 — Bootstrap is a runtime contract, not merely a generation request

**Counterexample:** the engine returns Satisfied for a new train, two actors on its roof and a valid bridge. The renderer shows the first frame before physics activation, DriveRoute and Fight are running. Actors fall or stand idle; the camera sees an unloaded bridge. The static assignment was valid, yet the promised opening is not.

Proposed scene lifecycle (or equivalent existing runtime metadata, not a semantic entity):

```text
Requested -> Resolving -> StaticCommitted -> PreparingRuntime
          -> SetupRunning -> ReadyToEnter -> Active -> Ending -> Ended
                         \-> Failed / Cancelled / Interrupted
```

- Every scene request declares required entry focus/foci, initial state permissions, activation scope, required assets/mechanics, entry barrier, failure policy and budgets. Derive only required ancestor frames/regions; do not require a planet.
- Distinguish logical commitment, CPU assets, GPU resources, navigation/colliders, simulation activation, action barriers and camera readiness. These states are independently observable, not all durable World facts.
- Initial state and preroll are complementary: explicit permitted genesis state for new entities; actual setup actions for existing state changes or in-progress lifecycle. Preroll must use real World clock/events, or an explicitly defined pre-entry clock policy, never silently fake action outcomes.
- The activation barrier is checked against actual state and a current scene/authority token. Do not expose an invalid initial frame merely because a worker finished.
- Failure before commit releases provisional resources; failure after commit retains facts, reports exact failing phase, retries materialization/setup or negotiates another scene. Cancellation cannot delete history. Activation progress and retries should have stable IDs and idempotent semantics; transient readiness is reconstructed after restart.
- Do not hold a database transaction across asset upload, preroll or waiting for the director.

**Required gate:** NS02, NS03, NS04. Inject failure at each phase, including post-commit GPU failure and setup interruption. Assert no false ready signal, no duplicate committed object or action, and no visible unready transition.

### N02 — Safety does not imply liveness

F11 is correct and remains mandatory. Consider a continuous stream of commits at intervals smaller than the minimum solver wall time. Any plan reading revision R finishes after R changes. Exact CAS rejects every attempt. Increasing retries cannot guarantee completion.

V1 options to validate, in preferred order:

1. Keep transient pose/interpolation updates outside durable revision where they are already non-authoritative; do not reclassify meaningful changes merely to evade validation. Runtime preconditions remain checked.
2. Prioritize imminent scene/route preparation over speculative background generation. Prepare immutable assets/geometry and reusable witnesses outside the short commit window; only reuse artifacts after dependencies and final plan are revalidated.
3. Provide explicitly authorized bounded safe planning/commit windows at relevant simulation barriers. During a window, prevent conflicting authoritative advancement according to a documented clock policy; do not hold the database lock during worker computation. Bound wall-clock pause and abort/return StaleRevision or BudgetExceeded rather than wait indefinitely. A genuinely changed base revision still requires a new valid solve under F11.
4. Enforce traversal readiness and budgets even when seamless play is impossible. At speed v and preparation/activation latency bound T, the minimum ahead distance includes v*T plus braking/reachable-route margins. Unbounded generation latency makes an unconditional seamless guarantee impossible.
5. Only later consider fine-grained serializable predicate/range/topology validation. It is not a silent weakening of F11.

Measure time-to-ready, stale retry count, starvation, maximum pause, route frontier distance and memory. Use virtual-clock deterministic schedules; fixture 300 ms preparation vs 50 ms commit interval must either achieve a bounded authorized window and publish correctly or produce the declared safe failure/transition. No infinite retry, invalid terrain crossing or false readiness.

### N03 — Causal World, authorial freedom and character knowledge

Do not add a second semantic graph merely for storytelling. Extend World facts/relations and provenance with time/lifetime/completeness where necessary; maintain derived actor knowledge/disclosure views and director-private narrative state.

- Authorial intention: mutable plan not asserted as fact. Committed World truth: event-sourced and immutable in historical meaning. A mutable state value changes only through events. Character assertion/belief: attributed information that may be false. Player disclosure: separate from actor knowledge.
- Define genesis/refinement authority for new or genuinely undefined facts. A newly materialized object may already belong to fictional history, but the generation transaction must not invent incompatible past changes to existing entities. Record the distinction between genesis/refinement and a simulated occurrence; never create fake historical event sequences to justify a clue.
- Complete observations, negative queries, established messages, traces and committed relationships restrict later historical refinement. Unknown is not a license to contradict a prior complete scope. Current location and historical location have different temporal meanings.
- For remote narrative outcomes, use director-authorized commands/actions (possibly abstract, pack-defined, bounded and checked). Specify preconditions, actual effects, time, participant IDs, evidence granularity and which durable resources change. If a suitable abstraction is unavailable, defer or use ordinary actions; do not claim that an unseen scene was physically simulated.
- Perception remains observer-relative; add durable meaningful knowledge/disclosure records when a narrative requires them, not full memory of every visible pixel. Conversation can communicate beliefs, not automatically certify truth.

**Required gate:** NS01/NS07/NS08/NS09. Compare two histories with identical current visible geometry but different prior searches/knowledge; the admissible refinements and NPC dialogue contexts must differ correctly. Test that a planned death and actual death are not interchangeable.

### N04 — Authority and time are explicit resources

The baseline includes command source policy and action reservations; the missing detail is the transition between owners and between active/inactive execution contexts.

Define control channels (e.g. locomotion, vehicle, interaction, camera), scope, permitted operations and lifetime; exclusive channels have one owner/lease epoch, and compatible channels can run concurrently. The scheduler checks authority at acceptance and at effect commit. Safe handoff cancels/suspends incompatible actions, performs cleanup, preserves current physical state and publishes new ownership; old callbacks are fenced. Authority changes themselves must be replayable where durable.

Use a single ordered World clock/event boundary for due actions, choice validity, offscreen effects and interruption. Specify tie ordering and cancellation race behavior; actual event outcome, not packet arrival order, determines the next plan. Establish disconnect policy explicitly (e.g. authorized active actions finish or stop at safe barriers; no new plot decisions while director absent; clock may pause at a documented safe barrier). V1 can implement simple choice context/epoch before direct-control leases.

**Gate:** NS08/NS09/NS15. Use exhaustive small interleavings; assert no stale actor controller, no invalid action result after revocation, no duplicated choice, bounded cleanup and a documented winner for each race.

### N05 — Durable director continuation

The client is authoritative; the director is nevertheless stateful. A journaled client command ID dedups delivery, not an LLM deciding twice after a crash. A durable decision record stores timeline, input event cursor, relevant revision/guards, plan version, stable outgoing command IDs/payload hashes and known outcomes. Persist intent/outbox before sending; reconcile with existing client dedup/status APIs on recovery. Persist cursor/checkpoint atomically with the corresponding director decision record within director storage; use an inbox or equivalent to avoid advancing past unprocessed inputs. Only replay transport, not historical side effects or a nondeterministically regenerated plan. Stale intents may be abandoned explicitly and replanned against fresh state; a new plan receives a new decision identity.

At save barrier establish a matched checkpoint with timeline ID, client event cursor/revision and director decision state. Quiesce or represent pending work; if cannot establish consistency, return a deferred/rejected save as baseline requires. On old save restore use new continuation identity and fence old outbox entries. Do not promise exactly-once external model calls; guarantee idempotent authoritative effects for a persisted decision.

**Gate:** NS13 plus NS12. Inject crash and reconnect at each edge; recover same committed fact history and one effect per intended command. Check choice replay, invalidated guards and old timeline fencing.

### N06 — Spatial topology must support executable transitions

A semantic connectedPath says little about whether a particular moving actor can traverse it now. Reuse registered graph edges/semantic parts with typed transition contracts rather than a new story-specific transport system.

Include origin/destination frame and semantic part IDs, traversal mode, agent/capability constraints, entry/exit transforms, time/relative motion, clearance and occupancy, readiness scope, versioned assumptions, and the actual mechanic that commits the crossing. A graph route may mix walk, door, boarding, vehicle, docking, portal and landing edges. Portal edges are nonmetric; a global Euclidean heuristic must not falsely exclude a reachable nonlocal destination. Coarse witnesses guarantee only the declared abstraction (F06).

For moving frames, preserve world pose and physically appropriate velocity/angular terms when crossing or detaching, update support/contact and physics ownership atomically at the simulation transition. Streaming residency follows active action/transition dependencies, not just the containing chunk. Revalidate dynamic route state before crossing; a closed door, moving ship or missing landing support can invalidate a previously feasible route.

**Gate:** NS03/NS04/NS05/NS06. Small coordinate oracle, nested rotating frame, unavailable target endpoint, interruption during boarding/exit, source/destination crash/reload. No duplicated or lost entity and no invalid traversal.

### N07 — Multi-focus residency and simulation policy

Use a generic priority/residency demand from each camera, controlled actor, running action, transition, required scene and speculative prefetch. Deduplicate shared entities, retain reference counts/leases, enforce memory and upload budgets. Explicitly distinguish whether inactive actions pause, complete through an authorized abstraction, remain logically active or are disallowed offscreen; unloading must not accidentally choose a policy. Do not simulate every NPC in the universe.

Provide finite fixture budgets and arbitration: required actual interaction first, then required opening/transition readiness, then optional shot quality/prefetch. If incompatible hard demands exceed the budget, return failure or negotiate a permitted quality/timing change. No universal seamless guarantee on mobile.

**Gate:** NS10/NS11; repeated camera cuts, split actor scopes, motion-based frontier and cancellation with no resource growth, no lost causal events.

### N08 — Bounded narrative negotiation

The director must understand available semantic and action schemas, provider capabilities, evidence levels and structured conflict/budget results. Distinguish “dramatic goal” (e.g. revelation) from its proposed concrete scene and from mandatory static requirements. The LLM may select another goal-compatible scene, but the solver must never silently weaken the selected request.

Use a bounded repair loop: discover, query, propose, solve/prepare, classify failure, offer grounded alternatives, receive authorized revised request or terminate with a blocked beat. Each request has finite role scope, search/materialization budget and retry policy; each response declares actual verified scope, witnessed/pending obligations and readiness. Detect repeated normalized failures and avoid infinite identical retries. Do not attempt to guarantee dramatic quality, unlimited mechanics or every possible future player choice.

**Gate:** NS14; inject unknown operator, no provider, finite unsatisfiability, timeout, stale revision and readiness failure, and assert distinct result categories, correct cleanup and a bounded number of repair attempts.

### Adoption register

All eight findings are DESIGN_ACCEPTED, not IMPLEMENTED or VERIFIED. The original proposals above are retained as rationale; the adopted engine contracts and ADR supersede any alternative left open in those sketches.

| ID | Normative contract | Required gate |
| --- | --- | --- |
| N01 | [Engine §11.2](IMPLEMENTATION_PLAN.md#112-scene-bootstrap-and-activation-n01) — Static commitment is not runtime readiness. Bounded dependency closure, actual entry barriers and ordinary World-clock preroll; failure never rewrites committed facts. | NS02, NS03, NS04 |
| N02 | [Engine §8.5](IMPLEMENTATION_PLAN.md#85-bounded-forward-progress-and-traversal-safety-n02) — Keep F11; prioritize reachable frontier, reuse only revalidated artifacts, bounded retries and authorized safe planning windows; safe traversal fallback. | NS03, NS11 |
| N03 | [Engine §4.1 / 10.3 / 9.3](IMPLEMENTATION_PLAN.md#41-time-scoped-facts-genesis-and-refinement-n03) — Time-scoped genesis/refinement authority, completeness, separate truth/belief/disclosure and director-authorized offscreen effects. | NS01, NS07, NS08, NS09 |
| N04 | [Engine §9.2](IMPLEMENTATION_PLAN.md#92-director-controlled-policy) — Exclusive channel leases, effect-time fencing, safe handoff, deterministic World tick ordering and disconnect policy; choice epochs in V1. | NS08, NS09, NS15 |
| N05 | [Engine §12.1](IMPLEMENTATION_PLAN.md#121-durable-director-decisions-and-matched-checkpoints-n05) — Durable decision/outbox and input cursor; reconcile client outcomes and match save checkpoints; fence obsolete continuations. | NS12, NS13 |
| N06 | [Engine §4.2](IMPLEMENTATION_PLAN.md#42-executable-cross-frame-transitions-n06) — Typed graph edges with frames, mechanics, evidence, readiness, motion and atomic crossing; no implicit Euclidean connectivity. | NS03, NS04, NS05, NS06 |
| N07 | [Engine §13.4](IMPLEMENTATION_PLAN.md#134-multi-focus-residency-and-simulation-activity-n07) — Multi-source bounded demand/lease arbitration; simulation activity independent of visual residency; explicit degradation or failure. | NS10, NS11 |
| N08 | [Engine §11.3](IMPLEMENTATION_PLAN.md#113-bounded-adaptive-narrative-negotiation-n08) — Bounded capability discovery and repair loop; separate dramatic goals and hard requests; explicit blocked outcome. | NS14 |

N02 retains exact global revision checks; a bounded authorized safe window is the V1 progress fallback, not permission to merge stale results. N01 uses ordinary World-clock preroll; N05 V1 saves quiesce dispatch/reconcile pending effects or defer save. N04 requires choice context epochs now and full control leases before direct gameplay. The complete offscreen/vehicle/portal/multi-focus content catalog is staged, not a first-release requirement. Related F findings remain independently tracked.

## 6. Minimum integration harness and failure matrix

Suggested fixture layout (no new implementation is claimed):

```text
fixtures/narrative/NSxx/
  catalog.ts             # pinned type/rule/provider/action definitions
  initial-world.json     # empty or committed facts, scope, clock
  director-script.ts     # deterministic decisions and action requests
  opening.json           # canonical normalized static requirements
  inputs.json            # choices and virtual-time/fault schedule
  expected.json          # invariants and allowed outcomes
  oracle.ts              # independent finite checks
  variants/              # negative cases and alternate player choices
  visual/                # fixed-camera evidence after readiness
```

A scripted director drives the same protocol intended for the LLM. Test harness can substitute virtual clock and deterministic provider fixtures to isolate scheduling, not bypass World validation. Run headless state/transaction tests first; then Babylon/Playwright scene, collision, navigation, screenshots, actual browser persistence and measured resource tests. Record traces as required by the engine plan. Real asset packs and device targets are additional gates, not prerequisites to finite model tests.

| Fault injection | Required invariant |
| --- | --- |
| Unknown hard vocabulary / absent provider | No pretend success or unauthorized substitution |
| Worker timeout / cancellation | No branch-local ID publication; resources released; correct result category |
| Constraint impossible at finite bounds | No illegal committed facts; report proof scope |
| Commit stale during motion | F11 rejects stale result; bounded retry/window or safe failure |
| Renderer failure after static commit | World facts retained; readiness false; retry reuses IDs |
| Setup action interrupted | No invented completion; active resource cleanup |
| Destination not ready or full | No crossing into invalid space; actual authority remains coherent |
| Director lost response / crash | Replay persisted decision and command identity; no duplicate effects |
| Player refusal / conflicting command | Valid choice respected; affected plans revalidated |
| Old save restored | Separate timeline; obsolete tokens/outbox fenced |
| Pack changes / absent pinned version | Explicit load/recovery error or validated migration |
| Resource cap exceeded | Bounded degradation only if authorized; no silent loss of required action state |

Cross-cutting metamorphic tests: permute worker completion/rule order; move a camera without moving the player; unload/reload an entity without changing identity; add an irrelevant committed fact (F11 still rejects stale preparation); compare two histories with the same current geometry; vary player choice while preserving already committed facts; repeat command delivery and crash at each persisted boundary. Verify both event ordering and actual action outcomes, not just golden JSON.

## 7. Sequencing and implementation decisions

| Existing milestone | Additional recommended gate |
| --- | --- |
| M1 — World/semantic core | N03 genesis/time/completeness finite fixtures; preserve F03/F04/F10/F11 gates |
| M2 — Asset SDK | NS14 capability realization and unsupported outcome; actual mechanic registration |
| M3 — Spatial/streaming | NS02 empty-space frame, NS11 bounded liveness; N02/N06/N07 contracts with minimal providers |
| M4 — Interactive simulation | NS03 minimal moving-platform fixture, NS04 frame transfer, NS15 control/cancellation analogue |
| M5 — Director/cinematics | NS01 + NS09 + NS13 scripted full vertical slice; N01 readiness and N05 recovery; LLM exploratory run after deterministic gates |
| M6/M7 — Expanded packs/gameplay | Full train/starship/docking/underwater/multi-focus scenes and direct player control as mechanics become available |

The adopted plans settle the required behavior. Before freezing APIs, validate implementation details for:
- ordinary World-clock preroll, initial state permissions and how hidden setup is exposed/recorded;
- how V1 bounds a safe planning window without undermining exact-revision checks or freezing interactive play indefinitely;
- the bounded genesis/refinement and knowledge/disclosure operator subset and initial authorized offscreen mechanic fixtures;
- actor/control lease policy and tie ordering for later direct gameplay;
- director durable decision storage and checkpoint/outbox reconciliation protocol;
- cross-frame transition evidence and acceptable failure/loading behavior;
- device budgets and bounded repair policy.

Avoid building a separate subsystem for each scenario. Most of these decisions extend existing command, action, generation, spatial, event and director contracts. The new narrative runtime state is orchestration metadata outside the three-concept semantic core.

## 8. Conclusion

Stage 1 exercises the generator-facing parts of these scenarios through the scripted JSON gateway. For NS11, drive the actual worker queue and collision-ready frontier with a virtual schedule. For NS02, start in a local frame with no planet dependency. For NS14, require distinct unsupported, incomplete-search and proved-conflict replies. Later activation tests must still observe actual setup/action barriers, control epochs and director recovery. A stored route witness carries a checked revision. A moving obstruction can also change current readiness without advancing the durable revision. Test both cases before admitting a crossing. [Stage 1 coverage](STAGE_1_WORLD_GENERATOR_PLAN.md#browser-and-performance-gates) · [P11](PROJECT_ISSUES.md#p11)

The rule-and-constraint architecture survives the structural part of this review. All supported openings can use the same native typed role/constraint/rule machinery with a bounded dependency closure and cooperating providers. There is no demonstrated need for RDF, a new Template abstraction, universal parameter vectors, a pre-generated universe or hardcoded story generators.

The most serious risks arise because an admissible static World is not yet a playable ongoing story. Scene activation, forward progress, causally valid history, action authority and crash-safe director continuity require explicit contracts. Preserve World as the source of actual truth and the director as the source of narrative intentions; never let generation masquerade as an action or authorial preference masquerade as a historical fact.

These are design thought experiments. No runtime tests, performance measurements, visual checks or implementation changes were performed. N01–N08 have been promoted into the normative architecture plans by owner instruction; exact APIs, measured budgets and fixture implementation remain to be validated. See PROJECT_ISSUES.md for current status.
