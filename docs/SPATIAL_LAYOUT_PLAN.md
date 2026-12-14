# Scenurgy — Basic Declarative Spatial Layout

**Status:** V1 design and implementation requirements. See the [bounded painted-field checkpoint](STAGE_1_IMPLEMENTATION_STATUS.md#painted-fields-guide-measured-placement) for a partial implementation, not release acceptance.
**Parent:** [Engine architecture, §8](IMPLEMENTATION_PLAN.md#8-spatial-planning-semantic-fields-and-streaming).
**Related:** [Semantic layer, §8](SEMANTIC_LAYER_PLAN.md#8-builders-and-spatial-solvers), [incremental commitments](SEMANTIC_LAYER_PLAN.md#11-incremental-world-generation-commitments-and-persistence), [project issues](PROJECT_ISSUES.md).

## 1. Goal and limits

**Fundamental director freedom requirement (MANDATORY): The director may specify any characteristics of the future world at any level of abstraction, from global distributions to precise details of individual objects. Everything left unspecified is chosen autonomously by the engine within the given context, rules and constraints.**

Spatial authoring must be sparse and multi-scale: an approximate region, a population or coverage constraint, a density field, a road guide and one exact building pin may coexist in the same request. Determine unprovided object counts, footprints, topology and positions through applicable scoped semantic rules and specialist algorithms. A polygon or blank grid cell does not itself request occupation. Explicit exclusion, exact counts, unmarked samples and density targets have distinct meanings. No compulsory city/building hierarchy or per-object placement is required.

Allow the director, Studio, rules and asset-pack planners to describe the spatial arrangement of any kind of location at the level of detail they need: terrain, settlements, rivers, forests, buildings, rooms, caves, dungeons, stations or moving vehicle interiors. The director may specify only semantic relationships, sketch the rough location, fix a particular feature precisely, or combine all three. Unspecified detail is delegated to providers. A city sketch must not require drawing its houses, nor a room sketch its furniture.

**One requirement format, different specialized algorithms.** Add spatial value types and registered spatial predicates to the existing typed semantic IR (Entity, Constraint, Rule), not a second rule language, universal geometry solver or separate authoritative world. Use vector shapes for sparse intent, fields for distributed properties and graphs for connectivity. Grid cells, planning scopes and streaming chunks are independent concepts. No fixed planet/city/building hierarchy.

V1 targets a useful general contract and a small set of working providers, not every conceivable shape, biome, topology or geometry operation. Unsupported operations/provider combinations return typed failure; packs can add operations and implementations through the existing SDK. Keep polygon booleans, continuous spline editing, generic constructive solid geometry, global hydrology and unrestricted world-wide optimization out of the initial core.

**Goal-driven spatial solving.** Treat connection, clearance, containment, adjacency, support and accessibility as typed goals that may be achieved by several eligible geometric implementations. A path between regions can be realized via a bridge, existing route, tunnel or other suitable provider only if the actual movement mode and explicit constraints permit it. Keep geometric evidence distinct from the semantic intention. A specialist receives a scoped spatial subproblem and returns proposals/prerequisites or classified feedback to the same semantic search; it does not select a whole scene recipe. Reuse shared predicates and ports across exterior, interior and moving-frame contexts. Follow [GD01–GD06](GOAL_DRIVEN_GENERATION_PLAN.md#acceptance-gates).

## 2. Minimal representation

Every shape is typed data referenced by existing semantic properties or constraints. A shape does not itself create an entity, nor does its geometry determine its type. One city can have a placement envelope, a chosen footprint and several district shapes; a river can have a centerline, width profile and banks. A sketch feature binds to an existing/provisional semantic role through normal Ensure/reference-binding rules. Reuse F03; do not infer object identity from equal coordinates.

| Primitive | Minimal V1 data | Typical use |
| --- | --- | --- |
| Point | 2D or 3D position | Landmark, required entrance, object placement hint |
| Path | Ordered polyline of 2D or 3D vertices | River centerline, road corridor, tunnel, wall |
| Region | Simple closed planar polygon | Forest, city, lake, room, allowed placement area |
| Volume | 3D AABB or planar region extruded over a height interval | Building envelope, cave chamber, underground clearance |
| Field | Bounded sparse scalar/categorical samples, or a registered deterministic sampler | Moisture, forest density, terrain height, zoning preference |
| Graph | Stable nodes/edges, with optional spatial bindings | Roads, room adjacency, cave connectivity, transitions |

A path can have a constant width in V1; variable width and curvature may be provided by specialists. Region holes and disconnected components may initially be represented by multiple regions and explicit exclusion constraints; polygon-with-holes support is not mandatory. Non-planar solids, SDFs, meshes and voxel data can be private specialist representations or versioned assets. Graph nodes/edges reference existing entities/parts or scoped plan keys; they are not a duplicate semantic graph. Use the existing N06 executable transition descriptors when graph edges imply runtime travel.

### 2.1 Frames, units and numerical conventions

All values carry or inherit a declared frame and dimension. Use meters, right-handed local coordinates with +Y up (2D pairs are X,Z in the declared plane); adapt explicitly to the rendering/physics convention. A floor-local frame can be attached to a building, a deck to a moving ship. Transform positions, directions and bounds into a common frame before cross-frame comparisons. Use conservative broad-phase bounds followed by an actual geometry test. Never compare unrelated local coordinates directly.

V1 supports rigid frame transforms and explicit planar/extruded bounds; unsupported transforms or ambiguous projections are rejected. Coordinate ranges, finite numbers, non-degenerate paths/polygons, consistent winding, no self-intersections, positive widths and valid height intervals are validated. Define one documented world-space tolerance policy (separate geometric precision from authorial tolerance), canonical rounding/serialization and boundary inclusion. No silent repair of invalid hard geometry. Use global/local-frame precision as required by the parent plan; do not rasterize enormous coordinates at fine resolution.

### Canonical input units

All entry points use the same versioned conversion before range checks, hashing, cache lookup and spatial indexing. In Stage 1, `scope.unit` scales only `scope.min` and `scope.max`. Shapes inherit the frame. Bare point, path, region and volume coordinates, field origins and cell sizes are in metres. Field indices stay integers and a field's `unit` applies to sample values. Typed measures and tolerances use their own units. Changing the display unit in a form must preserve the physical sketch.

1. Check the dimension against the schema. For decimal SI scales, shift the exponent of a bounded decimal coefficient exactly. Use the JSON number token or the shortest round-trip decimal for a TypeScript number. Bound digit counts and exponent range before expanding numbers. Convert host limits through the same path. Compare exact scaled bounds without adding an epsilon. Multiplying by a binary approximation of `0.01` can put 35 cm outside a 0.35 m limit.
2. Where a contract specifies a lattice, use checked signed integer ticks (millimetres in the reference fixture). Reject off-grid inputs to that contract at their source paths. Keep continuous geometry and solver intervals independent of this grid. For a binary64 field, round the scaled value once to nearest, ties to even, and normalize negative zero. Reject overflow, nonzero underflow to zero and hard bounds that change on canonical decimal round trip. Pin conversion and precision separately for non-decimal factors such as degrees to radians.
3. Hash the canonical IR. Pin the conversion policy with its schema and retain the original policy for historical command comparisons and restores. Never reinterpret a stored hash after an upgrade.

**SL01 regression.** In [G01 and G06](STAGE_1_WORLD_GENERATOR_PLAN.md#vitest-cases) and [GP02](STAGE_1_WORLD_GENERATOR_PLAN.md#preset-input-and-documentation-verification-gp01gp05), express the same symmetric scope as ±0.35 m, ±35 cm and ±350 mm with identical sketch and command identity. Require equal IR bytes and hashes at the host limit and under a wider grant. Reject 351 mm on either side of the original limit. Check a fractional millimetre under both lattice and continuous schemas.

### 2.2 Shape constraints, not a new rule engine

Use a few composable operations. Examples below are illustrative trusted TypeScript combinators that normalize to the existing validated expression AST, not executable director-supplied code.

| Operation | Meaning |
| --- | --- |
| at / near / distance | Anchor or declared footprint distance within an explicit range |
| inside / contains | Whole specified footprint or volume within another shape, not merely its center |
| matches | Selected geometric representation matches a target within a declared metric and tolerance |
| intersects / disjoint | Declared surfaces, footprints or volumes intersect or avoid each other, with contact/clearance policy |
| follows | A path follows a guide within its permitted corridor/tolerance; required endpoints and ordering are separate constraints |
| connected | Required graph connectivity for the specified nodes, mode and scope |

Hard constraints restrict feasible assignments; soft preferences rank alternatives. Exactness, inclusion, approximation and exclusion are ordinary combinations of these predicates, not a new priority system. A region may be a maximum city extent, required coverage or preferred area; the author must say which. A line may be an exact centerline or just a guide. No default assumption that drawing a polygon means its entire area must be occupied, or that the center of a shape is its only relevant position. Exact constraints always identify which geometry they bind (centerline, footprint, envelope, anchor, etc.); a tolerance of zero uses the documented canonical precision. Providers advertise supported predicates and metrics. Unknown operations are never ignored.

Rules and context supply semantics. A forest can contain a town, a bridge can cross a river, and a cellar can sit under a house. **Intersection is a geometric fact, not inherently a semantic conflict.** Apply typed compatibility, clearance, occupancy and crossing obligations to the affected geometry and scope. Do not globally prohibit polygon overlap. Unknown/unset field samples are not zero; categorical channels do not blend numerically by default. Compose overlapping field inputs through existing scoped precedence and channel-specific rules; incompatible hard assignments conflict. Do not silently average hard requirements.

### 2.3 Sketches and fields

Studio drawing is an optional authoring adapter: points, polylines, closed areas, simple brushes and references to semantic roles. Director JSON supplies the same normalized data. A polygon can constrain a forest-density field without requiring a permanent bitmap. Providers can rasterize locally at their chosen resolution, use spatial indexes or evaluate a field analytically. If a raster approximation cannot validate a hard boundary at the required precision, refine or verify against the canonical shape. A pixelated preview is not authoritative geometry.

Store sparse shape records and bounded field data/sampler recipes; use an R-tree, BVH or equivalent for intersecting extents and a graph adjacency index for topology. Indexes are derived from World or a provisional session. No full-world grid, per-pixel entity, per-vertex event or mandatory uniform resolution.

**Bounded scalar slice.** A cell-constant field uses half-open cell ownership for points.
For a positive-area rectangular footprint, every positive-area overlap requires a sample,
but touching the boundary of an adjacent cell is not occupation. The initial
`spatial:fieldAtLeast` predicate tests the minimum across the complete projected footprint
for dimensionless channels, not a point chosen by the placer. The same predicate can be
declared hard (admissible placement) or soft (rank physically feasible alternatives);
unknown/missing coverage cannot establish compliance. This does not make a sketch into an
entity, enable categorical interpolation, or assume water, forest and habitation cannot overlap.

### 2.4 Evidence for hard spatial predicates

Record the geometry target, frame, metric, units, inclusion/contact policy, tolerance, input versions and achieved value or sufficient construction in the witness. Choose the check according to what the request actually promises.

| Predicate | Minimum check and counterexample |
| --- | --- |
| Footprint inside a simple, possibly concave region | Check the footprint boundary and interior under the declared contact policy. In a U-shaped lot, every corner of a house can lie inside while a wall crosses the notch. In a planar simple region without holes, split footprint edges at boundary intersections, test the open subsegments and classify touching/collinear intervals. Handle exclusions separately. |
| A path follows a guide | Declare direction, endpoints, distance metric and permitted error. A bounded deviation towards the guide alone allows a tiny path to satisfy a long guide. If full ordered coverage is required, verify a monotone correspondence covering both paths and their endpoints, or return unsupported for that metric. |
| Walkable connection | Return ordered traversable surfaces, compatible ports, support, slope, width, headroom and a swept clearance witness for a declared agent profile. A graph edge across two stacked floors, a wall or an unopened terrain cap fails the geometric check. Live movement also requires current readiness under N06. |
| Raster or sampled field satisfies a hard bound | Use the registered interpolation rule and a conservative error bound or exact per-cell/segment check. Refine ambiguous cells within budget. A few sample points alone cannot certify continuous clearance. Missing coverage stays unknown. |

Clipping, smoothing, triangulation, terrain grading and LOD transitions can change previously checked geometry. Verify after the last operation that affects the promised surface, collider or port. A shared quantized lattice can give exact seam samples within its declared domain. Quantizing a director's hard input requires a compatible declared precision. If error bounds cannot decide a predicate, refine or return unresolved. The [Stage 1 provider algorithms](STAGE_1_WORLD_GENERATOR_PLAN.md#5-world-generation-algorithms) give construction and verification procedures.

## 3. Example requests

### 3.1 Two cities of different eras separated by a river

The director can request named City roles with medieval and futuristic context, a River between them, and a traversable connection if the story needs one. With no sketch, the regional planner chooses suitable shapes. With a sketch, the same semantic request gains explicit spatial constraints.

Illustrative normalized request fragment (role bindings, scope and authority follow the existing protocol; not a frozen wire schema):

```json
{
  "frame": "region:demo",
  "units": "m",
  "shapes": {
    "westArea": {"kind":"region","vertices":[[0,0],[800,0],[900,800],[0,700]]},
    "eastArea": {"kind":"region","vertices":[[1300,0],[2400,0],[2400,900],[1400,800]]},
    "riverGuide": {"kind":"path","vertices":[[1100,-500],[1000,300],[1200,1000]]}
  },
  "constraints": [
    {"op":"inside","args":["westCity.footprint","westArea"],"strength":"hard"},
    {"op":"inside","args":["eastCity.footprint","eastArea"],"strength":"hard"},
    {"op":"follows","args":["river.centerline","riverGuide",20],"strength":"hard"},
    {"op":"connectedPath","args":["westCity.entrance","eastCity.entrance","walk"],"strength":"hard"}
  ]
}
```

Elsewhere in the same request bind distinct City roles, set their eras, require the river width range (e.g. 60–80 m), the river's separating relationship within the declared planning scope, non-flooded buildable sites and required coverage/scale of both settlements. The footprint constraints alone do not guarantee meaningful city size or separation. Separation means a declared scoped geometric/topological predicate, not just comparing centroids; the river guide and endpoints must support the desired interpretation. A crossing is required only if the chosen route and constraints need one. A bridge, tunnel or ferry can be selected by registered providers if permitted; require a Bridge explicitly when the plot requires one.

The regional provider resolves terrain, river corridor, bank elevations, settlement envelopes and connecting route. City planners refine districts, roads, parcels and building roles; the local spatial solver positions prepared buildings and entrances. Context inheritance applies within each settlement, not across the river by coordinate proximity. Local overrides still work. Reserve the crossing and approaches before committing a guaranteed walkable route; use actual traversal readiness checks before actors move.

### 3.2 Bunker and cave network

Reuse Point for surface entrances, Path for a corridor or tunnel guide, Region for room placement and Volume for the underground envelope. A bunker rule ensures rooms/corridors and a connected access graph; the director may require a reactor at the far end, a secret exit, or fix only the corridor alignment. Room providers choose wall locations, doors and furniture subject to actual clearance and connectivity.

Two caves can overlap in horizontal projection while occupying different height intervals. A shaft connects their explicitly bound 3D endpoints; a terrain opening and tunnel share one portal transform and clearance contract under F05. A cave provider may use a local voxel/SDF algorithm while an interior provider uses polygon partitioning. Both receive the same semantic requirements and return evidence under the same contract. Verify that cavities do not accidentally intersect protected foundations, that doors/openings connect actual traversable geometry, and that promised exits have valid exterior support.

### 3.3 Nested and moving locations

A station, ship or train has its own frame. Decks and compartments can use local planar regions with height intervals; stairs, hatches, docking and boarding connect frames via N06. A ship's interior sketch is unchanged as the ship moves. Streaming uses frame-aware bounds and residency demands; do not rebake the entire interior in planetary coordinates or create a duplicate ship when it crosses a terrain chunk. A nonmetric portal can connect locations without a physical path between their world coordinates.

## 4. Planning and builder integration

Reuse GenerationCoordinator, the existing bounded semantic search and specialist feedback contract (F05). A regional layout is an ordinary generation-plan fragment with entity/feature references, assigned shapes, unresolved domains and evidence. No new authoritative subsystem.

1. Normalize a request against the pinned catalog and World snapshot. Bind roles, validate geometry and constraints, collect affected scope, existing facts, obligations and reservations.
2. Resolve coarse shapes, envelopes, graph connectivity and long-range dependencies only as far as needed by the request's commitment/evidence level. Providers derive child requirements via normal rules/requests; choose their own geometry algorithms. Keep alternate choices provisional.
3. Refine local layouts using bounds, footprints, semantic parts, clearances and portal transforms from prepared providers. Resolve coupled decisions by shared variable ownership and bounded feedback (e.g. a theater needs a larger parcel; a tunnel needs a different entrance). Do not force a fixed hierarchy or recursive synchronous worker waits.
4. Materialize requested detail from the validated plan; independent tasks can run in parallel. Verify delegated hard predicates at their declared scope against actual assignments/descriptors and relevant dependencies. Return witnesses, proven cuts under assumptions, exact rejected assignments or unknown. Failure of a heuristic or missing support is not a proof of infeasibility.
5. Commit only through World using F11, recording stable IDs, chosen recipes/versions, constraints/evidence, reservations and shared spatial commitments. Stream presentation separately.

An illustrative provider input can be ordinary GenerationProps:

```ts
interface SpatialInput {
  readonly frame: FrameId;
  readonly scope: Bounds;
  readonly features: readonly ResolvedFeature[];
  readonly constraints: readonly ConstraintRef[];
  readonly children: readonly PreparedDescriptor[];
  readonly boundaries: readonly BoundaryContract[];
  readonly reservations: readonly ReservationRef[];
  readonly seed: Seed;
  readonly token: GenerationJobToken;
}
```

All named types are conceptual references to existing SDK concepts or minimal data records to implement, not a second provider API. Include exact dependencies/versions and shared variable domains in the existing specialist contract. A local layout builder receives only relevant prepared children, never all meshes in the parent region. A planner can output coarse child envelopes and requests before geometry preparation. Geometry-owned variables may remain unresolved until their assigned specialist solves them. No builder silently changes director constraints.

Different providers can use road graph and parcel subdivision, room partitioning/packing, tunnel routing, terrain sampling or vegetation point sampling. The core needs only frame/shape validation, spatial lookup, basic predicates, delegation and orchestration.

## 5. Incremental planning and streaming

### 5.1 Distinct scales

A planning scope is a bounded spatial and dependency region chosen to solve the current obligations. It may span several chunks or be contained within one room. A streaming chunk is a resource/lifecycle partition, not a semantic entity, a fixed planning domain or an object owner. A field tile is an implementation detail independent of both. Use nested plans when helpful, but no mandatory levels or containment tree for overlapping features.

Coarse planning defines major topology (river/road paths, settlement envelopes, portals, critical sites); local planning refines parcels, room boundaries and placement; materialization creates meshes, collision and navigation. These are logical stages, not mandatory stages for every provider. Plan only the bounded dependency closure necessary for the requested outcome. A large city does not require all building instances or meshes on first entry. Explicitly distinguish committed facts, reversible provisional plan choices, durable deferred obligations and residency.

### 5.2 Deferred content

Follow F06 without weakening it. A coarse promise (e.g. city occupies a reserved envelope) may commit at that abstraction. A guarantee of a future accessible theater or a bunker with three reachable rooms needs sufficient feasible extension evidence and protected resources at the promised level. Solve detailed layout early if necessary; defer only materialization. Pending goals without evidence remain pending and require explicitly authorized partial results. A reservation is not proof of feasibility by itself.

Later requests may refine undefined parts while preserving committed facts, boundary contracts and earlier guarantees. Never treat absence of a loaded mesh or unobserved content as permission to alter history. Changes to committed facts require ordinary authorized World transitions. A revision of uncommitted layout may invalidate provisional work; fence it and recompute. Persist accepted spatial records, obligations, evidence, seeds, versions and necessary non-reproducible artifacts through the existing event/checkpoint protocol. Rebuild indexes after replay, not the historical layout using newer rules.

### 5.3 Open boundaries and extension

Distinguish an explicit terminal boundary from an open planning frontier. A closed city envelope can be extended only if the governing constraints and commitment allow it; an open road/river/tunnel end carries an explicit continuation obligation, not a fake endpoint. Do not assume that every finite sketch is infinite. Open extensions retain feature identity, direction, elevation/profile, topology and constraints as applicable. A planner extends the unplanned side from the shared commitments and may reserve future capacity.

Global properties (drainage to an outlet, end-to-end route connectivity, mandatory destination) can require a larger bounded coarse plan or a constructive extension witness. Local continuity alone cannot prove them. If neither is available within budget, report the exact pending scope or return BudgetExceeded/Unsatisfiable as appropriate; do not fabricate a guarantee. V1 need not support an infinite world or global hydrology solver.

## 6. Seamless parallel chunk generation

### 6.1 Shared feature and boundary contracts

Generate overlapping detail from a single agreed plan snapshot, not independent random global plans in every chunk. A long river, road or cave has one stable feature ID, and a bridge/building crossing partitions has one owner record and overlapping spatial references. A canonical shared boundary key is independent of the requesting side: frame, partition scheme/version, canonical adjacent chunk pair (or shared lattice face/corner), feature ID and stable crossing/part key when applicable. Support multiple crossings by the same feature; do not key by chunk pair alone. Keep stable logical key separate from the contract revision. The coordinator resolves and validates contracts before dependent independent jobs run; assign one variable owner under F05, with other specialists constraining/consuming it.

A boundary contract contains only the data required by the feature's provider and checks: shared position/transform, direction/tangent convention, width/cross-section, elevation/water level, endpoint connectivity and clearance as applicable, plus recipe/version and evidence references. Terrain may instead share canonical world-coordinate samples/sampler. Example: two chunks reference the same river centerline crossing, bank/profile samples and water elevation. A road bridge also needs the shared river/road intersection, approaches and safe clearance. Cave/terrain portals reuse the same canonical transform and opening. Provider-specific boundary payloads are typed and versioned; no giant universal schema.

A centerline point and width alone may not guarantee bank mesh, surface, collision or navigation continuity. Providers must specify sufficient boundary data and validators at their abstraction; use shared samples, consistent tessellation or explicit stitching/transition geometry. Handle LOD seams independently and verify actual support across edges/corners. If an existing committed boundary is incompatible with a new requirement, solve a compatible transition where allowed or return a conflict. Never let a late neighbor overwrite the accepted contract.

### 6.2 Per-job inputs and deterministic ownership

Query the spatial index for a chunk's bounds plus provider-declared influence margin (halo), transforming bounds between relevant frames. Include intersecting shapes, field sources, relevant graph edges, shared boundaries, reservations and prepared inputs. The halo is read-only context, not a second owner of its content. Local effects use finite declared influence bounds; follow graph/semantic dependencies explicitly for longer-range effects, not an arbitrarily large halo. Graph clipping must preserve original feature/edge identity and connectivity; clip only the local view, retain its link to the parent topology. Unknown dependencies require planning, not treating missing data as empty.

Use a stable owner key for every cross-chunk entity or sampled candidate. For grid-local content choose canonical lattice/half-open cell ownership (including negative indices, exact edges and corners); for a named building/bridge/river choose one durable feature/entity owner assigned by the plan, independent of load order. Neighbors hold references or derived clipped presentation pieces, not duplicate authoritative entities. Overlapping vegetation candidates use consistent deterministic keys, priority and neighborhood samples to avoid duplicates and spacing conflicts. Only unload shared resources when all residency references/actions release them.

Derive random streams from stable world seed, feature ID, provider/version and stable local purpose/candidate key, never job order, mutable array index or a shared random generator. Canonicalize traversal/order and numeric policies. Persist non-reproducible accepted decisions. For identical pinned plans, generation schedules must not change shared facts, ownership or boundary contracts; different authorial decisions/revisions may legitimately change uncommitted detail.

### 6.3 Scheduling and commitment

```mermaid
flowchart TD
    A[Director / rules / sketch] --> B[Bounded joint spatial plan]
    B --> C[Coordinator: snapshot, shared contracts, dependency jobs]
    C --> D[Worker A: local detail]
    C --> E[Worker B: local detail]
    C --> F[Worker C: local detail]
    D --> G[Joint validation and atomic World commit]
    E --> G
    F --> G
    G --> H[Streaming / materialization / readiness]
```

Use the existing bounded worker pool and job DAG (F05). Workers consume immutable inputs with pinned catalog, base revision, timeline/writer/session/branch/job tokens and dependency fingerprints; return provisional assignments/descriptors/evidence, never mutate World. Schedule only ready jobs; coupled work belongs to a bounded iterative component. Cancel obsolete jobs and dispose temporary buffers. Limit concurrent preparation, memory, search scope, halo size and main-thread uploads.

V1 F11 uses exact whole-World revision validation and one authoritative writer. Several independent chunk details may be prepared at the same revision; if a single bounded request requires atomic compatible publication, validate their combined result and commit one batch. If A commits separately, B's old authoritative proposal is stale even if disjoint: discard/rebind/re-solve on a fresh snapshot. Immutable artifacts may be reused only after dependency validation and fresh joint verification. No unchecked rebase, concurrent neighbor mutation or worker-side reservation commit. Final validation must check new overlapping footprints, negative queries, shared obligations, topology and identity in the combined result, not merely each worker independently.

An unloaded but committed chunk can rematerialize existing recipes without creating new facts or advancing World revision; fence resource results against the correct recipe/timeline and activation demand. If fresh semantic content is required, use the full authoritative transaction. Under ongoing simulation use the bounded retry, authorized safe planning window and frontier readiness policy N02; never enter missing collision/navigation or promise unbounded seamlessness. Multi-focus residency follows N07.

### 6.4 Small scheduling example

1. The first request resolves a river and major road through adjacent chunks A and B, plus the shared crossing contract and required approach reserves. Both chunks receive the same pinned plan; only the player's current area must be materialized.
2. A and B prepare detail in parallel. A needs a bridge footprint that extends into B. The bridge has one ID and owner; B consumes its envelope and access constraints. If either proposes an incompatible parcel, the coordinator revises provisional layout before commitment.
3. If both were one joint commitment, publish the validated batch. If A is committed first, B retries against the new revision and committed boundary/bridge; it must not duplicate or relocate the bridge.
4. The player travels to B, which may be committed but unloaded, or still undefined beyond the protected approach. Prefetch/resolve readiness; do not cross an unready frontier. On unloading A, retain feature identity, accepted layout and required shared resources.
5. Generate chunk C later. It extends only the open river/road frontier, preserving B's accepted boundary. A demand for a lake over the committed road is rejected if incompatible, rather than changing B from behind the player's back.

## 7. Implementation scope and regression gates

Implement initial helpers during M2/M3 and integrate with the existing milestones. Do not develop every provider before testing the contract.

- V1 core: frame-aware Point, Path, Region, simple Volume; minimal typed field/graph references; canonical shape validation and core spatial predicates; derived index; bounded feature query and shared boundary/ownership records. Reuse existing semantic normalization, specialist feedback and transaction paths.
- Start with two reference compositions, exterior terrain/river/settlement and interior envelope/rooms/doors. Extend these through independent packs for the Stage 1 release with city streets and parcels, multi-floor houses, furnished rooms, graph-driven dungeons, volumetric caves and a shared terrain opening. Include a vertical or cross-frame portal fixture. The [implementation order](STAGE_1_WORLD_GENERATOR_PLAN.md#9-implementation-order) distinguishes the first vertical slice from release coverage.
- Streaming: generate adjacent chunks, persist shared features and reserves, reload and extend. Reuse existing worker scheduling, readiness and save/restore gates. Add optional Studio editing after canonical data and tests; director JSON must work without a drawing UI.

| Gate | Required oracle |
| --- | --- |
| SL01 — Intent vs sketch | Same semantic request with no shapes, partial guides and explicit shapes; unconstrained layout remains free; exact/inside/follows/soft distinctions tested; invalid shape or unsupported predicate rejected. |
| SL02 — Two eras | Two city envelopes and separating river; distinct roles/context, route/crossing only as required, no unauthorized bank occupation; impossible hard overlap returns a justified conflict or unknown if search is incomplete. |
| SL03 — Interior / 3D | Bunker with rooms/corridor and secret exit; upper/lower caves with overlapping XZ bounds; shared portal and actual clearance verified; missing provider typed failure. |
| SL04 — Parallel seams | A→B, B→A, concurrent schedules and corner cases including negative coordinates, multiple crossings, mismatched LOD, actual terrain/water/road/tunnel and collision/navigation seams; equal accepted boundary/identity facts for a pinned plan. |
| SL05 — Shared entities | Bridge/house across chunks, overlapping halos, repeated generation/unload/reload; one entity/owner, valid references, no duplicates or premature disposal. |
| SL06 — Lazy extension | Open river and city frontier extends without changing prior commitments; closed endpoint remains closed; far route/witness reserved; reject blocked extension without inventing a global guarantee. |
| SL07 — Coupled failures | Parcel too small, blocked tunnel, conflicting occupancy; sound feedback and bounded retries; never weaken hard predicates or prune from heuristic failure. |
| SL08 — Concurrency / persistence | Stale revision, canceled worker, conflicting requests, same-snapshot batch, serial retry, crash/replay and package change; exact F11, F06 obligations and stable canonical IDs survive. N02 finite ready/blocked outcome under continuous commits. |
| SL09 — Bounded cost | Run the [paired sparse-world fixture](STAGE_1_WORLD_GENERATOR_PLAN.md#resolve-ownership-before-scheduling). Increase the logical region from 1 km to 100 km with the same local demand, finite halo and explicit nonlocal contracts. Compare allocated cells, feature/index reads, bytes and time-to-ready. Adding a far district leaves local detail bounded. A later required connection to it has an explicit dependency or incomplete evidence. |
| SL10 — Moving space | Local ship/deck layout remains stable while frame moves; transition/readiness verified via N06/N07; no duplicated World entities. |

Use unit tests for geometry/predicates, property-based tests for partition/ownership and schedule permutations, integration tests for evidence/commit/replay and fixed-seed visual checks for both reference providers. Record tolerances, pinned versions and diagnostics through existing telemetry (scope, feature/boundary IDs, revision, seed, dependency counts, conflicts, retries, timings). A visually plausible screenshot is not proof of connectivity or collision validity.

## 8. Critical issues and deliberately deferred complexity

The following are spatial refinements of the existing issues, not a parallel issue register. See [PROJECT_ISSUES](PROJECT_ISSUES.md) for authoritative statuses.

| Concern | V1 design response | Related issue |
| --- | --- | --- |
| Contradictory shape semantics / overlapping providers | Explicit geometry target, predicates, scoped rules and shared variables; joint validation; no implicit weakening | F05, F13 |
| Unseen promised content and long-range topology | Bounded coarse planning with sufficient witnesses/reservations or explicitly pending result; open/closed frontier | F06 |
| Conflicting borders, duplicated features, stale parallel jobs | Canonical shared contracts, one owner, immutable jobs, exact revision serial commit | F11 |
| Explosion of geometry/constraints | Spatial index, sparse fields, bounded scopes/halos, dependency closure, indexed specialist constraints | F07 |
| Multilevel/moving geometry and crossing validity | Frame-aware volumes, shared portal descriptors and runtime readiness | N06, N07 |
| Starvation at streaming frontier | Existing bounded safe planning window, prefetch and safe stop policy | N02 |

The design addresses these failure modes at the contract level. No runtime fix is claimed. F07/F13 and other broader open issues retain their statuses; benchmark thresholds, exact geometry-library choice, tolerance constants, provider-specific boundary schemas and the scalability of long-range planning remain to be validated. More sophisticated geometry, distributed commits and full-scale procedural algorithms are deferred until concrete requirements justify them. Do not create another solver or data model merely to support a new kind of location.

**Background inspiration:** R. M. Smelik et al., [A Declarative Approach to Procedural Modeling of Virtual Worlds](https://research.tudelft.nl/en/publications/a-declarative-approach-to-procedural-modeling-of-virtual-worlds/). Scenurgy uses its own existing semantic and authoritative World contracts; this reference is inspiration, not a dependency.
