# Scenurgy — Engine Architecture & Implementation Plan

[Documentation](README.md) · [Generation foundation](VECTOR_WORLD_GENERATION_PLAN.md) · [Issue register](PROJECT_ISSUES.md)

This plan describes the production generation architecture and where future
runtime systems can attach. It is not a claim that every runtime proposal below
has shipped. Consult the [editor guide](../apps/client/generation/README.md) for
current controls, native screenshots, measured results and limitations.

## 0. Fundamental architectural requirement — universality, flexibility and simplicity

The director may specify any **supported** characteristic at any supported
scale. Preserve hard constraints and choose unspecified details autonomously.
Prefer composable primitives to named scenarios. An era name, for example,
supplies context to a provider; it should not select a special city algorithm.
Implement the smallest mechanism that covers materially different inputs. Add
vocabulary or geometric capabilities where justified; do not promise
unbounded intent or silently reinterpret unsupported requests.

### Mandatory anti-specialization review — how to detect architectural drift

Use independent holdouts, as when evaluating a model on examples it did not
train on. Trace an authored request to its realized supports, joins, surface
parts, placements and result. Change seed, map scale, ordering, shape, provider
or specificity. Remove an input that should affect the output. Try an
impossible or unsupported combination and require the right diagnostic.
Changing only a preset name should not change the algorithm. See
[generalization gates](tests/GENERATION_GENERALIZATION.md) and
[implementation acceptance](VECTOR_WORLD_GENERATION_PLAN.md#fixed-acceptance-matrix-independent-of-implementation-presets).

### Fundamental requirement — performance and responsiveness on weak devices

Plan on demand. Bound background jobs, admitted geometry bytes, worker and
render residency, and main-thread work. A camera still needs input and status
while a window loads. Test on a physical modest smartphone before claiming
mobile readiness. Software Chromium can verify paths and output, not phone
frame rates, thermal limits or peak native memory.

### Fundamental requirement — comprehensive English documentation and explainable code

Each maintained module describes purpose, ownership, contracts, limits and
reproduction in a linked README. Complex math and ownership boundaries explain
units, invariants and reasons. Both the source links and documentation substance
are reviewed as part of completion.

## 1. Vision and scope

Scenurgy is a high-level game and cinematic engine built around reusable assets
and meaningful spatial structure. The current first-use path is **Home → New
world**, which opens the vector map and then an explorable Babylon scene.
Models and Studio inspect assets independently. Future actions, actor control,
authoritative simulation and narrative continuation have their own evidence
and readiness requirements.

## 2. Architectural decisions and invariants

- Keep the director document, transient generated occurrences, durable facts,
  and Babylon objects separate. A rendered preview is neither a durable World
  nor evidence of playability, physics or a successful narrative effect.
- Keep validation and planning independent of UI. Region and page addresses
  derive from signed absolute coordinates and the seed, not scheduling,
  floating rendering origins, or example names.
- Resolve object classes through one typed provider catalog. Generic geometry
  consumers do not know a pack's internal parameters or build methods. Native
  builders and independent verification own their geometry.
- Workers return data, not callbacks or side effects. Tag work by document
  revision, job and representation; discard stale and canceled results before
  allocating or replacing live render resources.
- Preserve material, semantic part identity, support boundaries, and
  inappropriate-asset exclusions across tiers. Disabling higher detail must
  not invalidate a required placement.

## 3. System architecture and repository layout

| Layer | Responsibility |
| --- | --- |
| [Editor](../apps/client/generation/README.md) | Editable vector document, validation, request and cancellation, viewing and resource cleanup |
| [Generation pack](../asset-packs/generation/README.md) | Admission, geometry, contextual source and region preparation, signed pages, domain algorithms, class resolution |
| [Asset packs](../asset-packs/README.md) | Native builders and material/part mappings; public contracts at pack leaves |
| [Asset SDK](../packages/asset-sdk/README.md) | Versioned builder descriptors and assumptions for realizable geometry, policies, and bindings |
| [Tests](TESTING_PLAN.md) | Reference oracles, independent probes, negative and holdout cases, real browser evidence |

The [public VectorMap contract](../asset-packs/generation/contracts.ts) is
versioned, cloneable data. Coordinates are metres; right-handed +Y points up;
paths/polygons live in XZ; signed indices use floor division. The cold
authoring import never starts a geometry provider. The execution import can
prepare a reusable revision and generate demanded pages without browser state.

## 4. World model and spatial identity

A vector map owns stable authored IDs, seed and scoped values. Regions and
native occurrences have independent derived identities. An asset recipe
identifies reproducible stock, not an individual scene entity. Geometry is
page-local in transport; its world-space pose and owner remain stable across
time, view origin and LOD.

### 4.1 Time-scoped facts, genesis and refinement (N03)

For a future authoritative runtime, distinguish committed facts, complete or
incomplete historical coverage, attributed knowledge, disclosure, and plans.
Do not regenerate a committed fact or mistake unobserved for absent.
Genesis/refinement cannot invent a past event that conflicts with observed
history. Offscreen effects require authorized capabilities and causal records.

### 4.2 Executable cross-frame transitions (N06)

A future transition between rooms, terrain, vehicles or frames needs measured
ports, frame transforms, clearance, capability, actual mechanics, occupancy
and readiness. Coordinate adjacency and a graph edge are not sufficient.
Publish the crossing or report a blocked action without an implicit teleport.

## 5. Authoring and scoped context

The [vector admission rules](VECTOR_WORLD_GENERATION_PLAN.md#authoring-and-conflict-policy)
define supported points, strokes, polygons, exact pins and area quotas. A pin
or quota is not a provider instruction; the resolver selects compatible stock
using the class, seed, effective context and optional binding controls.

Overlay each value through the map, relevant region or floor, feature/parent
and child, then apply explicit native controls. A zero-valued axis is not unset.
Do not collapse a mixed style into one preset or inherit values across
siblings. Diagnose contradictory equally ranked requirements with source IDs.

## 6. Local generation and native resolution

1. Admit vector shapes and index their bounds. Keep canonical IDs and exact
   predicates even for rotated or concave input.
2. Sample the requested signed region: terrain, water, inferred regions and
   routes are addressable before the origin is rendered. Derive coherent
   shared edges and canonical owners.
3. Reserve measured placements and hard features before optional cover or lot
   infill. Infer local roads and bridges, urban plots and native stock, or
   interior modules, join geometry and furniture. Use bounded alternatives
   for placement; a resource refusal is not a proof of impossibility.
4. Resolve compatible native stock through the registry, call its pack
   adapter, and verify the actual result. A provider that can meet a class but
   cannot fit the requested footprint is not a valid realization.
5. Emit bounded page packets with owners and diagnostics; the Worker-to-
   Babylon boundary fences revisions and swaps coherent preview windows.

Use no provider-specific placement switch in the editor. Higher-order domain
algorithms may consume an explicit narrow geometry interface, such as a native
road section, rather than adding a global search layer.

## 7. Asset SDK, packages and delivery

Packs expose typed independent builders, versioned descriptors, capabilities,
effective parameter schemas and applicable provenance. Real material slot and
part attribution come from construction or an authored mapping. Use separate
quality and LOD policies; related representations retain stable semantic
bindings. See [builder architecture](BUILDER_ARCHITECTURE_PLAN.md),
[materials](MATERIALS_PLAN.md), and [authored design identity](adr/0002-setting-content-and-first-generator.md).

Only trusted executable providers may build geometry. Never run code supplied
in a map. Different packs may implement the same native class through the
public registry without activating unrelated classes. Preview cannot grant
runtime authority to those providers. Validate attachment ports, clearance,
support, transform frames and actual material outcomes rather than trusting
labels.

## 8. Spatial planning and streaming

[Spatial layout](SPATIAL_LAYOUT_PLAN.md) separates broad regional sources,
shared terrain/edge samples, local domains, and demand windows. Transfer one
owned copy of each actual result; neighbor replication never creates a second
identity. Publish new windows atomically and retire unused scene resources.
A camera can move through ready geometry while adjacent chunks prepare;
constrain it at the loaded frontier if generation falls behind.

### 8.5 Bounded forward progress and traversal safety (N02)

Rendering and physical readiness are distinct. A future player runtime must
prioritize reachable support, pin the actual resources required by the route,
report blocked/unknown readiness, and bound retries. Use exact authoritative
revision checks and keep stale work from committing; a safe pause at a
reachable frontier is preferable to stale writes or falling out of the world.

## 9. Commands, actions, events and simulation

For the authoritative runtime, a command is requested intent, an action is a
scheduled execution with barriers and cancellation, and an event is a
recorded accepted fact. Effects, command outcome and ownership changes must
commit atomically. Keep execution and authority separate from visuals.
Static generation never executes commands, establishes a successful action,
or substitutes for an observation. Restore replays recorded reducers without
replaying sound, motion or one-time external side effects.

## 10. Interactions, perception and cinematic presentation

### 10.1 Semantic parts are anchors

Preserve real part IDs and provided mappings through rendering and LOD.
Picking, physics, supports and optics use related but distinct evidence.
A material or name is not proof of a doorway, attachment or touchable part.

### 10.2 Behaviors and physical state

See [physics](PHYSICS_PLAN.md) and [destruction](DESTRUCTION_PLAN.md). Bind
authorized effects to actual capabilities, contacts, time and readiness.
Presentation can project pending work but cannot create truth. The Models
viewer can demonstrate local behavior or damage without changing a durable
recipe.

### 10.3 Perception

[Perception](SEMANTIC_VISION_PLAN.md) is observer-relative. Separate physical
collision, optical coverage and recognition. Missing geometry, ray budgets
and ambiguous evidence are explicit; a camera's ability to draw a surface is
not proof that an actor can see or identify it.

### 10.4 Characters, animation and cameras

Character kits expose stable anatomy, bind/skin data, materials, appearance,
expressions and compatible equipment anchors. Use a reusable motion
representation with timed composition, pose/gesture/face layers, contact
targets and explicit rig mapping. Local rendering and playback consume the
descriptor; authoritative action effects, actors' knowledge and support cannot
be derived from skeletal pose or a scripted camera. Observe physical fit,
clothing, body motion and animation/contact budget independently.
See the [characters](../asset-packs/characters/README.md) and
[motion](../asset-packs/animations/README.md) packs.

## 11. Director protocol and runtime continuation

Retain [N01–N08](adr/0001-narrative-execution-and-continuity.md) as explicit
future runtime gates: bootstrap uses real readiness and setup barriers;
progress is bounded; historical and observer facts are scoped; control is
exclusive and time-fenced; decisions and commands have stable identity and
recovery, cross-frame traversal has an action, residency follows declared
needs, and negotiation must terminate. Do not invent unsupported gameplay in
the current editor or treat it as an inference source.

## 12. Persistence and save games

Vector **Import/Export** persists an admitted authoring document only. It is
not a simulation save, snapshot, materialization receipt, or automatic
migration. For future durable World capabilities, persist canonical logical
facts, matching outcomes, a schema/version policy and causal provenance;
rebuild runtime engine resources from accepted state. Continue to treat
asset pin exactness and durable authority as separate from generator results.

## 13. Rendering, concurrency and performance

Use shared Babylon PBR and live lights. Keep material HD independent of mesh
LOD. Never bake lighting into asset texture, height, vertex colour or material
channels. Batch and instance compatible geometry within measured budgets;
preserve part identity and release GPU resources when the last consumer
leaves. Use one bounded compute pool per execution entry and ensure progress
with one Worker; never make a worker wait synchronously on another worker.
Measure time to first usable frame, warm handoff, queueing, staged peak
residency, available frontier and main-thread input. Report physical-device
data separately from headless/desktop results.

## 14. Scenurgy Studio

[Studio](../apps/studio/README.md) is a development surface; [Models](../apps/client/gallery/README.md)
is the normal visual stock browser. Use public descriptors for views, LOD,
quality, analytics, inspection and reproduction. A visual fixture exercises the
same mesh and materials as its intended runtime, does not mutate simulation,
and can't certify a different path by itself.

## 15. Engineering standards

Strict TypeScript, deliberate module/public boundaries, checked data, explicit
units and meaningful English TSDoc apply throughout. Match code, manifests,
tooling, durable APIs, wire contracts and their documentation. Use clear logical
changes and verified remote recovery points; follow [AGENTS](../AGENTS.md).

## 16. Testing and visual validation

See [Testing](TESTING_PLAN.md). Use unit and property tests for determinism
and numerical kernels; independent geometry probes for spatial and native
outputs; actual production Vite/Worker and Playwright paths for usability and
lifetime. Inspect real Babylon images at representative terrain, street,
interior, material and LOD scales. Tie every performance claim to the measured
workload and device rather than the existence of a passing unit test.

## 17. Observability

Use the [telemetry facade](../packages/telemetry/README.md). Carry trace context
through asynchronous commands and worker requests. Record elapsed stages,
bounded outcomes, cache and transfer measures, and explicit cancellation.
Keep diagnostics separate from durable events. Avoid secrets and unbounded
labels, repeated hot-loop messages and costly formatting when disabled.
Exporter failures must not prevent generation or gameplay.

## 18. Implementation roadmap

- Foundation: vector editor, core geometry/validation, signed local generation,
  class resolution, responsive preview and reproductions are the current path.
- Quality: broaden realistic native holdouts, coverage and pacing while
  preserving class resolution and bounded GPU/worker ownership. Verify physical
  mobile and peak handoff memory separately.
- Runtime: add separately verified authority, collision/readiness, meaningful
  interactions, persistence and director continuation only when their contracts
  are implemented. Do not silently extend the editor transport into a durable
  install path.

## 19. End-to-end reference scenario

Draw two settlements of different eras on either side of a river and a short
road across it. Give one site an exact pinned building. Request a cropped
window and fly between loaded pages. Validate actual roads, bridge
approaches and styles, exact position where feasible, and a typed refusal
where resources or geometry prevent fulfillment. Keep separate evidence for
an interior's native stairs and clear passage. The [held-out cases](tests/README.md)
are designed to catch overfitting and unsupported claims.

## 20. Risks, open decisions and deferred work

See the [issue register](PROJECT_ISSUES.md). Key limits include dense-window
generation cost, physical-device behavior, observer-only preview, conditional
native viewport coverage, and actual runtime integration. A compatible new
provider is evidence of extensibility; it does not imply arbitrary intent
shapes, unlimited memory, release readiness or a global playable world.
