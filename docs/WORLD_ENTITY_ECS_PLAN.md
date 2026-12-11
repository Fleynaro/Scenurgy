# Scenurgy — World Entities, Semantic Types, ECS and Extensible Mechanics

> **Status:** Architecture design direction; detailed contracts, SDK signatures and storage choices are proposals to validate. No implementation or executed tests are claimed.
>
> **Scope:** World identity, semantic classification, component composition, spatial hierarchy, relations, semantic parts, capabilities, mechanics, systems, generation, persistence and pack extension.
>
> **Companion documents:** [Engine implementation plan](IMPLEMENTATION_PLAN.md), [Semantic layer plan](SEMANTIC_LAYER_PLAN.md), [Spatial layout plan](SPATIAL_LAYOUT_PLAN.md), [Project issues](PROJECT_ISSUES.md). Preserve the adopted F03–F06, F10–F11 and N01–N08 contracts.

## Contents

1. [Architecture principles](#1-architecture-principles)
2. [Entities and identity](#2-entities-and-identity)
3. [Semantic type hierarchy](#3-semantic-type-hierarchy)
4. [TypeScript architecture](#4-typescript-architecture)
5. [Components and ECS](#5-components-and-ecs)
6. [Capabilities and mechanics](#6-capabilities-and-mechanics)
7. [Dynamic composition](#7-dynamic-composition)
8. [Spatial organization](#8-spatial-organization)
9. [Relations and context](#9-relations-and-context)
10. [Semantic parts](#10-semantic-parts)
11. [Generation and director integration](#11-generation-and-director-integration)
12. [Systems and action scheduling](#12-systems-and-action-scheduling)
13. [Authoritative state and persistence](#13-authoritative-state-and-persistence)
14. [Streaming and activity](#14-streaming-and-activity)
15. [Extensible asset packs](#15-extensible-asset-packs)
16. [Adversarial thought experiments](#16-adversarial-thought-experiments)
17. [Risks and verification](#17-risks-and-verification)
18. [Implementation sequence](#18-implementation-sequence)

## 1. Architecture principles

**Fundamental director freedom requirement (MANDATORY): The director may specify any characteristics of the future world at any level of abstraction, from global distributions to precise details of individual objects. Everything left unspecified is chosen autonomously by the engine within the given context, rules and constraints.**

Entity identity, typed properties, relations, semantic parts and scoped collections must permit sparse requests at arbitrary scales. No fixed containment depth or compulsory parent chain: an isolated room or a world with coarse regional distributions and a pinned chair part must use the same model. Provisional collection membership and count can remain symbolic until resolved; do not confuse unknown membership with empty membership or materialization with existence. Preserve explicit identities, committed state and mutation authority when the engine completes the remaining choices.

Use a hybrid architecture: open semantic types and a typed relationship graph for meaning and constraints, component composition for state, ECS-style systems for active simulation where justified, capability/mechanic contracts for behavior, and independent spatial and presentation subsystems.

**Types describe what an entity is. Components describe what state it has. Capabilities describe what it or its parts can do or support. Mechanics implement those capabilities. Relations describe how it participates in the world.**

Do not conflate semantic inheritance, TypeScript inheritance, spatial containment, part-whole composition, ownership, runtime component composition and resource residency. They are different structures. A city is located on a planet; it is not a subtype of Planet. A character equipped with a jetpack may fly without becoming a new software subclass.

The semantic core remains **Entity, Constraint and Rule**. Type declarations, relationship signatures, component schemas, capability contracts and solver roles are vocabulary or operational records, not new fundamental semantic abstractions. No RDF, separate template engine, fixed universal profile vector or second authoritative graph.

```mermaid
flowchart TD
    D[Director / player / Studio] --> API[World API]
    API --> GEN[Semantic planner / GenerationCoordinator]
    API --> ACT[Capability resolver / ActionScheduler]
    GEN --> TX[World transaction boundary]
    ACT --> SIM[Active ECS / mechanics]
    SIM --> TX
    TX --> W[Authoritative World and event journal]
    W --> Q[Semantic and spatial query projections]
    Q --> GEN
    Q --> ACT
    W --> RT[Runtime component projection / residency]
    RT --> SIM
    RT --> P[Presentation / Babylon adapter]
    SIM --> P
    SDK[Versioned asset packs / SDK] --> GEN
    SDK --> ACT
    SDK --> SIM
    SDK --> P
```

The diagram describes responsibilities, not mandatory packages, processes or services. Prefer the simplest implementation that meets actual requirements. Concrete genres, objects, builders and mechanics live in independent packs, including baseline content.

## 2. Entities and identity

World is the authoritative logical world/timeline and mutation boundary, not a Babylon Scene, level, planet or mandatory physical universe root. It can encompass one room, several disconnected spaces or multiple fictional universes. A universe itself may be a semantic entity when independently meaningful. A cinematic scene is an execution context in a continuing World, not a new world or owner of its participants.

An entity has a stable ID, committed type membership, typed properties, component state and relations. It need not have a transform, mesh, body or active ECS row.

Illustrative contracts; all code examples in this document are conceptual, not frozen SDK signatures:

```ts
type EntityId = string;
type TypeId = string;
type ComponentId = string;
type CapabilityId = string;

interface EntityRecord {
    readonly id: EntityId;
    readonly types: readonly TypeId[];
}

interface EntityRef {
    readonly entity: EntityId;
}

interface PartRef {
    readonly entity: EntityId;
    readonly part: string;
}
```

The World/timeline scope is explicit at API and persistence boundaries. Never silently bind a reference to a different timeline or reuse a durable ID for another object. Runtime slot IDs and generation counters may reject stale handles; they are not durable identity. Keep resolved committed membership separate from provisional type domains, role variables and branch-local identities. Preserve F03 existential binding and distinctness; rule firing does not itself allocate a committed entity.

A catalog design can realize many entities. Where a pack declares a named individual, World also owns the unique binding of (continuity instance, qualified subject key) to a durable entity on that timeline. Commit this with genesis and keep a tombstone on destruction. Copy the binding as of the fork checkpoint on a new continuation and fence the parent timeline. A display name, chosen provider, asset hash, current frame or mesh count cannot establish uniqueness. Query and reuse across cold chunks through the same authoritative projection. See [setting and subject resolution](SEMANTIC_LAYER_PLAN.md#521-resolving-a-setting-design-and-named-subject).

| Concept | Representation |
| --- | --- |
| Planet, building, tree, vehicle, character, item | Entity when independently meaningful |
| Room, forest, river, district, abstract space | Entity when referenced as a distinct location |
| Faction, family, organization, fictional law or currency | Entity when independently identifiable; otherwise typed value/vocabulary |
| Type, component schema, relation signature, capability declaration | Registered metadata |
| Seat, handle, tabletop, contact point | Semantic part, optionally entity-backed |
| Role variable, constraint domain, solver branch | Provisional planning record |
| Frame, chunk, mesh, physics handle, LOD | Spatial/runtime/resource record |
| Action, scene, reservation, control lease, command result | Operational record with its own lifetime and identity |
| Event, fact, belief, disclosure | Typed record with provenance and relevant time scope |

Do not make every triangle or intermediate value an entity. Unknown, absent, provisional, committed, destroyed and unloaded must remain distinct. Preserve historical references on destruction/removal; unloading never implies deletion.

## 3. Semantic type hierarchy

### 3.1 Open, namespaced vocabulary

Use a versioned acyclic directed graph of semantic type declarations. Multiple parents and compatible cross-classification are allowed. Validate cycles and incompatible schemas; compute transitive membership. Explicitly declare mutually exclusive families where needed. Inherited mandatory restrictions intersect; scoped defaults follow the existing semantic rule precedence, not arbitrary parent order. Types and ordinary guarded rules express coherent alternatives.

Illustrative baseline taxonomy (not an exhaustive or hard-coded catalog):

```text
Entity
├── SpatialEntity
│   ├── Location
│   │   ├── Universe / Galaxy / StarSystem / SpaceRegion
│   │   ├── Planet / Region
│   │   ├── Forest / Desert / Ocean / River
│   │   ├── Settlement → City / Village
│   │   └── Room / Corridor / Cave / Dungeon
│   └── PhysicalObject
│       ├── Structure → Building / Bridge
│       │   └── Building → House / Tavern / Castle
│       ├── Actor → Character / Creature
│       │   └── Human / Animal / Robot (where compatible)
│       ├── Vehicle → Car / Train / Ship / Spaceship / Aircraft
│       ├── Item → Furniture / Clothing / Tool / Weapon / Food
│       ├── Machine
│       └── NaturalObject → Tree / Rock / Plant / CelestialBody
├── SocialEntity → Faction / Family / Organization / Government
└── ConceptualEntity → Language / Currency / Law / Religion / Culture
```

Indentation denotes illustrative subtype classification, not physical containment. Planet may be both CelestialBody and Location; Tavern may be Building and Location; Spaceship may be Vehicle and Location; Robot may be Character and Machine. A living house may be Building and Actor. A flying car may satisfy both Car and Aircraft contracts when compatible. Not every robot is an actor, and not every actor is biologically alive.

```ts
defineType("base:Spaceship", {
    extends: ["base:Vehicle", "base:Location"]
});
defineType("fantasy:Dragon", {
    extends: ["base:Creature"]
});
defineType("fantasy:LivingHouse", {
    extends: ["base:Building", "base:Actor"]
});
```

Human, Planet, Chair and Building are pack-defined vocabulary, not hard-coded core classes. Abstract types can be queried even if no provider directly materializes them. Type membership does not automatically prove geometry, component installation or capability implementation.

### 3.2 Roles and traits

Occupation, equipment, age, culture, emotion, faction, style and ability usually work better as typed properties, contextual roles, relations and capabilities than as a subclass for every combination. Bartender, driver, passenger, witness and owner are often contextual roles. A stable occupational type may be useful where explicitly declared, but a job change must not replace identity. Preserve intrinsic design, origin and live context separately (F02).

### 3.3 Software inheritance

Avoid Entity -> PhysicalObject -> LivingObject -> Character -> Human -> Soldier -> FlyingSoldier. Composition prevents combinatorial class growth and enables dynamic change. Small implementation interfaces or ordinary inheritance are fine where useful; semantic classification must not depend on JavaScript instanceof.

## 4. TypeScript architecture

Proposed responsibilities, not mandatory one-class-per-row implementation:

| Class/interface or service | Responsibility |
| --- | --- |
| World, WorldTransaction | Authoritative state, clock, revision and mutation/effect boundary |
| EntityStore, EntityRef | Stable identity, lookup, lifecycle and references |
| TypeRegistry, RuleRegistry | Vocabulary, subtype queries and rules |
| ComponentRegistry, ComponentStore | Versioned schemas, data ownership and component queries |
| RelationStore | Typed edges, relation queries and projections |
| CapabilityRegistry, MechanicRegistry | Contracts, discovery, compatibility and applicability |
| SystemScheduler | Active system scheduling and declared access |
| ActionScheduler | Lifecycle, channels, dependencies, reservations and cleanup |
| FrameGraph, SpatialIndex | Reference frames, spatial queries and transitions |
| GenerationCoordinator | Joint semantic/provider/spatial planning and verification |
| AssetRegistry | Providers, manifests, recipes, resource and version resolution |
| EventStore | Ordered durable events, snapshots and restore |
| PresentationRuntime | Babylon meshes, physics adapter, animation and audio |

Merge closely related responsibilities until a demonstrated boundary justifies separation. Registries can share a catalog service; indexes may share storage. The renderer is not a domain store. The director uses typed World/action APIs, not raw ECS mutations.

## 5. Components and ECS

An entity is identity; a component is typed data; a system processes matching active component sets. A mechanic implements a capability or authorized process. Component schemas declare namespaces, versions, units, validation, dependencies, ownership and lifetime. Persistent data is serializable; runtime-only handles remain behind local adapters. Components do not independently run animation, make network calls, mutate other components or advance the plot.

```ts
interface HealthComponent {
    current: number;
    maximum: number;
}
interface FuelStorageComponent {
    fuelType: string;
    amount: number;
    capacity: number;
}
interface FlightComponent {
    maxSpeed: number;
    maxAltitude: number;
}
```

Exact units and bounds belong to registered schemas. Not every semantic property needs an ECS component. Start with straightforward sparse/map storage; benchmark sparse sets, typed arrays or archetypes for actual hot paths. No external ECS library is selected or required for M1.

| Family | Candidate components or data contracts |
| --- | --- |
| Spatial | Transform, Bounds, ReferenceFrame, SpatialRegion |
| Physics | PhysicalBody, Collider, Mass, Joint, Velocity; shared [physics descriptor and adapter](PHYSICS_PLAN.md), native handles owned by runtime |
| Appearance | Appearance, AssetBinding, MaterialProperties |
| Anatomy | Skeleton, Anatomy, BodyParts, FacialRig |
| Movement | Locomotion, Flight, Swimming, Navigation |
| Condition/resources | Health, Damage, Energy, Temperature |
| Interactions | Grasp, Occupancy, Openable, Lockable |
| Items | Inventory, Equipment, Storage, Stackable |
| Machinery | Engine, FuelStorage, Battery, PowerSupply, Steering |
| Communication | Speech, Language, FacialExpression |
| Perception | Vision, Hearing, Perception, Knowledge |
| Environment | Weather, Gravity, Atmosphere, Biome |
| Provenance | GenerationRecipe, DesignContext, Provenance |

Some concepts are better represented by properties, relations, semantic parts, operational records or indexes. The table is an illustrative vocabulary, not a compulsory schema set.

| Entity | Example composition | Example capabilities |
| --- | --- | --- |
| Human | Transform, Body, Skeleton, Locomotion, Health, Inventory, Speech, Perception | Walk, Sit, Speak, Grasp, Smile |
| Dragon | Transform, Body, Skeleton, Locomotion, Flight, Health, FireBreath | Walk, Fly, Land, BreatheFire |
| Robot | Transform, Body, Skeleton, Locomotion, Battery, Speech, Damage | Walk, Speak, Grasp, Recharge |
| Car | Transform, Body, Engine, FuelStorage, Wheels, Steering, Seats, InteriorSpace | Drive, Brake, Refuel, Enter, Exit |
| House | Transform, Structure, InteriorSpace, SemanticParts, Damage | Enter, Exit, ReceiveDamage |
| Chair | Transform, Body, SemanticParts, Occupancy | SupportSitting, BeMoved |
| Planet | ReferenceFrame, Gravity, Atmosphere, TerrainRecipe, OrbitalMotion | Host locations and relevant environmental processes |
| Rock | Transform, Body, Appearance | Support, BeMoved if physically appropriate |
| Faction | Membership, name, resources and policy | Registered social actions |

Actual capabilities require compatible mechanics and evidence. A decorative chair must not claim usable seating. A rock does not need speech, inventory or health merely because those components exist.

## 6. Capabilities and mechanics

### 6.1 Contracts and implementation

A capability is a semantic interface describing an operation or affordance, including participant roles, arguments, effects/results and required realization evidence. A mechanic implements the contract. An action is a particular authorized execution with participants, resources and lifecycle. A system may process many such actions; it is not required for every mechanic.

| Capability | Example implementations |
| --- | --- |
| MoveTo | Walking, swimming, flying, wheel motion |
| Speak | Human speech, robot synthesis |
| Open | Hinged/sliding door, hatch, lid |
| Attack | Melee, weapon, registered magical effect |
| Enter | Building entry, vehicle boarding, portal traversal |
| Fly | Wings, propulsion, magic, equipped item |
| Illuminate | Candle, lamp, magical object |
| Sit | Actor movement/pose plus target seat affordance and contact |

High-level delegation is permitted only when the actual effects and guarantees satisfy the requested contract. A chair supports sitting while a character performs Sit; capabilities can involve several entities and semantic parts.

### 6.2 Capability truth and readiness

| Level | Meaning |
| --- | --- |
| Supported | Compatible semantic/structural binding and required realization evidence, with an implementation in the pinned catalog |
| Available | Implementation and resources are currently usable or can be prepared under the declared activity/residency policy; unavailable/unknown has a reason |
| Executable | A concrete invocation with actual arguments passes present preconditions, authority, resources and interaction checks |

Executable is not a future success guarantee. Revalidate at action/effect time. A car supports driving but may lack fuel; an openable door can be locked; a usable seat may be occupied. Distinguish unavailable package, unknown condition, unloaded collider and proven incompatibility. Discovery should work for cold entities without claiming readiness.

A hard generation requirement must state its guarantee level and evidence scope. Do not copy capability flags into builder output without actual registered implementations, valid bindings, parts and realization evidence. This contributes to F01, which remains open.

### 6.3 Mechanic registration

```ts
defineMechanic({
    id: "base:HingedDoorMechanic",
    implements: ["base:Open", "base:Close"],
    requires: ["base:Hinge", "base:Openable"],
    actions: {
        open: openDoorAction,
        close: closeDoorAction
    }
});

interface OpenableComponent {
    fraction: number;
    locked: boolean;
}
```

A complete mechanic contract declares role/part bindings, schemas, component requirements and conflicts, applicability, read/write/effect domains, control channels, reservations, cancellation/cleanup, event and presentation bindings, quality/activity requirements and version. Use the shared ActionScheduler and checked effect interface.

Resolution enumerates compatible implementations and binds participants. Select deterministically or via explicit preference, report meaningful ambiguity, pin the chosen implementation during execution and do not silently substitute different behavior. Validate authority and actual preconditions at acceptance and effect time.

OpenDoor reserves appropriate parts, checks reachability and lock state, coordinates actor movement and hinge physics, then commits actual outcomes. A jammed door may stop partially open; action failure does not erase prior committed effects. Restore does not replay its animation.

## 7. Dynamic composition

Entity identity is independent of its component set. Characters can acquire equipment, learn magic, lose anatomy, receive prostheses and undergo transformations without replacing their IDs.

| Change | Representation |
| --- | --- |
| Equip jetpack | Separate item with fuel/thrust and equipment relation; compatible actor/item mechanic supplies flight |
| Remove jetpack | Authorized removal of equipment binding; invalidate dependent actions/capabilities |
| Learn spell | Actual skill/resource/knowledge event, enabling registered spell mechanic |
| Lose hand | Anatomy/damage event; invalidate grip/contact bindings and dependent actions |
| Attach prosthesis | Separate entity or part binding; verify compatibility and restore/extend capabilities |
| Become vampire | Explicit mechanic changes authorized type membership, parts and state; preserve ID if intended |

Capabilities may derive from own components, parts, equipment, another usable entity or the environment. Track actual source/dependency bindings. Removing one of two independent compatible sources must not remove the other. Do not copy a jetpack's fuel into its wearer just to expose flight.

Validate coupled structural changes, schema dependencies, relations, references and authority atomically. Avoid transient invalid combinations such as a removed hand still holding an object. Generation rules cannot automatically mutate existing committed entities when a guard changes.

If a running action loses a prerequisite, fence obsolete callbacks and apply the declared interruption, handoff or supported replan policy, preserving committed effects and releasing resources safely. Loss of flight does not guarantee a safe landing. Coordinate with F10 and N04. Track this proposed lifecycle contract in [P08](PROJECT_ISSUES.md#p08).

Type transitions, splitting, merging and replacement require explicit identity semantics. Split objects may need new IDs and provenance; transformation can preserve identity. Never merge identities simply because properties or types match. Retired references must be explicit, not silently retargeted.

## 8. Spatial organization

### 8.1 Instance hierarchy

```text
World (logical boundary)
  Universe / StarSystem / Planet / Region
    Forest / Tavern / MainHall
      Bartender, Chair, Table
    City / Building / Room
    Cave / Tunnel / Chamber
  DeepSpaceRegion / Spaceship / Deck / Cockpit
    Pilot, Seat, Console
```

This illustrates possible instance containment, not semantic inheritance. No mandatory Universe -> Galaxy -> StarSystem -> Planet -> Region chain. A story may begin inside a room, cave, moving train, starship or abstract space. Establish only the bounded frame/topology/dependency closure (N01).

Separate semantic containment, geometric inclusion, reference-frame parentage, part-of, ownership and chunk residency. A bridge spans a river; a character can stand on a roof without being inside the vehicle; a river crosses chunks with one stable identity. A forest and city may overlap.

### 8.2 Reference frames and transitions

A spatial entity has a pose or extent in an explicit frame with units and precision. Moving objects may provide additional local frames and interiors. Validate acyclic transform parentage where applicable. Connectivity graphs can have cycles, portals and non-Euclidean mappings.

Seats, passengers, interiors and roofs can be expressed in moving vehicle frames. Crossing changes frame/location/contact bindings atomically, preserving appropriate pose and velocity (including angular contribution), readiness and authority. For a nonrotating train at 20 m/s with a character moving 2 m/s relative to the roof along the same axis, unsupported world velocity starts at 22 m/s absent other impulses. A portal or camera cut is not automatically a physical transition. Preserve N06 and the main plan's transition contracts.

### 8.3 Layout and spatial fields

The [Spatial Layout Plan](SPATIAL_LAYOUT_PLAN.md) is authoritative for shared V1 spatial values, shape semantics, provider contracts, incremental planning and SL01–SL10. This document does not introduce a competing geometry schema.

| Representation | Use |
| --- | --- |
| Region/polygon | Forest, city district, lot, room footprint |
| Path/polyline | River, trail, road, railway, corridor |
| Simple volume / specialist 3D geometry | Cave, building, room, water body |
| Sparse raster/voxel field where appropriate | Elevation, moisture, density, occupancy |
| Graph | Connectivity, traversable portals, routes |
| Chunk/cell | Streaming, resource partitioning and job scheduling |

These are spatial data/value representations or specialist outputs, not mandatory entity types. A director supplies layout constraints or typed geometry; the existing coordinator verifies joint witnesses. Keep stable feature IDs and one owner record across chunks, shared boundary commitments and bounded provider-declared dependencies. Do not impose a universal pixel grid or require global materialization. Preserve F05/F06/N02/N06/N07.

## 9. Relations and context

Relations are namespaced typed predicates or reference properties. Declare argument roles/types, cardinality, uniqueness, ownership, direction/inverse, time scope and completeness as appropriate. Infer symmetry, transitivity or inverse implications only when sound and registered.

| Relation | Example |
| --- | --- |
| locatedIn | Character in tavern |
| partOf | Wheel is part of car |
| owns | Hero owns house |
| equippedWith | Hero wears jetpack or carries weapon in an equipment slot |
| attachedTo | Camera attached to moving vehicle |
| memberOf | Character belongs to faction |
| marriedTo | Two characters married |
| connectedTo | Rooms connected; executable crossing needs a transition |
| supports | Table supports item |
| occupies | Actor occupies seat |
| knows / believes | Attributed information with provenance |

Ownership is not containment, possession or attachment. A sword may change holder without changing owner. Seat capacity and actor exclusivity are jointly validated. Compute spatial predicates such as near, distance and visibility from appropriate data/indexes rather than materializing all pairs. Preserve unknown and completeness semantics.

A given logical fact has one canonical representation. If equippedWith is authoritative, equipment views and inverse indexes derive from it. Do not maintain independently mutable inventory membership, graph edges and semantic properties representing the same fact. Separate facts such as capacity may live in components. See P07.

Separate generation-time design, origin/culture/ownership and live environmental context (F02). A chair moved to a different style room does not change intrinsic design. World truth, character belief, director intention and player disclosure are distinct; false belief is not objective fact. Preserve N03 valid time, recorded time, causal provenance and completeness.

## 10. Semantic parts

A generated object exposes stable semantic parts with local keys, type/role, parent relationship, frame, geometry/contact descriptors, state and affordances. Parts are anchors for placement, contact and interactions; no parallel anchor entity system.

| Part | Typical representation |
| --- | --- |
| Tabletop, seat contact, door-handle grip point | Semantic part |
| Removable wheel or replaceable engine | Entity with parent/slot binding when independent identity matters |
| Decorative screw | Geometry only unless independently meaningful |
| Character hand | Part; entity-backed if needed for independent lifecycle |
| Detachable prosthesis | Entity with anatomy/attachment binding |
| Car interior or room | Entity when independently referable as location, with volume/frame |

Use stable entity ID plus part key, not mesh name/index. Entity-backed parts have a canonical binding, not duplicate state. Promote a part to independent identity only through authorized refinement with provenance and preservation of previous reference semantics.

Keys and attachment contracts survive supported LOD changes, unloading and pinned restoration. Removed parts are explicitly invalidated or historically resolvable, never silently redirected to a replacement. Report readiness when parts are not simulated. Persist actual bindings and necessary evidence; upgrades require verified migration or historical dependencies (F12).

## 11. Generation and director integration

A director requests entities, capabilities, properties and relationships, not ECS row layouts. The existing planner resolves roles, rules, domains and provider alternatives jointly. Providers supply component initialization proposals, geometry, parts, recipe, relation proposals and actual capability realization evidence.

Example: wealthy magical bartender in a medieval forest tavern (illustrative DSL normalized to the existing canonical IR):

```ts
ensure("forest", "base:Forest");
ensure("tavern", "base:Tavern");
require(locatedIn(ref("tavern"), ref("forest")));
ensure("bartender", "base:Character");
require(locatedIn(ref("bartender"), ref("tavern")));
require(hasCapability(ref("bartender"), "fantasy:CastSpell"));
require(hasCapability(ref("bartender"), "base:ServeDrink"));
prefer(greaterThan(ref("bartender").clothingLuxury, 0.8));
```

A real request includes scope, role reuse/new policy, evidence level, typed properties, hard/default/soft strength and budget. If clothing luxury is mandatory, use a hard requirement with defined realization semantics rather than the illustrative preference.

Character rules contribute body/clothing; magic rules contribute compatible resource/skill/mechanic bindings; service rules contribute tools, workspace and accessible semantic parts. Independent providers compose through GenerationCoordinator; there is no magical-bartender builder in core. Verify schemas, dependency closure, actual capability realization and joint spatial fit. F11 exact-revision/fenced atomic commit publishes surviving IDs, initial state, relations, evidence and recipe. Roll back provisional component choices with their branch supports (F04). Builders never directly mutate World.

Query existing committed entities first. A flight requirement cannot silently equip an existing human or change their species. Acquiring flight is an actual authorized action, or a legitimate refinement only for genuinely undefined facts under N03. Static generation cannot choose runtime observations or guarantee future outcomes (F10).

Expose discovery, query, ensure, action start/cancel/wait and actual outcomes through the existing director protocol. Prefer Enter, Sit, Speak, MoveTo to raw component patches or per-frame transform commands. Distinguish unsupported vocabulary, no provider, contradiction, budget exhaustion, stale revision, unavailable resources and action failure; preserve N08.

## 12. Systems and action scheduling

| System/service | Responsibility |
| --- | --- |
| Transform / attachment | Frame transforms and attachment reconciliation |
| Physics | Active physical simulation through controlled adapter |
| Locomotion / navigation | Path following, traversal, dynamic obstacles |
| Interaction | Contacts, occupancy, alignment |
| Animation / presentation | Pose blending, IK, expressions and cues |
| Perception | Observer-relative visibility and hearing |
| Environment | Authorized physical/environmental processes |
| Streaming | Residency demands and resource lifecycle (not necessarily ECS) |

```ts
defineSystem({
    id: "base:PhysicsSystem",
    query: ["base:Transform", "base:PhysicalBody"],
    phase: "simulation",
    update(context, activeEntities) {
        // Advance controlled transient runtime state.
        // Propose meaningful authoritative effects through context.
    }
});
```

Use explicit ordered World ticks, declared read/write ownership and simple phase scheduling initially. Serialize authoritative commitment; background preparation operates on immutable revisions. Parallelize hot runtime jobs only after measurement and race validation. Not every low-frequency action needs a system; a mechanic plus shared scheduler may suffice.

The director owns narrative progression. Installing CombatSystem does not authorize attacks; MagicSystem does not authorize spontaneous spellcasting. Local physics, navigation and authorized ambient processes remain engine responsibilities.

Use the existing action scheduler for parallel/sequential graphs, after-start/success/running barriers, channels, contact/resource reservations, cancellation, timeout, cleanup and actual effect publication. Speech and compatible locomotion/gesture can overlap; competing exclusive controllers cannot. Revalidate authority at effect time and fence old callbacks (N04).

Moving-car dialogue: bind occupants/seats and local frames, start driving, wait for actual motion, run speech and compatible animation actions in parallel, stop, then exit after actual stop. Interrupted drive takes its declared failure path, not a fictitious completed journey.

## 13. Authoritative state and persistence

| Data category | Ownership |
| --- | --- |
| Persistent domain state | World; IDs, types, durable components, relations, recipes, meaningful outcomes and obligations; checked events/transactions |
| Provisional planning state | Generation session; branch domains/bindings/prepared artifacts; disposable |
| Runtime simulation state | Active systems/adapters; solver samples, navigation, interpolation, transient physics/pose; controlled effect publication |
| Presentation state | Babylon/GPU/audio handles and transient cues; disposable and reconstructible |

Semantic graph and ECS views may use different physical indexes but must not be independent sources of truth. Register one canonical storage owner per fact and map derived projections to it. Read a consistent revision or explicitly label transient observations with tick/scope. Rebuild/invalidate indexes after commit and restore. A stale projection must never satisfy a hard constraint or overwrite newer state. This proposed consistency contract is tracked in [P07](PROJECT_ISSUES.md#p07).

Example: one authoritative seat-occupancy record drives actor and seat queries. Runtime physics pose samples may be transient, but meaningful movement outcomes and safe-point checkpoint state must be captured under explicit effect contracts. Do not log every animation bone sample; do not discard required causal state.

All durable domain changes (including add/remove component, type transition, relation, part binding and actual effects) use versioned events and deterministic reducers. Generic schema-aware structural events may be useful; domain events preserve meaning and provenance. Preserve exact-revision F11, writer/job fencing and durable command deduplication. [Receipt-only writes](STAGE_1_WORLD_GENERATOR_PLAN.md#7-authoritative-commitment-save-and-recovery) advance the command cursor without touching entity state, World revision or ECS projections.

At safe-point save, reconcile relevant runtime state, persist paired event and command cursors, matching director checkpoint when applicable, pinned pack/schema versions, committed recipes and necessary evidence. Restore reducers reconstruct facts without replaying physics, network calls, actions or historical presentation effects. Rebuild runtime resources from restored state. Missing historical versions require explicit recoverable error or validated migration. Evicting runtime rows or meshes is not entity deletion.

## 14. Streaming and activity

World may contain millions of previously committed entities, but only bounded subsets require active ECS processing and render resources. Persistent identity/state, simulation activity and visual residency are distinct. The last two are independent: an offscreen action may need simulation without rendering; a distant static building may render without full interaction simulation.

Use disposable runtime mappings to stable IDs. Actors, cameras, actions, contacts and destinations create bounded demands/leases. Shared resources have explicit ownership; cross-chunk entities are not cloned. Do not unload an active dependency solely because the camera moves away. Apply authorized degradation, pause, defer or failure policy if resources cannot be sustained.

Cold entities remain queryable within completeness and budget. Query does not materialize new content. Activate required resources from pinned recipes and authoritative state. Offscreen outcomes require explicitly authorized registered abstract mechanics; do not advance story because an entity is unloaded or run incompatible detailed/abstract processes concurrently. Preserve N01/N02/N07.

## 15. Extensible asset packs

Packs may register types, properties, relations, rules, component schemas, builders and spatial specialists, realization evidence, capabilities, mechanics, actions/events, pure reducers, scheduled systems and presentation bindings through public versioned SDK contracts.

A magic pack supplies Mana and CastSpell; a propulsion pack supplies jetpacks and equipment-mediated flight; a fantasy architecture pack combines living-building types, interior spaces and locomotion. Core does not need genre-specific imports.

Manifest metadata is discoverable without executing all code or loading all geometry. Validate namespace collisions, dependencies, schema compatibility, access permissions and implementation availability. Pin versions/hashes in World/save. Use trusted curated packs first; worker isolation/signatures alone are not a sandbox (P04).

Do not create an independent Template, component-composition DSL or second dependency solver when typed schemas, ordinary semantic rules and existing coordinator/scheduler suffice. Prove SDK generality with independent packs before freezing interfaces.

## 16. Adversarial thought experiments

Additional model-level acceptance specifications, not executed tests. Reuse [semantic stress tests](SEMANTIC_LAYER_STRESS_TESTS.md), [narrative stress tests](NARRATIVE_DIRECTOR_STRESS_TESTS.md) and SL01–SL10.

| ID | Scenario and oracle |
| --- | --- |
| E01 | Magical bartender from independent packs. Actual mechanics, parts and resources must realize required capabilities. Reject echoed capability flags or ignored hard properties (F01). |
| E02 | Living house combines Building and Actor. Multiple-parent membership works; cycles and incompatible schemas reject; no core subclass. Changing a role preserves ID. |
| E03 | Equip two independent flight sources; remove one, then the other during flight. Preserve remaining support, then fence invalid action and apply actual interruption. Save/reload and reject late callbacks. |
| E04 | Shared seat role and two actors competing for one seat. Authoritative occupancy and ECS/semantic queries agree; no duplicated seat or stale capacity acceptance (F03/F11). |
| E05 | Move medieval chair to futuristic room. Live environment changes, intrinsic design does not (F02). |
| E06 | Train-roof fight and moving-car dialogue. Correct frame/velocity transfer, channels, compatible concurrent speech/gesture, actual barriers and cleanup (NS03/NS15). |
| E07 | Deep-space rescue and portal between universes. No mandatory planet; identity/atomic crossing preserved; unready destination cannot teleport actor (NS04/NS05). |
| E08 | River/building/cave spans chunks. Vary generation/unload order; stable IDs/owner, boundary continuity, no duplicate physics bodies (F05/F06/N02/N07). |
| E09 | Replace wheel or prosthesis and change LOD. Stable keys, explicit retirement/rebinding, no stale action on replacement; pinned restore (F12). |
| E10 | Locked drawer and secret letter. Truth, false belief and disclosure separate; unload never erases history or completeness (NS07). |
| E11 | Authorized abstract offscreen war then scope activation. Actual effects persist, no duplicate simulation or fabricated perception (NS08). |
| E12 | Flooded station or destructible moving building. Compose topology, environment, parts and mechanics; unsupported simulation reports failure (NS06). |
| E13 | Crash after composition commit but before response; retry. Same IDs/effect/outcome, restored projections agree, no duplicate item or historical animation (F11/N05/P07). |
| E14 | Camera leaves actor required by distant running action. Independent activity/residency, bounded leases and explicit failure/degradation policy preserve state (N07). |

These demonstrate expressibility under stated contracts, not universal feasibility or implemented content. Missing concrete mechanics require extensions; contradictory, unsupported and unbounded requests remain valid failures.

## 17. Risks and verification

[PROJECT_ISSUES.md](PROJECT_ISSUES.md) remains authoritative for status. This plan proposes mitigations, not closure.

| Risk | Proposed direction |
| --- | --- |
| P07: ECS/semantic divergence | Canonical ownership, revision-consistent projections and replay oracle |
| P08: Dynamic composition invalidates active mechanics | Source/dependency tracking, atomic changes, effect fencing and cleanup |
| F01: False capability realization | Supported/available/executable levels with actual evidence |
| F02: Context rewrites intrinsic facts | Explicit property lifetime and event-only changes |
| F12: Part and pack compatibility | Stable keys, actual bindings, pinned versions and verified migration |
| P06: Bespoke action code | Shared scheduler, contact and capability contracts across independent packs |
| P03/N07: Unbounded active simulation | Bounded activity/residency, profiling and explicit ownership |
| P04: Untrusted extensions | Controlled effect boundary and trust/sandbox work |

Required executable gates:

- Registration cycles/conflicts, compatible multiple-parent membership, unknown vocabulary and rollback without leaked provisional entities.
- Compare semantic, ECS and relationship queries to an authoritative event-replay oracle after structural changes; inject stale projections, stale workers and crash/retry.
- Validate actual capability realization, multiple independent sources, equipment detach, part invalidation, interrupted actions and cleanup under small adversarial tick interleavings.
- Extend at least two unrelated mechanics without core edits; verify SDK version compatibility and diagnosed failures.
- Exercise moving frames, parts, occupancy, cold queries, chunk-order independence, separate activity/residency and pinned safe-point restore without historical effects.
- Benchmark active entity counts, component queries, structural churn, memory, cold indexes and frame time on target devices before selecting specialized storage or a library.

Use deterministic seeds, assertions, structured traces and actual visual evidence where relevant. Do not mark issues verified based on Markdown alone.

## 18. Implementation sequence

Align with the [engine roadmap](IMPLEMENTATION_PLAN.md#18-implementation-roadmap).

| Milestone | Entity/ECS scope |
| --- | --- |
| M0–M1 | IDs, vocabulary, minimal authoritative entity/property/relation/component storage, schemas, transactions/reducers and consistent query projections |
| M2 | Pack registration, type/composition rules, provider realization, semantic parts and chair/table/tavern vertical slice |
| M3 | Frames, spaces, topology, layout, persistent recipes, streaming and cold queries; SL01–SL10 |
| M4 | Capability/mechanic/action contracts, active ECS systems, contacts, dynamic equipment and structural change safety; door, sitting and moving-frame fixtures |
| M5 | Director discovery and cinematic composition, activation, authority, recovery and scripted-director integration |
| M6–M7 | Studio inspection, measured storage optimization, broader anatomy, vehicles, combat, destruction and mechanics as needed |

Open implementation decisions: exact storage/ECS library, schemas and fact mappings, type compatibility, part address formats, mechanic ranking and dependency invalidation, scheduling phases and checkpoint cadence. Validate with vertical slices before freezing APIs.

Do not implement all entity types or components upfront, a second semantic graph, independent template/behavior engine, class per object combination, universal physics engine, or scheduler per genre. ECS must not own plot decisions. Do not simulate the universe every tick.

**Success criterion:** a small stable core supports arbitrary expressible combinations of locations, entities and behavior through independently registered packs, with coherent identity, authoritative facts, history, physical feasibility, control and resource limits. New genres and capabilities normally require extensions, not changes throughout the engine.
