# Scenurgy — Procedural Damage, Fracture and Structural Destruction

> **Status:** Proposed companion design, requested by the owner; implementation, numerical tuning and verification pending. API names and example budgets are illustrative.
> **Scope:** Destructible non-living objects, building structures, vehicles and environmental features. Preserve the governing simplicity requirement and the existing World, ECS, semantic, generation, action and event contracts.
> **Parent:** [Engine plan §7](IMPLEMENTATION_PLAN.md#7-asset-sdk-packages-and-delivery), [§10](IMPLEMENTATION_PLAN.md#10-interactions-perception-and-cinematic-presentation), [roadmap](IMPLEMENTATION_PLAN.md#18-implementation-roadmap).
> **Related:** [Builder architecture](BUILDER_ARCHITECTURE_PLAN.md), [Entity/ECS](WORLD_ENTITY_ECS_PLAN.md), [Semantic catalog](SEMANTIC_CATALOG_PLAN.md), [Stage 1](STAGE_1_WORLD_GENERATOR_PLAN.md), [Spatial layout](SPATIAL_LAYOUT_PLAN.md), [Project issues P13](PROJECT_ISSUES.md#p13). Baseline: [d12244ef](https://github.com/Fleynaro/Scenurgy/commit/d12244ef2079526e17d7171d29dabf05c2c81814).

The first Models-only pilot has a separate [architecture decision](adr/0004-gallery-local-fracture.md). The wider World-level design below is not a claim of pilot support.

## 1. Decision: prepared fracture, local damage and ordinary rigid bodies

**Fundamental director freedom requirement (MANDATORY): The director may specify any characteristics of the future world at any level of abstraction, from global distributions to precise details of individual objects. Everything left unspecified is chosen autonomously by the engine within the given context, rules and constraints.**

The director may constrain a global construction/damage-resistance policy, a particular object's initial condition or one precise semantic part; builders choose unspecified seams, support and fracture preparation under the applicable material and structural context. Do not require the director to enumerate every fragment or bond. This generation principle does not allow a rule to fabricate past damage or bypass the authorized runtime action and event lifecycle.

Use a **graph of breakable connections between prepared pieces**. A builder knows how its object is constructed and can prepare plausible seams, geometry and support relationships. A shared mechanic selects and breaks connections, finds detached groups and updates the authoritative World. The physics adapter simulates those groups using ordinary rigid bodies. This is a local asset data structure, not a replacement for the semantic graph, a new global solver, or a separate ECS.

Use three distinct notions:

- **Damage:** accumulated degradation, normally local, which may or may not break a connection.
- **Fracture:** a connection or intact region fails and its associated surfaces become exposed.
- **Destruction:** a semantic outcome such as loss of function, detachment or collapse. It is not equivalent to deletion of the entity or disappearance of all geometry.

The director can express a normalized damage amount for convenient cinematic control, target a particular semantic part or point/region, or request a supported outcome. The same underlying mechanic handles partial and complete destruction. A blast visual, collision or other registered mechanic can provide a bounded damage request and a separate motion input. Visual effects do not themselves mutate the World.

Prefer natural construction seams first, optional precomputed procedural subdivisions second. Do not solve continuum stress equations, runtime arbitrary mesh booleans, finite-element fracture, soft-body tearing or voxelize every object in V1. These can be independent provider extensions later. No claim of engineering-grade structural prediction; the purpose is credible and controllable cinematic behavior.

## 2. Builder responsibility and asset construction

The object provider describes **how it is built**, not how a future scene must play out. Existing shape/style/material parameters affect the fracture recipe through the same resolved construction properties: a wooden chair uses joints and grain-aware splits; a steel chair uses different connections. Do not create a separate builder per destruction effect or style.

| Construction | First fracture representation | Example result |
| --- | --- | --- |
| Furniture | Existing structural parts plus optional local subdivisions | Detached leg, split seat, intact remainder |
| Window | Frame and pane; pane divided into bounded irregular closed shards | Missing glass with frame retained |
| Door | Hinge/latch attachments and segmented leaf where supported | Detached intact leaf or broken panel |
| Masonry wall | Bounded panel sections or masonry clusters; optional finer interior partition | Local opening and retained wall |
| Building | Floor/roof/wall/support sections and explicit inter-section connections | Partial collapse or coherent ruin |
| Bridge | Deck/support sections with connection and support ports | Missing span and invalidated traversal |
| Vehicle/ship | Hull sections, modules, attachments and local panels | Detached panel, loss of a module, broken body |
| Tree/rock | Branch attachments or volumetric subdivisions | Broken branch or split rock |
| Terrain/cave | Optional registered feature-specific topology-edit provider | Bounded changed volume with shared-boundary validation; not required by rigid fracture V1 |

A builder can use ordinary geometry helpers: split along construction joints, generate block/plane cuts in a local solid, or use bounded seeded Voronoi cells clipped to simple closed volumes. Prefer stable construction-local keys to cell enumeration order. For imported/authored meshes use curated fracture assets or validated offline preparation; an arbitrary open triangle soup is not automatically fracturable. Preserve recognizable intact silhouettes and materials (P12), texture mapping and named part keys.

A seam is not necessarily a visible crack. The intact mesh can remain a single draw-friendly surface or batched set. Its alternative pieces have matching external surfaces and paired interior faces that become visible only where a connection opens. Prepare valid normals/tangents, cap UVs and appropriate interior PBR materials (wood cross-section, masonry core, glass, metal). A shader-only crack is optional presentation, not evidence of a hole. Pieces must have valid positive mass/volume or an explicit thin-shell mass approximation, consistent local pivots, collision proxies, no unexplained gaps or overlapping solid volume. Internal faces may coincide at a seam but must not cause intact-state z-fighting.

**Mandatory solid-section gate.** Follow the [pack-wide fracture and section-material contract](../asset-packs/AGENTS.md#8-continuous-solid-fracture-and-object-specific-section-materials). Nominally solid areas have no implicit cavities when exposed: internal face material, support and optical coverage remain local, continuous and signed by the provider. Reuse common procedural methods but author the cut texture for the specific object; never copy the Venator texture into another builder. Reveal a truly modeled interior where the breach meets it, preserving authored rooms, openings and separate panes. An exterior-only proxy is not evidence of an empty void inside stock that should contain equipment or structure. Check repeated cuts and post-detachment optics independently of the intact render.

### 2.1 Lazy preparation and granularity

Keep a small pinned **fracture recipe** (or authored resource reference) with an optional coarse index for a destructible asset. The recipe is reproducible from provider/schema version, committed geometry parameters, seed and canonical key scheme. It may be prepared with the intact asset, independently in a worker, or on demand before an action becomes ready. No permanent full mesh copy per instance; no dynamic body per intact fragment. Share immutable artifacts and keep mutable damage per instance.

Choose a finite first partition at the advertised fidelity. A piece can later expose a nested recipe that splits only that piece; child keys derive from the parent and recipe version. The parent and children never simultaneously contribute mass, collision or rendering. Refinement must preserve exposed boundary geometry, existing damage/support/contact meaning and parent lineage. If this cannot be verified, do not refine that piece. V1 can use a flat partition or two fixed levels; no mandatory arbitrary recursive fracture.

For large structures, compose coarse construction sections from existing building and layout outputs. Keep a coarse support graph spanning the relevant structure even if fine meshes/interiors are cold; require a bounded validated closure for any load-bearing section whose failure may propagate. Generate fine pieces only near actual damage or requested shots. An exterior facade does not require the furniture or rooms behind it to be generated in advance. If the coarse plan lacks sufficient evidence for a specific collapse, prepare only the required dependency closure or report not ready/unsupported rather than inventing structural facts.

## 3. Minimal SDK and state contracts

Extend the existing generated descriptor with a mandatory explicit fracture policy for Stage 1 providers and a versioned fracture reference/descriptor for applicable destructible assets. Reuse existing coordinate, material, collider, semantic part, property, capability and asset-resource types. The following pseudocode illustrates the minimum information, not frozen field names.

```ts
interface FractureDescriptor {
  readonly recipe: PinnedRecipeRef;
  readonly pieces: readonly FracturePiece[];
  readonly bonds: readonly FractureBond[];
}
interface FracturePiece {
  readonly key: PieceKey;
  readonly localPose: Pose;
  readonly bounds: Bounds;
  readonly geometry: GeometryRef;
  readonly collider: ColliderRef;
  readonly mass: number; // kg, positive
  readonly partKeys: readonly SemanticPartKey[];
  readonly childRecipe?: PinnedRecipeRef;
}
interface FractureBond {
  readonly key: BondKey;
  readonly a: PieceOrSupportPort;
  readonly b: PieceOrSupportPort;
  readonly seam: LocalRegionRef;
  readonly resistance: number; // positive normalized damage capacity
  readonly role: "attachment" | "support";
}
interface FractureState {
  readonly recipe: PinnedRecipeRef;
  readonly bondWear: ReadonlyMap<BondKey, number>; // sparse; [0, 1]
  readonly brokenBonds: ReadonlySet<BondKey>;
  readonly groups: readonly PersistentFragmentGroup[];
}
```

| Data | Why needed |
| --- | --- |
| Pinned recipe and stable keys | Deterministic rematerialization, identity, save compatibility and deduplication |
| Piece geometry, pose, bounds | Render the actual remainder and locate local damage independently of render LOD |
| Collider and mass (plus derived/explicit center of mass and inertia) | Real collisions and plausible rigid motion without simulating render triangles |
| Semantic part coverage | Determine which functional parts survive, move, detach or become unavailable |
| Bond endpoints and seam region | Identify connectivity, local damage targets and newly exposed surfaces |
| Resistance and attachment/support role | Different construction strengths and structural failure; no asset-name switch in core |
| Explicit support ports | Grounded/anchored structures, inter-entity connections and moving support frames |
| Sparse wear and broken bonds | Repeated hits and persistent partial damage; absent wear defaults to zero |
| Persistent groups and lineage | Restore actual detached/settled geometry, transform, ownership and semantic references |

Use existing typed extensions for additional material response, directionality, flexible joints or specialized deformation only when a concrete provider requires them. A support port resolves to a specific foundation, connected structural element or parent attachment in a declared frame; never treat every intact wall as anchored. Cross-entity connections have one canonical owner and stable ID; no mirrored mutable copies. Validate endpoint existence, frame transforms, finite inputs, positive resistance, geometry bounds, key uniqueness, connectedness where required and compatibility with pinned parts and LOD. Broken bonds have wear 1; authoritative state must not disagree with the graph. Explicit repair is a future registered action, not a reset performed by generation.

A piece is not automatically a World entity. A connected group is ordinarily a compact structural record with a runtime body. Existing independently identifiable doors, engines or other entities keep their original identity when detached. New meaningful fragments acquire stable World identity only when required by interaction, observation, inventory or a durable reference; use the existing authorized promotion mechanism (B14). Retain source entity and piece lineage and historical references. Do not redirect a destroyed part to an unrelated replacement.

Use one canonical owner for damage state (World component/projection per P07). Expose derived integrity or damage summaries through the semantic registry. Do not store a second independent authoritative scalar alongside the bonds.

## 4. Director-facing damage and outcome contract

Expose discoverable registered mechanics, not builder calls or arbitrary JSON scripts. Names below are illustrative. A generic request may target an entity, part, point with radius, or a registered bounded region; a whole-entity target is simply a special region.

```ts
type DamageTarget =
  | { entity: EntityId; kind: "whole" }
  | { entity: EntityId; kind: "part"; part: SemanticPartKey }
  | { entity: EntityId; kind: "point"; point: FramedPoint; radiusM: number }
  | { entity: EntityId; kind: "region"; region: FramedRegion };
interface DamageRequest {
  readonly target: DamageTarget;
  readonly amount: number; // [0, 1], normalized severity of this application
  readonly response: RegisteredDamageResponseId;
  readonly motion?: BoundedMotionInput;
}
```

Example: a glass pane is broken at a local point by a fictional cinematic effect.

```json
{
  "mechanic": "ApplyDamage",
  "target": {
    "entity": "window-17",
    "kind": "point",
    "point": {"frame": "window-17.local", "xyz": [0.15, 0.8, 0]},
    "radiusM": 0.35
  },
  "amount": 0.75,
  "response": "glass.brittle"
}
```

The caller may omit local targeting by selecting the whole entity. Part targeting resolves through actual geometry coverage; a ray/contact maps to the same framed target through a validated physics or semantic hit. Do not use mesh indices or unrelated world coordinates.

| Parameter | Meaning and necessity |
| --- | --- |
| target | Identity and scope of affected geometry; allows selective breakage and avoids damaging unrelated parts |
| amount | Relative per-application input in [0,1]; convenient cinematic control, not a percentage of volume lost or SI energy |
| response | Registered default or material response law (e.g. brittle, joint failure); converts normalized input into compatible local wear; not arbitrary director code |
| motion | Optional separate bounded direction/impulse/velocity policy expressed with explicit frame and units; controls fragment movement without implying a particular damage outcome |
| command/action identity, expected state, effect tick and authority | Existing command envelope, not duplicate fields; enforce idempotency, cancellation and causal ordering |

Define amount 0 as no new degradation, and repeated positive amounts as accumulating wear. Amount 1 is the maximum permitted ordinary application in its selected scope, **not an unconditional guarantee of total collapse**. A different material or support topology may survive. Local damage outside the target must arise only from a registered propagation/support/contact effect. Hard restrictions such as protecting a named part are plan constraints and runtime checks, not arbitrary invulnerability flags.

When the director wants a precise outcome, use the existing goal/action pipeline: for example, request a passable opening through a wall, a door detached, or a structure collapsed while another entity remains functional. Discover supported outcome mechanics and target geometry. Preflight bounded compatible bond selections on a provisional graph, check structural and spatial evidence, execute through the registered action, and report the actual postcondition. An explicitly authored cinematic break/collapse mechanic may select an authorized feasible failure set, rather than guessing a normalized amount repeatedly. It still respects protected constraints, actual support and capability contracts; no teleporting pieces or rewriting history. If no feasible witness is found, return classified feedback. A prediction is not a completed outcome.

Static genesis can request an already damaged object (e.g. ruin or wreck) with consistent pinned state, geometry, supports and causal policy. Existing entities change only through authorized actions/events (F10/N03). A rule may derive that a provider must support local fracture, but may never execute a destruction command as a side effect of generation.

## 5. Common fracture algorithm

### 5.1 Select and degrade bonds

At the effect tick, resolve target and current geometry in the correct local frame, including moving pieces and already detached groups. Revalidate identity, authority, protection, readiness, expected revision and bounded resource allocation. The target may have moved or ceased to exist since preflight. Select candidate intact bonds with a spatial index or part-to-piece map, using actual seam/region overlap or distance. For whole-entity targeting visit the bounded relevant graph in stable order.

A simple default response for a normalized hit uses a nonnegative falloff weight w in [0,1] and a positive provider-calibrated resistance r. For each eligible bond:

```text
wearNew = clamp(wearOld + amount * w / r, 0, 1)
break if wearNew >= 1
```

For a point/region, a linear distance falloff is sufficient initially; for a whole target w = 1. The response definition specifies its metric, radius behavior, numeric tolerance and resistance calibration. This is a dimensionless game/cinematic wear model, not a physical force or engineering failure calculation. Material-dependent response is data or a registered bounded pure evaluator. Use canonical numeric policy and sorted keys; optional visual variation has a derived seeded stream. Never add unbounded random breakage or confuse damage with impulse.

If a provider has no internal fracture capability it may support ordinary whole-object detachment or appearance change instead, explicitly advertised as such. Do not quietly replace requested structural damage with a decal or a disappearing mesh.

### 5.2 Separate groups and approximate support

1. Apply selected bond breaks to a provisional graph. Find connected components by BFS/DFS over surviving bonds, including resolved external attachment/support edges. Treat fixed support nodes as boundary conditions rather than joining unrelated bodies into a single dynamic group through the entire terrain.
2. For a free object, every connected component is a rigid island; the intact object is one island. An attachment to an independently moving entity keeps the declared relation/constraint rather than making it static. For a structure, an island with a valid foundation/support path can remain supported; an island with no such path is detached and becomes dynamic (or an explicitly approved abstract result).
3. V1 uses connectivity-based collapse. It does **not** infer real load-bearing adequacy from mere graph reachability. Where a fixture needs a partially supported floor to fail, use an explicit bounded provider support rule, e.g. a section requires a minimum count of distinct valid supporting ports. Re-evaluate affected sections in stable rounds, applying only monotonic additional failures up to a work budget. Anchored cycles without a path to an external valid support do not support themselves. Validate support dependencies against the existing coarse structural plan. If closure exceeds the budget, pause/defer or report a classified failure; do not commit a half-resolved result as a proven collapse. More accurate load redistribution is an optional future specialist.
4. Compute resulting intact remainder and detached groups, affected parts, supports, colliders, topology changes and required simulation resources. Check that every active piece belongs to exactly one group and total mass is conserved except explicitly authorized removal/abstraction. Build a canonical group signature from sorted source piece keys within the pinned instance/recipe. A surviving independent entity keeps its ID. Record split lineage in the accepted outcome so retries, rebuilds and changes in traversal order cannot create another group or another entity for the same split.
5. Prepare replacement resources within the shared byte/body budget. Commit all affected bonds, groups, [initial motion](#71-recovery-between-split-and-settlement), support/attachment changes and the deduplicated outcome in one F11 batch. On publication mark old query/navigation and collision coverage dirty over the old and new envelopes, including shared boundaries. Gate affected live steps until the fenced adapter transition is safe. Install each surviving collider once and release old reader leases. A late intact LOD, a canceled job or a failed GPU upload cannot restore a collider or reapply the impulse. The [Stage 1 fixture](STAGE_1_WORLD_GENERATOR_PLAN.md#cross-system-window-fixture) specifies the ordering and independent probes.

For a graph with V pieces and E connections, a full connectivity pass costs O(V+E); use affected subgraphs where safe. V1 bounded support propagation may require multiple passes. Do not use one live physics constraint for every intact seam. Use actual physics constraints only for meaningful articulated or flexible attachments. For rigid pieces, a connected group is normally one compound body. Validate any residual support and constraints after splitting.

Example (schematic, not a structural engineering model):

```text
             roof R
             /    \
         wall L   wall H
            |       |
          support  support

  Break one local panel: R, L, H may remain supported.
  Disconnect one wall: that wall/panel may detach; remaining
  path can keep R supported if its declared support rule allows it.
  Disconnect all required paths: roof/upper island detaches.
```

### 5.3 Rigid-body activation and motion

Use the shared [Physics V2/Havok adapter](PHYSICS_PLAN.md) implemented in T05p; verify the pinned SDK and target device. Prepare simple convex hulls, boxes or compound shapes per group; static residual geometry can use appropriate static mesh colliders. Reuse shape resources when safe. Retire replaced colliders and bodies before new ones participate in the same step. Keep body activation, mesh swap, contact invalidation and navigation updates coherent at the barrier. A static building need not have bodies for every seam, and a dynamic intact item does not require multiple active fragment bodies.

At separation compute group transforms, mass, center of mass and inertia from its pieces. Inherit the parent motion: in a common inertial frame the initial velocity at the new center is vParent + omegaParent cross (centerNew - centerParent), before additional impulses. Include parent frame motion and angular terms exactly once (N06). Apply bounded authored or contact-derived impulse once; do not independently choose arbitrary high velocities for every fragment. For a modeled impulse distribute a bounded total across eligible groups, keep angular response consistent with application points and document approximation. A detached unsupported static section can simply fall under gravity; in zero gravity it must not fall in an invented global down direction. Do not inject new energy merely because amount is high.

Physics computes trajectories, contacts, gravity and settling; no need to precompute all shard trajectories. A deterministic cosmetic particle trajectory is suitable only for non-interactive dust or tiny fragments. Camera-only presentation may not establish blocking geometry, injuries or other World facts. A director needing exact debris landing or actor survival uses bounded preflight and checks actual outcomes; no cross-device bitwise Havok replay assumption.

Use post-step bounded collision observations to feed a registered contact damage mechanic when enabled. Deduplicate contact pairs/ticks, threshold insignificant contacts and cap cascade work. Do not reapply the same impulse as a damage feedback loop or call recursively from physics callbacks. Gameplay effects from collision require an authorized simulation policy. Real effects and particle/audio cues have separate lifecycle and provenance.

Reference implementation documentation: [Babylon Physics V2](https://doc.babylonjs.com/features/featuresDeepDive/physics), [collision shapes](https://doc.babylonjs.com/features/featuresDeepDive/physics/shapes), [rigid bodies](https://doc.babylonjs.com/features/featuresDeepDive/physics/rigidBodies). These confirm available backend primitives, not that a Scenurgy fracture implementation exists.

## 6. Semantics, functionality and spatial topology

Stable semantic parts are the bridge between geometry and behavior. Use entity ID + part key; map each key to covered pieces and a declared minimum functional condition. A handle can detach with the door; a wheel can remain an existing independent entity; a tabletop spanning two pieces may no longer be a usable support even when both pieces exist. Part capability evidence can depend on required geometry, attachments and support, not a universal damage threshold.

Expose discoverable typed properties/relations through the existing semantic catalog, for example:

| Property / query | Meaning |
| --- | --- |
| fracture capabilities | Supported local/global scope, refinement, outcome mechanics and quality/evidence |
| damage summary | Derived [0,1] weighted degradation over the declared bonds, clearly scoped to recipe/part; useful for director/UI, not truth of function |
| integrity | Existing catalog structural condition, with registered mapping or independent explicit owner; not a duplicate of cosmetic damageAppearance |
| part availability/attachment | Present, attached, detached, unusable or removed; current pose/support and historical reference remain distinct |
| support/connection state | Actual surviving connections and validated support, used by mechanics and readiness |
| actual opening/traversability | Geometry and navigation witness for a requested body/clearance profile, not a boolean inferred from fracture percentage |

Before a destructive transition, identify impacted reservations, running actions, semantic affordances, occupancy, contact/support and route witnesses. Publish the authoritative change and invalidate affected projections. The existing P08/P11 mechanisms must revalidate at effect time; do not silently cancel every unrelated action or retain invalid bindings. Actors standing on a detached floor receive actual contact/frame transitions or an explicitly registered abstract outcome, not implicit teleportation. A destroyed wall may make a new entrance only after collision clearance and navigation are validated; rubble can block it. A building can remain addressable as a ruin with historical identity. Removal/cleanup is a separate authorized lifecycle event.

If an already committed route or future room obligation depended on the lost structure, mark its witness invalid with causal revision, affected goal and repair options. Do not regenerate the original bridge or room to satisfy an outdated witness. Later generation inherits changed facts and can plan a repair or alternate path only through authorized intent. This is a concrete application of P11, not a second obligation tracker.

## 7. Streaming, interiors, save/load and offscreen effects

One canonical fracture state per entity/structure; streaming chunks are views, not owners of damage. For cross-chunk buildings use one structural plan and canonical shared ports; a fragment crossing a chunk boundary retains identity and exactly one runtime body. Rebase frame transforms through existing N06 rules. Residency demand follows active groups, contacts, actors and camera as in N07. Do not unload an active support or body merely because the camera moved.

Keep intact coarse structure and fine fracture detail independently resident. A damage command on a cold wall may request a limited neighborhood of pieces, actual supports and relevant occupants. Prepare from pinned recipes, not a fresh seed. It must not create unrelated rooms or populate the collapsed interior afterward as though nothing happened. For an unseen room with durable obligations, record affected reservations/volumes and resolve invalidation at commitment. Later interior builders must read the latest structural footprint, openings, changed support, debris occupancy and actual authoritative facts. Existing named objects/actors are not erased by skipping their materialization. If a live scene exposes an unseen interior, the required visible/contact detail becomes a readiness dependency before the transition, subject to budget.

Detailed and abstract simulation cannot own the same fragment set simultaneously. An offscreen collapse is permitted only with director-authorized registered abstract mechanics, sufficient structural/topological evidence and an explicit fidelity contract. Persist the actual chosen break set, affected functions and supported ruin layout/proxy poses or bounded deferred witnesses. Do not claim unseen exact trajectories or detailed events; an active close-up requiring those details must use a detailed mechanic. Returning to a distant ruin realizes the recorded state, not an intact seed or a freshly chosen outcome.

### 7.1 Recovery between split and settlement

A crash can occur before the first physics step. Recover the latest durable journal even when a manual save would have been deferred. Keep manual saves at [safe barriers](IMPLEMENTATION_PLAN.md#authoritative-commit-and-recovery-f11). Event names below are illustrative.

1. **Split.** At the effect barrier, atomically publish `DamageApplied`, `FractureResolved` and the command outcome through F11. Record the normalized input, source, pinned recipe and partition, wear, broken bonds, group lineage, affected parts, supports, ownership and topology. For moving groups record a stable transition ID, `pending` state, tick, frame, pose and **post-impulse** linear velocity at the center of mass (m/s) and angular velocity (rad/s) in that frame (§5.3). Initialize bodies from those values on both first activation and recovery. Acknowledging the split establishes no landing pose.
2. **Motion.** Hold dependent durable effects until settlement or commit a coherent checkpoint of all affected bodies and dependencies in the same transaction as the effects. Stage 1 can isolate the moving groups and defer dependent writes. Keep live collision and optical readiness gated until the replacement resources agree. Check current geometry before declaring a route clear.
3. **Settlement.** At a later barrier recheck the pending transition ID, current group ownership, tick and F11 fences. Append `FragmentStateCommitted` once with `settled` state, measured final poses, cleanup, ownership and dependent results. An aborted write leaves the previous durable state in force. Fence late callbacks and preserve the original command outcome.

On restart, replay pure reducers first. For a pending transition rebuild all interacting groups from their latest common durable state, discard uncommitted motion and resume simulation. For a settled transition restore the recorded result directly. Never replay the command, impulse, sound or particles. No per-frame journal or identical numerical trajectory is required. If a pin is missing (F12), the contact set cannot be restored coherently, or recovery exhausts its budget, retain the committed split, gate affected use and report a recoverable failure. Never restore the intact body as a fallback.

## 8. Fidelity, budgets and realistic appearance

Bound recipe cells, graph work, prepared bytes, active dynamic groups, collision work, secondary effects and activation uploads through existing device-aware budgets. Example starting fixtures (not performance promises): a window with 12–24 coarse shards, a chair with 5–12 structural pieces, a small wall with 16–48 pieces; measure on mobile and desktop before setting defaults. A large structure can use coarse floor/section groups and refine only shot-critical sections. Share immutable meshes/shape data, use sleeping bodies and pooled cosmetics, and merge or bake settled groups only when semantic identity, collision and future interaction remain correct. Maintain an explicit cleanup policy; do not delete a meaningful fragment just to free a body slot.

Distinguish structural and presentation fidelity:

| Mode | What it may do |
| --- | --- |
| Intact/cold | Compact recipe, sparse state and coarse witness; no active fracture bodies |
| Local detail | Actual selected partition, colliders and dynamic groups in the relevant dependency closure |
| Coarse authorized outcome | Persistent coarse break set, ruin occupancy and capabilities; no detailed trajectory guarantee |
| Cosmetic | Dust, sparks, non-blocking chips, sound and crack appearance; no semantic/physics consequence |

If a required opening or interacting fragment cannot fit the budget, report ResourceLimit, defer to a bounded readiness window or negotiate an explicitly acceptable coarser outcome. Never convert required physical debris into cosmetic particles without authorization. Different render LODs must agree on actual holes, support, destroyed parts and blocking volumes; cosmetic detail can vary. Repeated unload/load must not increase allocations or restore destroyed pieces. Capture fixed-seed before/after PBR screenshots and actual collision/navigation checks; review shadow discontinuities, cap material, UVs, visible cracks, clipping and settled appearance.

## 9. Worked thought experiments and feedback

These are test specifications, not executed tests. All actions use the same public mechanic registry and World event path.

**A — Partial window fracture.** An intact window has a frame entity/part and a prepared brittle pane. A director targets one pane location. Only eligible bonds accumulate wear; disconnected shard groups activate and the remaining glass keeps collision. A second hit accumulates wear against remaining pieces. The director gets actual damaged parts, opening evidence and whether the window is traversable for a specific body profile. A crack texture alone cannot satisfy the opening requirement.

**B — Chair loses one leg.** The leg-to-seat connection fails; the leg detaches with inherited body motion. The seat and other legs remain one group. Sit capability is re-evaluated against the provider's remaining stable-support condition; an occupied chair produces actual support/contact effects under the authorized policy. A held chair retains its grip if the grip-bearing piece survives and the remaining attachment is valid. Nothing assumes all damaged chairs instantly vanish.

**C — Partially collapsed building.** A director asks for a fictional building section to collapse while a named adjacent room remains usable. The provider advertises bounded structural sections and support ports. Preflight checks the requested failure set, protected room geometry and actual shared support. If compatible, the action applies the selected break set and lets detached groups fall. Remaining structure, debris occupancy, actor support, doors and nav paths update. The protected room is not made magically indestructible; if the constraints cannot coexist the engine reports the conflict. A shell spanning chunks A/B owns one state. Cold furniture is not invented for the destroyed volume. On return after saving, the same ruin and meaningful settled fragments exist.

**D — Moving spaceship.** A local hull section detaches while the ship translates/rotates. The new group inherits velocity and angular motion in the common frame; the remaining hull keeps its named identity. A damaged doorway does not automatically imply pressure loss: if the pack implements atmosphere and actual breach connectivity, its registered mechanic may derive subsequent effects. Otherwise report the missing capability. No universal hard-coded spacecraft branch.

**E — River-city courier regression extension.** [E2E-001](tests/E2E_001_RIVER_CITY_COURIER.md) currently closes a bridge through a gate/control fixture, not structural destruction. Preserve that original test. Add a separate variant where a registered destruction mechanic changes a span at the authorized effect tick while the courier is still on the safe approach. Invalidate the traversability witness and related action before crossing; director negotiates another route. Unload both chunks, restore and revisit; the span remains broken and the route stays invalid until an actual repair or alternate path is authorized. Exercise P11 and N06/N07 without pretending the original gate fixture verifies fracture.

Illustrative response after a committed effect (actual statuses/schema follow the mechanic and existing protocol):

```json
{
  "actionStatus": "effectCommitted",
  "target": "window-17",
  "brokenConnections": 4,
  "detachedGroups": 2,
  "affectedParts": ["pane"],
  "capabilityChanges": [],
  "traversal": {"status": "needsValidation"},
  "settlement": "running",
  "fidelity": "localDetail"
}
```

Distinguish accepted request, prepared effect, committed fracture, runtime-ready geometry, ongoing motion, settled state and verified outcome. Return NoProvider for unsupported fracture/response, invalid or contradictory target/requirements for conflicts, stale/current-state mismatch for changed prerequisites, bounded exhaustion/resource limits for unfinished work, and adapter/runtime failure where appropriate. Use the existing classified diagnostics, not an independent error taxonomy. A predicted opening is never a completed passage.

## 10. Implementation sequence and verification gates

**Stage 1 (M0–M3), mandatory:** implement the [builder construction contract and G20–G23](STAGE_1_WORLD_GENERATOR_PLAN.md#builder-owned-construction-optics-fracture-and-lod-mandatory). Providers describe applicable seams, pieces, bonds, support/attachment and semantic coverage at construction time, with explicit policy for unsupported cases. Pinned lazy fine-fracture recipes are sufficient; eager fragmentation of every instance is not required. Deliver a shared flat-graph mechanic on pane, chair and small wall: local/repeated/whole damage, partial and complete failure, actual collision/rigid groups, optical and support updates, minimal authorized event-backed commit and safe restore. Validate scoped D01–D05, D07, D09–D10 assertions; advanced runtime and cross-chunk cases remain later gates. Do not advertise unsupported capabilities.

**After M4 action/physics foundations, at M7, extend the Stage 1 baseline:**

1. Reuse the validated Stage 1 flat graph, group lineage and pane/chair/wall fixtures when introducing live action scheduling. Run existing tests through the real action lifecycle and check effect-time authority.
2. Extend rigid-body, material-cap and motion checks to occupied supports, articulated attachments and moving frames.
3. Check capability invalidation and actual action interruption against P08/P11 before claiming a live dependent action is safe. Extend safe-point restore to the new action state.
4. Add composite cross-chunk structures, richer support-port rules, lazy fine preparation, bounded coarse offscreen outcomes and budget/quality controls.
5. Expand provider coverage as needed. Introduce more realistic deformation, fatigue, terrain editing, arbitrary cuts or flexible connections only as independent validated extensions.

| Gate | Required executable oracle |
| --- | --- |
| D01 — Builder geometry | Intact and reconstructed piece exterior agree; caps, normals, materials, finite valid colliders and mass/pose checked; fixed-seed visual review. Reject invalid descriptors. |
| D02 — Local and repeated damage | Zero is no-op; repeated partial wear, local scope, whole target, strong surviving bond, deterministic canonical key order and idempotent command retry. |
| D03 — Connectivity/support | Fixture graph separates exact groups, mass accounted once; ungrounded cycles detach, retained support stays, provider minimum support rule works; bounded cascade termination. |
| D04 — Body transition | No old collider/body remains active with replacement; correct inherited linear/angular velocity, zero-gravity case, exactly-once motion and settled pose; adapter failure leaves non-ready recoverable committed facts. |
| D05 — Semantic/function | Missing leg, pane and door/handle exercise coverage, identity and capability truth; actual clearance and rubble check; occupied support and interrupted actions respect P08/P11. |
| D06 — Structure/chunks | Cross-chunk partial and full collapse, protected room conflict, canonical port ownership, no duplicate bodies, correct lazy interior generation and route witness invalidation (E2E-001 variant). |
| D07 — Save and replay | In T06d interrupt the journal before split, after split before activation, after the first step, and immediately before and after settlement commits. Repeat in T10a with fresh pages and IndexedDB (G22/PHY04). Verify intact, pending or settled state as appropriate, stable lineage, a single outcome on duplicate delivery, stale callbacks rejected, missing pin recovery, safe saves and no repeated impulses or resurrection. |
| D08 — Budget/offscreen | Force caps on bodies, graph work and bytes; authorized coarse outcome persists; camera movement does not unload live contacts; no unapproved cosmetic downgrade; resource accounting and cleanup. |
| D09 — Provider interoperability | Two independent object providers and one composed structural provider use identical mechanic/adapter interfaces; style variation preserves valid seams; no type-name conditionals in core. |
| D10 — Browser/Studio | Playwright deterministic camera/seed fixtures, before/after screenshots and actual physics/nav assertions; inspect cap PBR, gaps, rubble, LOD and reload; benchmark on representative desktop/mobile budgets. |

Instrument recipe preparation, candidate selection, graph work, broken-bond count, groups, support invalidation, adapter transition, settling, budget decisions and restore using the existing telemetry facade. Include command/entity/revision/tick and provider version; avoid per-fragment per-frame spans. Unit/property tests plus scripted director integration and browser visuals are required before runtime verification.

## 11. Limits and open decisions

The recommended first implementation is deliberately not a general fracture simulator. Connectivity and simple authored support rules can look convincing but cannot predict real-world structural failure; brittle, ductile, fabric and terrain behavior may need different registered providers. Exact artistic fragmentation density, material calibration, partition algorithm, numeric policy, support rule schema and mobile physics budgets must be measured. Detailed rigid fracture cannot guarantee that every requested object will shatter in every possible shape. Unsupported requests remain explicit; do not close the architecture to more capable algorithms.

The principal integration risk is divergence between fractured geometry, World facts, actual colliders and surviving semantic/navigation commitments, especially after cross-chunk streaming and restore. Track this in [P13](PROJECT_ISSUES.md#p13), with overlaps F12, P07, P08, P11 and N06/N07. This plan proposes a solution; only actual gates establish implementation correctness. No existing issue is marked resolved here.
