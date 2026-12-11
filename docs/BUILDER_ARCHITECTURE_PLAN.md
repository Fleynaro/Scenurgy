# Scenurgy — Composable Builder and Asset Architecture

**Status:** Adopted design direction for the builder subsystem; implementation and verification pending. API names, provider inventory, algorithm choices and quantitative budgets are illustrative until validated.
**Baseline:** [94388c56](https://github.com/Fleynaro/Scenurgy/commit/94388c56b017ca3341124e38aa987299af3f4a86).
**Parent:** [Engine plan, §6](IMPLEMENTATION_PLAN.md#6-generation-orchestration-and-solvers), [§7](IMPLEMENTATION_PLAN.md#7-asset-sdk-packages-and-delivery).
**Related:** [Semantic layer §8](SEMANTIC_LAYER_PLAN.md#8-builders-and-spatial-solvers), [Spatial Layout Plan](SPATIAL_LAYOUT_PLAN.md), [World Entity/ECS Plan](WORLD_ENTITY_ECS_PLAN.md), [Project Issues](PROJECT_ISSUES.md), [semantic stress tests](SEMANTIC_LAYER_STRESS_TESTS.md), [narrative stress tests](NARRATIVE_DIRECTOR_STRESS_TESTS.md).

## 1. Goal and governing decisions

**Fundamental director freedom requirement (MANDATORY): The director may specify any characteristics of the future world at any level of abstraction, from global distributions to precise details of individual objects. Everything left unspecified is chosen autonomously by the engine within the given context, rules and constraints.**

Providers must accept the scoped typed subproblem at the granularity actually required, from an aggregate distribution or regional layout to a single part. They supply parameter choices, bounded candidate layouts, measured capacity, prerequisites and feedback; the shared semantic solver owns composition and decides which obligations require objects. A settlement or interior cannot require the director to enumerate routine buildings or furniture. A specialist algorithm may autonomously propose parcels or repeated geometry, but it must not invent unrelated requirements, override authored pins, or hardwire one scene composition. Preserve local exceptions and the distinction between zero demand and unspecified detail.

Generate arbitrary expressible locations and objects from independent, reusable asset packs without losing context, topology, physical feasibility, style coherence or deterministic streaming. A medieval town, futuristic multilayer city, cave, furnished room, forest, spacecraft and a city inside a moving spacecraft must use the same orchestration contracts. The director asks for meaning, constraints, capabilities and desired outcomes, not a hard-coded sequence of builder calls. Initial content coverage can be narrow; the architecture must not impose a fixed genre, spatial hierarchy, grid resolution or mandatory planet.

- Keep one semantic IR (Entity, Constraint, Rule), one GenerationCoordinator, one authoritative World and the existing asset registry. This document refines their contracts rather than creating another rule engine, scheduler, template system or scene database.
- Separate semantic intent, spatial planning, prepared descriptors, committed facts and runtime materialization. An entity type, provider, package, job, mesh, component and streaming chunk are different things.
- Split providers by cohesive algorithms and replaceable responsibilities, not every variation, mesh part or level of the containment tree. Prefer ordinary private functions for small algorithmic steps.
- Use one focused object provider across styles where practical; choose alternative providers for genuinely different construction algorithms. Compose larger objects and locations through declared requirements and shared variables.
- A provider is a bounded specialist, not a World writer or an autonomous director. Concrete content and algorithms live in packs, not in core.
- Prefer top-down coarse decisions with bottom-up feasibility feedback. No irreversible global generation order. Only dependency-ready work runs in parallel; coupled problems are solved jointly.
- Preserve F03–F06, F10–F11 and N01–N08. No guarantee of unlimited seamless generation, universal aesthetic quality, or feasible completion of contradictory requests.

**Mandatory Stage 1 construction contract.** The [Destruction Plan](DESTRUCTION_PLAN.md) proposes versioned construction-local fracture recipes, stable piece/connection keys, semantic part coverage and support ports supplied by object/feature providers. The common runtime mechanic, not the builder, owns damage execution. Prepare fine fracture geometry lazily when useful; preserve existing descriptor/streaming boundaries and do not advertise unsupported destruction. Stage 1 requires explicit fracture policy and pinned preparation recipes for applicable breakable assets, optical surface bindings, typed attachment/support ports and provider-authored LOD recipes from the same construction model. Fine piece geometry may remain lazy. Each applicable provider must additionally emit explicit solid/trigger/non-solid collision and body recipes under the [Physics Plan](PHYSICS_PLAN.md). Reuse SDK shape factories; choose construction-aligned primitives/compounds or bounded static geometry, preserve real gaps and supports, and validate part mapping and approximation. No Babylon handles in builder code or automatic whole-object box fallback for usable interiors. See [Stage 1 mandatory builder contract and G20–G23](STAGE_1_WORLD_GENERATOR_PLAN.md#builder-owned-construction-optics-fracture-and-lod-mandatory) and [Semantic Vision](SEMANTIC_VISION_PLAN.md).

**Implementation form and documentation (mandatory).** Concrete builders are named TypeScript classes implementing their SDK contract(s), each in a dedicated folder with a detailed English README; use composition and pure math helpers instead of mandatory inheritance or one class per tiny part/style. Keep request/job state explicit and worker payloads serializable. Follow the [project-wide documentation standard](IMPLEMENTATION_PLAN.md#fundamental-requirement--comprehensive-english-documentation-and-explainable-code) and the [Stage 1 starter catalog and GP gates](STAGE_1_WORLD_GENERATOR_PLAN.md#starter-builder-catalog-mandatory). Document mathematical reasoning, parameter semantics, geometry/ports/material/LOD/optical/fracture contracts, tolerances, failure and performance, and reproducible fixtures both in README and meaningful English source comments. A registered provider is not finished without these.

**Goal-driven boundary (mandatory).** The [goal-driven contract](GOAL_DRIVEN_GENERATION_PLAN.md) governs provider discovery, prerequisites and feedback. Providers receive bounded typed goals, variables, local facts, port/shape requirements and constraints; they return candidate realizations, declared prerequisite obligations and evidence/unknowns/cuts. They do not consume the complete director IR to recognize a preset, require a scene-wide exact role list or decide unrelated semantic composition. A layout specialist can legitimately solve a whole local coupled subgraph (e.g. road junction or room packing), but its contract is the reusable operation and domain, not the example scene. Use the existing capability/provider registry, one coordinator and common verification ledger; adding an eligible compatible provider must not require modifying the semantic kernel or peer providers. Pack-local semantic rules and geometry classes may coexist in one pack with a clear dependency boundary: semantic declarations are usable without Babylon/mesh construction. See GD02–GD05.

## 2. Provider responsibilities and granularity

The following are **roles**, not a required class hierarchy or four incompatible SDK interfaces. A provider can expose more than one cohesive operation; the registry advertises each operation, its contract and its supported domain. A package may contain several providers. A single entity can be realized by multiple cooperating providers without acquiring multiple identities.

| Role | Owns | Does not own | Examples |
| --- | --- | --- | --- |
| Object | Local construction, shape, material bindings, bounds, parts, collider/LOD recipes, initial component proposals | Parent placement, narrative or arbitrary surrounding geometry | Chair, Table, Door, Window, Tree, Rock, BuildingShell, BridgeStructure, CharacterBody, Clothing |
| Feature | Coherent spatial feature, analytical or sampled description, local materialization and feature-specific boundary data | Unrelated feature selection, other providers' assigned geometry | TerrainSurface, River, Lake, ForestDistribution, RoadSegment, Railway, Tunnel, CaveVolume |
| Layout | Spatial envelopes, subdivision, topology, role/site requests and spatial constraints for a bounded area | Generating every child mesh, choosing hidden plot outcomes or directly instantiating entities | RegionLayout, SettlementLayout, TransportNetworkLayout, BuildingLayout, InteriorLayout, DungeonLayout |
| Placement | Solve transforms, support, spacing, orientation, occupancy, clearance and declared access constraints | Deciding story roles, inventing semantic relationships or mutating existing actors | ConstraintPlacement, SurfacePlacement, ScatterPlacement, PathPlacement, Packing, ActorInitialPlacement |

Material, texture, audio, animation, rigging and mechanic providers remain other asset categories in the parent SDK, not required subclasses of the four spatial roles. Shared helpers may be used by any role; a helper only becomes a registered provider if there is an independently discoverable, replaceable contract with useful inputs, outputs and tests.

### 2.1 When to split or combine

Split when algorithms or validity domains differ substantially, a result has an independently useful contract, a resource has an independent lifecycle, or independent testing and replacement are valuable. Keep together tightly coupled local implementation details, cheap primitives, private mesh construction and purely stylistic variations. A functional handle may be a stable semantic part without being its own entity or provider. A replaceable independent door is generally an entity; a door-frame trim need not be.

A Chair provider can support Gothic, royal, minimalist and futuristic designs. A pedestal, cantilever and four-leg family may share one implementation if their algorithms remain cohesive; a wheeled office chair may use another provider. Never introduce a provider per style combination. A building shell is distinct from its room layout when either can be replaced or constrained independently; do not mandate a separate provider for every wall. A river geometry specialist and regional drainage planner may be separate operations or one cohesive provider. The manifest, not hard-coded class dispatch, determines which alternatives can fulfill a role.

Prefer composition of generic local placement, path, packing, topology, terrain and geometry helpers over duplicating them for every genre. Do not force a generic algorithm onto a problem that needs specialized knowledge: natural caves and manufactured rooms can share connectivity checks while using very different geometry methods.

### 2.2 Candidate catalog and initial implementation

This is an extensible catalog, not a requirement to implement every item before the first scene.

| Family | Candidate providers/operations |
| --- | --- |
| Exterior | RegionLayout, TerrainSurface, River, Lake, ForestDistribution, Tree, Rock, GroundCover |
| Settlements | SettlementLayout, TransportNetworkLayout, RoadSegment, Junction, BridgeStructure, BuildingShell, BuildingLayout, StreetFurniture |
| Interior | InteriorLayout, RoomPartition, Door, Window, Stair, Chair, Table, Counter, StorageFurniture |
| Underground | CaveVolume, DungeonLayout, Tunnel, Shaft, TerrainOpening |
| Characters | CharacterBody, Clothing, Equipment, rig/pose providers; registered capabilities/mechanics |
| Other domains (later) | VehicleShell, VehicleInterior, ShipLayout, SpaceStationLayout, Railway, AirRoute, Planet/space environment |
| Shared algorithms | Graph routing, constrained partitioning, spatial indexing, support/packing, deterministic scattering, path placement, contact and clearance validation |

Start Stage 1 with the rendered chair/table/authored-object slice and two independent pack exports. Add terrain, river, forest, settlement, house interiors, multilevel transport and an underground exit through the same contracts. A synthetic observer and static clearance probes cover Stage 1. Animated actors enter with M4. Use the [implementation order and first passing tests](STAGE_1_WORLD_GENERATOR_PLAN.md#9-implementation-order) to distinguish SDK bootstrapping from complete release content.

## 3. Semantics, style and context

The director may require named entities, capability realization, exact or soft relationships, style intensities, region envelopes, route goals or sketch features. Normalize through the existing semantic IR, bind/reuse roles (F03), expand guarded rules and jointly choose providers, families, count and parameter domains. Layout providers propose scoped child requirements through that same pipeline. They do not invent a second family or entity-selection language. A request may explicitly pin a compatible provider; otherwise registry selection is ordinary bounded search. Missing provider, unsupported predicate, proven conflict and exhausted search remain different outcomes.

### 3.1 Style blending

Use namespaced typed design properties and independent intensities, typically 0..1, with optional provider-specific controls. No fixed global style vector. Rules can target shared supported traits (e.g. pointed arch geometry, ornament, finish) and map to actual low-level parameters. A Gothic 0.8 / futuristic 0.7 / royal 0.4 chair may use a pointed silhouette, brushed metal, illumination and decorated upholstery; the provider must advertise the mapping and valid domain. Intensities do not need to sum to one unless a specific schema says so.

Distinguish continuous parameters from coherent structural families and categorical material/technology choices. Do not average incompatible hard constraints, geometry topologies, material categories or unsupported traits. Select compatible structural alternatives or explicitly supported hybrid constructions. Jointly solve correlated dimensions, loads, contact, clearance and support; rank feasible alternatives by declared soft preferences and seeded diversity. Expose unsupported or unverified style targets rather than returning requested labels as proof. Test measurable features, plausible geometry, contact, collision, material realization and fixed-seed screenshots; subjective aesthetic quality remains a curated visual review problem (F01/F09).

Material/appearance is a cross-provider domain, not a single builder color parameter. Follow [Materials Plan §§2–4](MATERIALS_PLAN.md#2-assets-and-data-contract): declare stable per-part surface slots during prepare, bind shared design-set roles, resolve compatible substance and treatment jointly with structural constraints, and return actual slot coverage and optical/construction bindings. Providers must advertise supported variation and reject unsupported granularity. Do not construct a new Babylon material in every geometry builder.

### 3.2 Context without global mutable access

Context resolution uses declared channels and scope, not indiscriminate containment inheritance. A city may supply technology and climate, a historical district architectural origin, a tavern furniture defaults, and a chair a local override. Preserve hard constraints, precedence, provenance, explicit exceptions and context lifetime (F02/F04). The appearance of an existing chair does not change because it moves to another room. Separate design-time context, live environmental state, ownership, origin and current physical support.

Each job receives an immutable, bounded, revision-bound projection of the semantic assignments and relevant surroundings. Providers declare required property channels, spatial queries (including absence/occupancy checks), influence bounds and nonlocal dependencies. The coordinator resolves them through the existing semantic/spatial indexes and shared variables. Missing/incomplete/unknown data is not empty or false. Return a bounded dependency request if additional information is necessary; the coordinator resolves it, records its provenance, invalidates the affected work and reschedules. No arbitrary live World reads, hidden mutable singleton, untracked network/clock input or unrestricted whole-world snapshot per job.

Include the query definition, scope, completeness, relevant negative results, dependency versions and actual inputs in the dependency fingerprint. Merely hashing the entities that happened to be present misses new intersecting objects and invalidates neither placement nor cached feasibility. The V1 exact revision publication guard remains mandatory even when every declared dependency matches.

## 4. Common SDK and provider lifecycle

Retain the existing Provider<P, Prepared, Output> prepare/build API and specialist result protocol. Add optional declarative planning and dependency requests for composite/spatial operations; a simple chair need not implement plan(). The following describes logical data, not a new wire schema or mandatory method signatures.

| Logical stage | Input and output |
| --- | --- |
| Plan (optional, repeatable) | Scoped requirements, owned domains, existing commitments → envelopes, topology, child role/requirement requests, shared variables, dependency queries, reservations proposed to coordinator |
| Prepare (repeatable) | Chosen local parameters or explicitly delegated variable domains plus relevant dependencies → exact/conservative bounds, parts, support, interfaces, clearance, costs and reproducible recipe |
| Layout/solve (when needed) | Prepared descriptors, shared domains, spatial constraints → assignments and F05 evidence; may require new preparation |
| Build (demand-driven) | Validated recipe, required spatial slice/LOD and pinned dependencies → CPU descriptors, buffers, colliders, materials, part bindings, realized capabilities/evidence |
| Activate (outside builder) | Accepted World state and validated runtime resources → Babylon/physics/navigation adapters and N01 readiness; mechanics act only under authorized scheduler |

A provider may combine stages internally if it preserves the same observable dependency and validation contracts. Expensive geometry can be prepared provisionally when a constraint genuinely requires exact geometry. The coordinator decides what must be solved before commitment and what may be materialized later. Conservative bounds are sufficient only for predicates they actually prove. Build must respect prepared bounds, topology and part contracts; if it violates them, reject and repair provisional work, or report runtime/materialization failure for committed recipes without rewriting facts.

### 4.1 Manifest and invocation data

Extend the existing pack manifest with operation-level metadata as needed: namespaced provider and contract IDs/versions, output types/families, parameter schema, semantic bindings, supported predicates/metrics, frames/units, supported guarantee levels, declared read/dependency categories, shared variable ownership, compatibility/port profiles, cost and memory estimates, optional batch and spatial slice support, resource hashes and deterministic recipe versions. Discovery must not execute or download all provider code. Keep specialized payloads in namespaced, versioned schemas rather than a universal catch-all object.

Illustrative job payload (ordinary GenerationProps and existing F05/job token records):

```ts
interface BuilderJobInput<P> {
  readonly params: P;                         // assigned inputs, not arbitrary LLM code
  readonly scope: SpatialScope;                // bounded planning or materialization scope
  readonly frame: FrameId;
  readonly context: ResolvedContextSlice;      // typed values, authority, provenance, completeness
  readonly constraints: readonly ConstraintRef[];
  readonly ownedDomains: readonly SharedVariableDomain[];
  readonly prepared: readonly PreparedDescriptor[];
  readonly boundaries: readonly BoundaryContract[];
  readonly reservations: readonly ReservationRef[];
  readonly seed: Seed;
  readonly token: GenerationJobToken;         // timeline/writer/session/branch/job + base revision
  readonly dependencyFingerprint: ContentHash;
  readonly catalogHash: ContentHash;
  readonly budget: JobBudget;
}
```

Each shared variable has one proposal owner, typed domain, units/frame and revision; other providers consume or constrain it. A provider may emit dependencies and child requests, but never invoke or wait synchronously for another registered job. Local pure helper calls are allowed. Coordinator validates all outputs, references, schemas, resource limits and evidence. Retain F05 distinctions: witness, proven necessary cut under named assumptions, exact rejected assignment, or unknown. A heuristic miss, cancellation or timeout cannot prove infeasibility. Unknown dependency/budget/unsupported reasons must be actionable.

### 4.2 Prepared descriptors and cross-pack interoperability

Prepared descriptors are data, not Babylon objects or mutable ECS rows. They expose only supported relevant information: stable entity/feature/part keys; frame and units; footprint/volume and accuracy; contact surfaces, support/load constraints; swept clearance and collision envelopes; ports/anchors; topology, allowed access and reserved space; cost estimates; recipe and versioned dependency references. Distinguish authoritative identity from reusable geometry assets.

Use small versioned typed contracts for each independently interoperable domain (e.g. traversal port, road cross-section, river crossing, doorway/opening, seat/support). A port contract declares stable ID, local transform and orientation convention, compatible modes, geometry/profile dimensions or allowed domain, tolerances, clearance, required support and endpoint/transition semantics. Coupled providers share one canonical binding/transform, not duplicated independently authored endpoints. Example: a bridge deck connects road endpoints with compatible width, slope, elevation, supports and navigation; a doorway connects wall opening and door with appropriate sweep volume. A road crossing in XZ is not an intersection unless the topology and 3D geometry agree.

Providers declare which contract versions they produce/consume; registry checks compatibility before expensive work. An explicit versioned adapter may bridge differing conventions only if it preserves semantics and its mapping is validated. Unknown versions, absent required fields, ambiguous unit conversion and unsupported required predicates fail explicitly; no blind fallback by matching type names. Use independently authored provider fixtures and actual geometry/collision/navigation checks to validate both sides. A matching schema is not proof of physical compatibility or executable traversal (N06). Keep F12 stable semantic part bindings and historical recipe versions. Do not let a visual LOD remove a committed gameplay anchor.

For a composed object, export stable part/port/slot/piece references with versioned mappings to actual per-LOD surface ranges, optical interfaces and collider recipes as applicable. Multiple semantic slots can share one Babylon draw. Coarse representations may collapse trim to a parent under their declared fidelity, while preserving required apertures, attachment poses and cues. A generic client resolves these joins from the descriptor. Use the [construction data contract](STAGE_1_WORLD_GENERATOR_PLAN.md#construction-data-from-provider-to-runtime) and [LOD selection rule](STAGE_1_WORLD_GENERATOR_PLAN.md#choosing-provider-lod-at-runtime) for the first implementation.

### 4.3 Authored designs and permitted variation

An object operation can resolve an immutable GLB, assemble authored modules, run a deterministic builder with locked structural parameters, or combine an authored shell with a generated interior. Its manifest advertises a namespaced design/edition, eligible setting contexts, allowed parameters and variants, versioned resource or recipe hashes, prepared bounds, semantic part mappings and verification evidence. Many designs can share one importer or assembly operation. Author a dedicated builder when the construction algorithm warrants it.

| Stage | Responsibility for an exact design |
| --- | --- |
| Register | Validate symbol ownership, edition, dependencies, allowed overrides, stable parts, LOD bindings and approved representation hashes. Reject conflicting definitions of the same qualified design/edition. Publish metadata for discovery. |
| Prepare | Read verified resource metadata or run the pinned recipe. Resolve units, pivot, full dimensions, sockets, clearance and colliders in the provider frame. Expose the degrees of freedom the author actually allows. |
| Solve | Propagate locked dimensions into parcel, hangar or room layout. Seed only declared variation. Preserve authored silhouette, structure, markings or topology wherever the contract locks them. |
| Build and verify | Check the actual resource digest or approved recipe and locked inputs. For a composite, check the required part graph and transforms. Measure the promised bounds/ports on the emitted output. Keep curated reference views for visual inspection across allowed variants and LODs. Exact appearance alone grants no executable mechanic. |
| Restore | Load the committed design edition, variant, part bindings and pinned resources/recipes. Missing bytes or incompatible topology produces an explicit dependency or migration result. A new pack edition cannot silently reskin a saved object. |

A Star Wars pack can choose a stormtrooper design for many distinct actors and a Venator design for multiple ships. The Falcon's persistent subject can bind once per continuity. The same pack can use a neutral terrain provider below an authored landing platform. A Harry Potter, Middle-earth, Marvel or real-world pack can register different authored designs through the same manifest. In CI, use independently authored small original assets with asymmetric silhouettes and known dimensions so identity and visual fidelity have independent oracles. See [semantic binding](SEMANTIC_LAYER_PLAN.md#521-resolving-a-setting-design-and-named-subject).

For example, the following is the design-selection portion of a hypothetical Star Wars pack manifest. The ordinary manifest supplies the package/dependency lock, resource digests and versioned operation schemas. Each design names a reusable provider operation. The pack author defines which editions and markings satisfy their content.

```json
{
  "setting": "sw:galaxy",
  "imports": ["base:staticModel", "base:riggedModel", "land:terrainSurface"],
  "types": [
    {"id":"sw:Stormtrooper","extends":["base:Character"]},
    {"id":"sw:Venator","extends":["base:Spaceship"]},
    {"id":"sw:LightFreighter","extends":["base:Spaceship"]}
  ],
  "designs": [
    {"id":"sw:trooper-standard","type":"sw:Stormtrooper","operation":"base:riggedModel","resource":"sw:armorRig","variants":["sw:approvedMarkings"]},
    {"id":"sw:venator-hull","type":"sw:Venator","operation":"base:staticModel","resource":"sw:venatorHull","variants":["sw:approvedLivery"]},
    {"id":"sw:falcon-edition-a","type":"sw:LightFreighter","operation":"base:staticModel","resource":"sw:falconA","variants":[]}
  ],
  "subjects": [
    {"id":"sw:millennium-falcon","type":"sw:LightFreighter","design":"sw:falcon-edition-a","uniqueness":"perContinuityInstance"}
  ]
}
```

Package dependencies resolve schemas and resources. Eligibility applies to the qualified output or rule **and its bound design/resource**. Importing a generic model loader permits it to realize the selected design. It cannot make every model that the loader could open eligible. An era-restricted pack rule can derive a squad of `sw:Stormtrooper` roles when appropriate. The solver instantiates them through F03, then asks the selected rig operation for the declared design.

## 5. Coordinator: demand-driven dependency execution

The coordinator builds a bounded graph of semantic role decisions, spatial assignments, prepared descriptors and jobs for the current request; it need not enumerate the universe. A node is a work item, not necessarily an entity or a worker. Data dependencies and shared variable ownership determine scheduling, not fixed provider classes.

```mermaid
flowchart TD
    A[Director / rules / sketch] --> B[Resolve roles, scope and requirements]
    B --> C[Coarse layout and shared variable domains]
    C --> D[Prepare necessary feature and object descriptors]
    D --> E[Joint specialist solve and verify]
    E -->|bounded feedback| C
    E --> F[Validate commitment and evidence]
    F --> G[Atomic World publication]
    F --> H[Prepare required CPU resources]
    G --> I[Runtime activation and readiness]
    H --> I
```

1. Resolve against the pinned scoped catalog and authoritative snapshot. Enumerate eligible existing witnesses first, retain authorized fresh alternatives and search jointly under F03. Determine required commitment/entry readiness and bounded dependency closure.
2. Establish coarse envelopes, topology, context and long-range obligations when necessary. Derive child requirements and candidate providers through ordinary semantic rules. Discover only needed dependencies.
3. Prepare descriptors for the currently relevant children. Independent ready tasks may run concurrently; layout and feature providers receive shared immutable assignments and relevant constraints.
4. Solve coupled groups through F05. A city parcel may change a building's allowed dimensions; a building entrance may constrain a road; a road may constrain terrain modification. For a strongly connected dependency component, iterate through shared variables, bounded backtracking and explicit evidence. Do not implement recursive synchronous worker waits. Cancel stale descendants and dispose abandoned artifacts.
5. Verify the surviving joint plan against actual descriptors, spatial/topological predicates, capabilities, identity, authority, reservations and requested evidence scope. A promised future reachable site needs a feasible extension witness and protected resources (F06); a mere envelope is insufficient.
6. Publish only through F11. Materialize required resources, possibly preparing immutable artifacts before publication, and activate through N01/N07. Failed activation does not retroactively delete committed facts.
7. Later refinement uses existing commitments and open boundaries; it cannot silently rewrite previous history or repurpose an observed entity.

Use bounded graph expansion, depth/count/branch limits and explicit cost budgets (F07/F13). Schedule by imminent scene/route needs, critical path and cost; use stable decision order independent of worker completion. Reuse the existing job DAG/SCC treatment; do not build a separate workflow engine. A locally infeasible or unsupported operation is a typed result for N08 negotiation, not permission to weaken hard requirements.

The input to the scheduler must itself be derived. Use [ADR 0003](adr/0003-demand-led-composition.md#from-intent-to-a-verified-plan): resolve requirements into candidate producer operations with typed ports and explicit scoped reads before compiling the job graph. A pack can supply an exact authored design or a genuinely different algorithm. A registry of whole-world recipes (even if all invoke the same coordinator) is not this protocol. The [same-lock discriminator](adr/0003-demand-led-composition.md#stage-1-discriminator-connect-two-places) separates the two.

## 6. Exterior integration: terrain, forest, rivers and cities

### 6.1 One shared regional context

A regional layout provider establishes requested areas, features and connections. It can use terrain fields and hydrology/transport specialists, but is not a mega-builder that owns every child. TerrainSurface owns the base elevation/surface recipe. River/Lake own their water and bank profiles; road providers own their road corridors and road-surface recipes; settlement layout owns proposed zoning, parcels and required connections. Each owns only its declared variables. Existing protected facts and hard director constraints bind them all.

Use proposed spatial operations on a common frame-aware representation, not multiple providers independently editing the same heightmap or voxel volume. For example river excavation, road grading, foundations and cave openings are typed modification requests with affected extent, clearance and allowable bounds. Assign one owner for the composed terrain/solid result; other providers supply constraints/proposals. Coordinator resolves incompatible overlaps using declared channel composition/ownership and hard constraints; where valid, a specialist composes the accepted operations in a documented deterministic order. There is no universal last-write-wins priority or implicit polygon disjointness. Read the accepted composed surface for downstream contacts and re-verify modifications against water, roads, foundations, protected geometry and traversal. For non-heightfield features use appropriate local meshes/volumes/SDF/voxel algorithms, not global volumetric CSG in V1. Unsupported crossing/modification combinations are explicit gaps.

### 6.2 Example: city, river, forest and road

Director asks for a futuristic city on one side of a river, forest on the other, a theater reachable from a forest tavern and an elevated road crossing.

- Regional layout binds City, River, Forest, Tavern, Theater and connection roles; chooses bounded envelopes and relevant context. Terrain and river coarse profiles establish elevation, water corridor and buildable land; required connectivity and crossings are constraints rather than guesses.
- SettlementLayout proposes districts, anchor sites and parcel domains. TransportNetworkLayout proposes road graph, intersections, junction/bridge/tunnel alternatives and required approaches. River and terrain constrain crossings/clearance; building envelopes constrain frontage. These choices are coupled, not independently finalized.
- BuildingShell/BuildingLayout prepare feasible theater and tavern descriptors. If a theater needs a larger footprint, revise provisional parcel/zoning or choose an allowed smaller family. BridgeStructure and RoadSegment prepare width, slopes, supports and transition contracts. Terrain composes permitted grading/excavation, rechecking river and foundation requirements.
- ForestDistribution samples density, excludes protected occupied volumes and clearance areas where required, and requests tree variants and stable candidates. Placement providers populate eligible parcels, sidewalks, road edges and surfaces using local context. A park inside a city is legal; overlap in plan view alone is not an error.
- Commit the coarse topology and any necessary future site/route witness. Detail only the entry area and reachable frontier, plus plot-critical dependencies needed for the requested guarantee. Far unspecified buildings need not exist yet.

### 6.3 Multilevel futuristic transport

Represent transport as a frame-aware 3D graph with path geometry, elevation profiles, mode, direction, capacity where required, width/clearance, slope/curvature limits and explicit transitions. Reserve volumes for elevated decks, supports, ramps, rail, underground tunnels and stations; air routes may have different constraints or mechanics. A projected crossing is not a graph connection. Junctions and multimodal transfer points require explicit connectivity and physical/operational realization. Do not hard-code a fixed number of layers or universal ground-plane road algorithm.

Example: an elevated road intersects a skyscraper footprint but must connect to a tenth-floor entrance. The building and transport providers negotiate one port, approach, clearance and load/support interface. A surface route, tunnel or bridge is chosen only if permitted and feasible. Verify actual joint geometry, route modes and N06 traversal readiness. A visually plausible ramp ending in midair fails. Later providers may implement flying cities, suspended roads or exotic locomotion without adding genre branches to core.

## 7. Interiors, dungeons, caves and moving locations

Use the same spatial primitives, rules, shared variables and job graph for building floors, room layout, dungeon chambers, cave branches, train decks and stations. No compulsory Region → City → Building → Room tree. Layouts can be nested, overlap in distinct volumes, or live in independent moving frames.

- BuildingLayout proposes envelope, levels, required entrance/exit and vertical connectivity. InteriorLayout partitions usable space into rooms/corridors and requests doors, stairs and parts with compatible openings. Shell/structural geometry and layout negotiate constraints; room providers can use private grids or polygon algorithms.
- DungeonLayout chooses graph topology, accessible chambers, loop/branch constraints and protected plot routes. Tunnel/CaveVolume providers solve actual paths and cavities. Natural caves may use sampled fields or voxels; validate tunnels against foundations, water, terrain and neighboring cavities using 3D volumes. An entrance binds a terrain opening and a cave portal to one transform and profile. Do not assume graph connectivity implies traversable geometry.
- A bunker with a secret forest exit may require room, door, tunnel, terrain and forest clearance feedback. Reserve feasible route and opening before promising it. If the first portal is infeasible, backtrack on that assignment; keep existing committed geometry fixed.
- A ship interior uses a local rigid frame. Its layout and recipes do not change as the ship moves across terrain/space partitions. Boarding, docking, stairs, portals and moving supports use N06 typed executable transitions. A city inside a giant ship is simply another composed layout in a suitable frame.

## 8. Placement, population and runtime separation

Rules decide which roles, counts and relationships are required; placement specialists solve their transforms and occupancy. Use prepared descriptors for dimensions, anchors, usable surfaces, clearance and interaction geometry. Reuse generic constraints and algorithms instead of a TavernChairPlacementBuilder per room type.

| Placement operation | Required inputs and outputs |
| --- | --- |
| Constraint/packing | Assigned children, valid domains, occupied volumes, accessibility, relationship predicates → candidate poses and witness |
| Surface | Support surface/frame, footprint, load/contact rules, exclusion areas → supported pose; avoid floating or embedded objects |
| Path | Path identity, spacing, orientation, offsets, topology/clearance → stable distributed candidates |
| Scatter | Density/context fields, deterministic candidate keys, finite influence/halo, exclusion policy → owned accepted candidates |
| Actor initial placement | Actor geometry/rig, seat/support or standing area, occupancy, reachability and authorized initial state → valid spawn/pose/part binding |

These can be SDK helpers or independent registered specialists depending on replacement needs. A layout provider may delegate some poses while owning others; never assign the same pose from two owners. For tavern seating, the semantic resolver binds distinct actors to one table and distinct compatible seats; ChairBuilder provides seat/contact/clearance; placement solves chair/table/actor transforms together. Verify access and capacity, not just distances. A director-specified futuristic chair overrides style defaults where valid without changing its physical seating requirement.

NPC population is not plot simulation. Ordinary population rules can propose new actors, roles, clothing and initial state only within authorized scope. Named actors, existing actors, affiliations, identities, inventory and prior history obey F03/F10/N03. Do not spawn another actor because their chunk is revisited. An initial sitting assignment must be supported by valid pose/contact/occupancy and appropriate genesis authority; sitting an already committed actor is an actual mechanic/action through World. Moving traffic, speech, combat and crowd activity belong to registered mechanics/ECS/action scheduling, not builder reruns. Background visual crowds may be presentation-only only when the semantic contract does not promise actual individuals or interactions.

## 9. Streaming and schedule-independent generation

Follow the [Spatial Layout Plan §6](SPATIAL_LAYOUT_PLAN.md#6-seamless-parallel-chunk-generation). Planning scopes, field tiles, entity ownership, frames and streaming partitions are independent.

- Coarse planning determines long-range topology, feature IDs and necessary shared boundary/reservation data. Local planning refines bounded parcels/rooms/routes. Materialization creates only requested geometry/collision/navigation/LOD slices. These are logical scales, not global barriers or a requirement to plan every city in advance.
- Share canonical feature identity, owner, boundary key/version, profile samples, transforms, topology, cross-section and provider-specific seam data. Multiple crossings of one feature have distinct keys. Neighbors consume the same contract; do not derive unrelated local endpoints. Local continuity does not prove global connectivity.
- Each chunk job receives an immutable clipped plan view plus finite provider-declared read-only halo, relevant fields, spatial query completeness and explicit nonlocal dependencies. The halo cannot authorize writes outside the job scope. Large influence follows the feature/graph dependency rather than an unbounded margin.
- Use half-open canonical lattice ownership for grid-local candidates, including negative coordinates and corners; named cross-chunk entities use a stable durable feature/entity owner independent of load order. A bridge or house crossing chunks has one authoritative ID, with multiple derived presentation pieces/references if necessary. No duplicate colliders or actors. Shared resource leases govern disposal.
- Derive random streams from world seed, stable feature/entity/candidate identity, provider and recipe version and purpose. Stable ordering, numeric tolerances and canonical serialization apply. Do not use job arrival order, shared mutable RNG or mutable array indices. Deterministic equivalence refers to a pinned plan/inputs; different authorized decisions or commitments may change results.
- Exact F11 whole-World revision, writer/timeline/session/job fencing and a serialized authoritative commit remain the V1 contract. Same-snapshot compatible proposals may form one bounded atomic batch after joint verification, including negative queries, collision and obligations. If A publishes separately, B's old proposal is stale even if disjoint. Revalidate/rebind/re-solve against fresh inputs before publishing; no unchecked merge.
- Rematerializing committed recipes is resource work, not a semantic mutation; fence against recipe/timeline and demand, not an unnecessary World write. Save/replay uses accepted recipes, IDs, commitments, evidence and non-reproducible decisions with pinned dependencies (F12). Unloading is independent of activity. N02 bounded retry and authorized safe planning windows, N07 multi-focus residency and N01 readiness apply. If work exceeds budget, hold traversal at safe frontier, defer, degrade only permitted visual detail, or return typed failure; never fabricate readiness.

Example: A and B share a river and road crossing. Prepare bridge and both approaches once under the canonical bridge identity, let A/B build slices concurrently, validate interfaces and publish jointly where required. If A commits alone, B reuses the committed bridge/envelope on a fresh snapshot. Later C extends the open river/road frontier; a closed terminal endpoint cannot be extended without authority. Verify both generation orders, simultaneous jobs, unload/reload, LOD edges/corners and collision/navigation continuity, not just rendered pixels.

## 10. Performance: batching, caching and resource ownership

### 10.1 Batch without changing semantics

Do not schedule one worker job per tree, vertex, chair leg or tiny mathematical operation. Providers may support batch prepare/build over compatible independent inputs, or execute small pure helpers inline. Group by provider/version, operation, compatible input format and resource locality; cap candidate count, bytes, elapsed work and output size. Split expensive groups, propagate cancellation and return per-key results/errors. A batch is a scheduling optimization, not an authoritative transaction or permission to merge identities. Preserve per-candidate seed, stable key, dependency and error semantics. Batched and scalar execution must produce equivalent accepted facts for pinned inputs.

For 100,000 forest candidates, generate only relevant bounded tiles/halos and deterministic variant recipes, batch candidate acceptance, reuse mesh/material variants and use Babylon instancing/thin instances when interaction and LOD permit. Avoid allocating 100,000 scheduler nodes or full ECS rows merely for visual trees. If a tree is semantically promised or interactive, retain its stable candidate/entity identity and authoritative state; use lazy recipe-backed realization only under explicit completeness and authority contracts. A presentation-only tree cannot silently become a historical witness or satisfy an entity query. Promote a truly undefined candidate only through normal Ensure/genesis rules with deterministic binding and no duplicated identity. Destroyed/changed candidates require durable state so regeneration does not resurrect them.

### 10.2 Correct cache keys and invalidation

Separate caches for immutable package resources, pure parameterized assets, prepared descriptor/feasibility outputs and local materialization. Use content-addressed keys with canonical serialization, schema/algorithm/provider/package/dependency versions, resolved params, seed/purpose, exact frame/scope/LOD as relevant, input descriptors, boundary/field/reservation versions, constraint and context/query fingerprints. Include all output-affecting inputs and negative/completeness dependencies, not just provider ID + seed. Distinguish shape recipe reuse from identity-bound descriptors/assignments; never reuse a cached entity or part binding for another identity without explicit valid rebinding.

A cache hit is a reusable artifact, not new evidence for changed assumptions or authorization to commit. Verify digest/schema, relevant dependencies and guarantee scope; revalidate against the current accepted inputs and exact F11 publication snapshot. Cache evidence only with its assumptions; never cache a heuristic failure as permanent infeasibility. Do not cache mutable Babylon handles, running mechanics or authoritative World rows in a worker cache. Runtime resource sharing has explicit leases/refcounts, version fences and disposal ownership. Avoid mutable shared buffers unless ownership and synchronization are documented. Reject stale/canceled outputs and release provisional assets.

Start with bounded memory caches, versioned content hashes, in-flight coalescing for identical pure jobs, LRU or simple measured eviction and per-session dependency tracking. No general distributed cache service in V1. Persist accepted recipes/decisions separately from evictable caches. If a dependency cannot be represented reliably, disable cross-session caching of that operation. Pin package versions; no silent substitution of historical recipes. Test cache-on/off, batch/scalar, cold/warm and differing worker order against the same oracle.

### 10.3 Budgets, scheduling and instrumentation

Use one bounded worker pool and queue with priority for imminent entry, actor/camera needs and traversal frontier; avoid starvation of required dependencies. Control job count, candidate count, graph expansion, search iterations, halo/dependency scope, temporary/output bytes, upload work per frame and residency. Main/render thread owns Babylon resource creation/disposal; transfer typed arrays, avoid copying entire World snapshots or large buffers. Group small jobs, measure actual overhead before adding complexity. Use cancellation/fencing and explicit bounded outcomes. No unbounded retries or simultaneous loading of all packs.

Trace provider/version, scope, job/session token, dependency count, batch size, cache hit/miss reason, solve iterations, CPU/queue time, memory/transfer/upload sizes, stale/canceled results, verification failure and readiness latency; avoid sensitive data/high-cardinality telemetry (P05). Benchmark representative exterior/interior and multilayer scenes on target devices (P03). Set numeric budgets from measurements; no unsupported performance guarantee.

## 11. Package organization and extension workflow

Keep the existing repository layout and package boundaries; the following grouping is logical, not a mandatory directory migration:

- Core/semantic/generation/spatial/asset-SDK: contracts, indexes, orchestration, verification and common pure helpers, without concrete content dependencies.
- Independent packs: nature (terrain/water/vegetation), urban (settlement/transport/buildings), interiors (layout/furniture), underground, characters, vehicles, space, materials and mechanics. Packs may depend on pinned public contract/helper packages, not private implementations of unrelated packs.
- A new provider author needs public SDK/types, relevant contract schemas, manifest, fixture inputs and standalone harness. Register types/rules/properties/operations through existing namespaced mechanisms; prove independently authored pack composition without core changes. Package dependency cycles are rejected or redesigned; runtime planning cycles use F05, not module import cycles.
- Exercise the public extension boundary with the [Stage 1 pack-installation test](STAGE_1_WORLD_GENERATOR_PLAN.md#independent-pack-installation-test). It composes new geometry across existing building ports, discovers pack-defined inputs from the existing form and verifies its actual product.
- Discover metadata without executing all code. Validate package integrity, schema, compatibility and permissions. Trusted curated modules first; remote arbitrary JavaScript is not safe merely because it runs in a worker (P04). Validate size, finite geometry, resource counts, time limits, capabilities and evidence; use watchdogs and explicit failure. Untrusted community sandboxing remains a separate unresolved security problem.

## 12. Risk resolution and verification

[PROJECT_ISSUES.md](PROJECT_ISSUES.md) is the sole status register. The following design mitigations are binding for builder work, not claims that every broader open issue is solved.

| Failure mode | Required design mitigation | Tracking |
| --- | --- | --- |
| Mega-builder or micro-job explosion | Cohesive provider roles, local helpers, bounded dependency graph, batches | F07, P03 |
| Lost context or incorrect inherited style | Declared immutable scoped context, provenance, guarded defaults and explicit completeness | F02, F04 |
| Incoherent hybrid or false style/capability | Compatible family domains, observable realization, actual mechanic/part evidence and visual review | F01, F09 |
| Terrain/road/cave/providers overwrite one another | Single owner per variable/channel, proposed operations, bounded joint solve and independent verification | F05 |
| Independently authored packs cannot physically connect | Versioned typed interface contracts, shared canonical bindings, explicit validated adapters and end-to-end compatibility gates | P09, F12, N06 |
| Cache reuses obsolete geometry/negative occupancy or entity binding | Complete dependency/query fingerprints, explicit invalidation, fresh verification and immutable artifacts only | P10, F11 |
| Forest scatter duplicates, seams or history lost | Canonical candidate ownership, finite halo and boundary contracts, stable recipes/IDs, durable changes | F03, F06, F11 |
| Chunk generation starves or blocks | Bounded DAG/SCC scheduling, prioritized frontier, N02 safe windows, finite failure | N02, F07 |
| Unseen promise cannot later be built | Sufficient evidence and protected resources before committing; explicit pending otherwise | F06 |
| Actor spawned/moved or capability changed by builder improperly | Authorized genesis only, actual mechanics, one canonical World fact and dependency bindings | F10, N03, P07, P08 |
| Package version drift or LOD loses part | Pinned recipes/versions, stable part keys and recoverable migration/load error | F12 |
| Unsafe, excessive or broken extensions | Curated trust, validation, quotas, cancellation, separate security work | P04, P03 |

### 12.1 Builder regression gates

Implement deterministic headless/provider fixtures first; add integration, Babylon/Playwright screenshots, actual physics/navigation and save/replay where relevant. These gates supplement SL01–SL10, E01–E14 and existing semantic/narrative gates. A document or mock alone is not verification.

| Gate | Required adversarial oracle |
| --- | --- |
| B01 — Focus and extension | Add independently authored alternative chair and location provider; discover and compose via metadata/rules; no core genre dispatch; invalid schema/version rejected. |
| B02 — Styles and context | Gothic + futuristic + royal chair in historical tavern inside futuristic city; actual features and parts verified, hard technology conflict rejected, moving chair does not redesign it. |
| B03 — Coupled geometry | Theater too large for parcel; road grade conflicts with river/terrain; bounded feedback resolves compatible alternative or returns typed outcome; committed facts unchanged; heuristic failure is not proof. |
| B04 — Cross-pack interfaces | Two independently authored road/bridge and wall/door packs: test mismatched profiles, units, reversed orientation, unsupported version, missing clearance and invalid adapter; accept only actual compatible geometry and traversable connections. |
| B05 — Vertical city | Stacked roads, ground route, underground rail, tenth-floor port; projected crossings without junction remain disconnected; verify support/clearance, mode and actual transition readiness. |
| B06 — Interior and cave | Bunker secret exit, overlapping XZ caves at different heights, protected foundation, common portal, room access and deterministic placement; missing specialist explicit failure. |
| B07 — Placement and actors | Shared table, distinct seats and actors, counter, window and free access; collision/contact, initial state authority and actual later Sit action; no duplicate NPC on revisit. |
| B08 — Parallel seams and identity | A→B, B→A, concurrent jobs, multiple crossings, negative grid/corners, overlap halo, mixed LOD, unload/reload; identical pinned-plan ownership and boundary facts and valid physical seams. |
| B09 — Cache invalidation | Warm/cold/cache-off equivalent; change neighboring footprint, previously empty query, context, constraint, package version, boundary, frame or recipe; invalidate/revalidate affected outputs; stale proposal cannot publish. |
| B10 — Batch and resource cost | Scalar vs batch, fixed seeds and different schedule; same accepted candidate keys and facts; huge forest stress with bounded queue/memory, no per-tree worker explosion, cancellation/disposal and measured frame/transfer budget. |
| B11 — Exact revision and liveness | Competing commits, same-snapshot batch, stale result, ongoing simulation, cancellation, crash/replay; exact F11, N02 finite ready/blocked outcome and no leaked reservations. |
| B12 — Deferred future and lifecycle | Future theater/exit witness survives extension and save/load; missing resources block activation without rewriting commitments; moving-frame interior and cross-chunk bridge retain identity/parts. |
| B13 — Malformed providers | Invalid bounds, NaN, oversized output, fabricated capability, unexpected dependency and hung job; validation rejects, budget/fence prevents World corruption, resources reclaimed. |
| B14 — Candidate lifecycle | Visual-only forest candidate cannot satisfy an entity query; authorized stable promotion, destruction and reload preserve identity/absence; no resurrection or implicit plot effects. |
| B15 — Recognizable design | Two installed setting packs export similarly named ships. Generate two distinct class instances and revisit a named unique subject. Check exact scoped design/edition, authorized visual variant, actual bounds, part and LOD agreement, fixed reference views, missing pin, locked-size conflict and a deliberately authorized crossover. A new pack needs no change to core. |

Use stable seeds, canonical state/evidence hashes at the appropriate abstraction, independent checks and actual screenshots/metrics. Exact GPU pixel equivalence across hardware is not required; geometric and semantic invariants are. Record proof limitations and measured budgets, not blanket promises.

## 13. Implementation sequence and deferred choices

Align with the [engine roadmap](IMPLEMENTATION_PLAN.md#18-implementation-roadmap).

| Milestone | Builder subsystem scope |
| --- | --- |
| M2 | Registry/manifest, focused object providers, style mappings, prepared descriptors, optional declarative planning requests, typed interface fixtures, shared-variable coordinator and small placement/compatibility tests (B01–B04). |
| M3 | Complete the [Stage 1 generator](STAGE_1_WORLD_GENERATOR_PLAN.md) with exterior, city, building, interior, dungeon and cave packs, authored designs, field/graph/portal contracts, terrain composition, bounded dependencies, chunk ownership and persistence. Exercise B05/B06/B08–B12/B14/B15 at the advertised generation level. |
| M4 | Actual character/seat/door/transition mechanics, collision/navigation readiness, initial actor placement, stable parts and runtime resources; B07 and executable transition portions of B04–B06/B12. |
| M5 | Scripted director vertical slice with scene entry, adaptive requests, lazy refinement, negotiation, recovery and integrated regression gates. |
| M6–M7 | Studio authoring/preview, broader style/structure families, production cities/caves/vehicles/space, measured optimization and expanded independent packs. |

B13 applies from the first trusted pack implementation; untrusted execution is not enabled by these tests alone. Concrete algorithms (hydrology, road optimization, room packing, vegetation sampling, mesh/LOD generation), exact API shapes, physical package granularity, numerical tolerances beyond the shared spatial policy, worker batch sizes, cache budgets and external sandbox strategy require spikes and measured validation. Do not implement a universal optimizer, global hydrology/CSG engine, every possible provider, general distributed cache, separate placement rule language or arbitrary fine-grained concurrent World writes upfront.

**Success criterion:** A director can compose new locations and objects with independently extensible providers using the same semantic, spatial, orchestration and World contracts; local generation retains context and physical interfaces, bounded work can be parallelized without schedule-dependent committed facts, and new content normally requires only a pack or provider extension rather than a core redesign.
