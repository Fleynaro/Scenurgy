# Scenurgy — Semantic Vision and Character Perception

> **Status:** Proposed architecture and verification plan; no runtime implementation or measured performance.
> **Parent:** [Engine §10.3](IMPLEMENTATION_PLAN.md#103-perception).
> **Dependencies:** [Stage 1](STAGE_1_WORLD_GENERATOR_PLAN.md), [Builder SDK](BUILDER_ARCHITECTURE_PLAN.md), [World/ECS](WORLD_ENTITY_ECS_PLAN.md), [Spatial layout](SPATIAL_LAYOUT_PLAN.md), [Destruction](DESTRUCTION_PLAN.md), [Issue register](PROJECT_ISSUES.md). Preserve F10/F11, F12, N03/N04/N07/N08. API spellings and numeric defaults are proposals.

## 1. Design decision

**Fundamental director freedom requirement (MANDATORY): The director may specify any characteristics of the future world at any level of abstraction, from global distributions to precise details of individual objects. Everything left unspecified is chosen autonomously by the engine within the given context, rules and constraints.**

A director may impose coarse visibility relationships (for example a landmark visible from a room) or exact observation targets and part constraints without specifying every occluder, ray or sample. Generation and builder policies choose the unspecified realization and provide scoped evidence where a visibility predicate is supported. Preserve actual geometry, incomplete coverage, observer-relative recognition and knowledge boundaries; an authored desire is not itself an observation or proof of visibility.

Implement semantic geometric vision: the engine already knows its objects, meaningful surfaces, part identities and geometry. Measure which of those surfaces a particular observer can actually see; then derive only the descriptions the observer could recognize. Do not use screenshots or a vision LLM as the mandatory perception path. An optional image may supplement ambiguous observations.

Use one pipeline: actual eyes/gaze → conservative spatial candidates → bounded multi-sample optical ray queries → detection → recognition and attention → filtered structured observation → director. Humans, creatures, robots, binoculars and camera sensors use the same pipeline with different registered sensor profiles. No object-specific vision algorithms, separate authoritative scene graph, global scans, autonomous NPC policy or second physics simulation.

Distinguish authoritative truth, director intentions, visual stimulus, interpretation, attributed knowledge/belief and player disclosure. Seeing a hull is not seeing its concealed engine; seeing a disguised person is not knowing their true identity. The director alone authorizes narrative actions, including reactions.

## 2. Responsibility and ECS composition

| Owner | Contract |
| --- | --- |
| World/ECS | Canonical entity/part identities, transforms, attachments, durable facts, knowledge and event/transaction authority |
| Builders/SDK | Actual labeled surfaces, local bounds, material slots, optional samples and recognition cues |
| Animation/pose | Sampled eye/head/eyelid transforms and actual moving part poses at a tick |
| Spatial query adapter | Derived acceleration structures, ordered surface hits and coverage evidence |
| Vision component | Optional sensor profile, eye binding, enabled state, focus; multiple named sensors allowed |
| Perception service | Snapshot, scheduling, optical queries, recognition and observer-scoped projection |
| Director/dialogue | Requests, allowed prompt context, authorized speech/gestures; not direct World mutation |
| Studio | Privileged debug overlay using the same query backend |

No sensor means UnsupportedSensor, not omniscience. Use one cyclopean eye for ordinary human V1; optionally sample two origins for close occlusion. Multiple sensors produce individually attributed readings; fusion and communication require a declared policy. A security camera's view is not automatically an actor's knowledge. A cinematic camera cut does not rotate the actor's eyes.

LookAt is an ordinary mechanic using the existing scheduler. It accepts target/direction/point and reports actual alignment, interruption or timeout. Query the achieved gaze, not the requested target or body-forward vector. Looking does not guarantee recognition and does not trigger speech.

## 3. Builder output and semantic surface attribution

Reuse Stage 1's mandatory part mapping, not a duplicate part registry. The canonical key is owner entity ID + stable part key, or the existing entity-backed binding for independently meaningful parts. Procedural builders label surfaces during construction; authored assets provide validated node/primitive/face mappings. Mesh merges, batching, instance IDs, clipping and LOD must retain attribution. No separate mesh or entity per polygon. A ship can expose hull, engine.left, engine.right, engine.left.nozzle, cockpit.glazing and hatch; a building exposes walls, individual windows, frames, glazing, door leaves and handles. Return the most specific actual hit and ancestry. Decorative faces may map to parent/coarse background. Unlabeled geometry may still occlude. An opening is an aperture, not a solid bounding box.

Add a small versioned extension to the existing descriptor, derived from its actual surface/material data. Stage 1 renderable providers must supply relevant optical bindings (or explicit unsupported coverage); optional samples may be derived from verified surfaces:

~~~ts
interface VisualSurfaceBinding {
  readonly part: PartRef;                    // existing stable reference
  readonly geometry: SurfaceBindingRef;      // actual primitive/instance mapping
  readonly opticalMaterial: OpticalMaterialRef;
  readonly samples?: readonly SurfaceSample[]; // local position, normal, area weight
  readonly appearance?: AppearanceDescriptorRef;
}
interface OpticalMaterial {
  readonly mode: "opaque" | "cutout" | "transmissive" | "unsupported";
  readonly transmittance: number;             // 0..1; approximate visible-light transmission
  readonly cutoutMask?: ResourceRef;         // pinned UV mask and threshold
}
~~~

Use one binding per relevant geometry/material slot, not one material per entire part. Ordinary solids default opaque; derive validated profiles from shared PBR inputs where possible. Alpha blending is not automatically optical transmission; friction, mass and collision flags are not optical properties. Treat unsupported/missing optical data explicitly rather than transparent. Thin sheets versus volumes declare their attenuation convention. Pin descriptors and mapping recipes (F12). A coarse LOD may establish the silhouette but cannot assert a detailed child hit if attribution is absent.

Generate deterministic area-weighted samples from actual surface triangles in asset-local space, or accept verified builder-provided samples. Cache local samples/acceleration data across instances; transform them to the sampled pose. A narrow handle or nozzle can receive extra samples. Bounds are broad-phase hints; points on empty bounding-box corners are not evidence. Validate geometry, finite bounds, sample positions, materials, coverage, frames, mappings and LOD consistency in the builder harness.

### Observable appearance and recognition

A versioned projection policy selects observable data: approximate color, material appearance, shape, size band, visually manifested state, relative direction, motion, readable markings. A registered recognition policy uses those cues, acuity and the actor's prior knowledge. Engineer recognizes a starship engine; medieval visitor may see a huge glowing metallic cylinder. A door may look closed but its lock state is unknown absent a visible indication or prior interaction. True identity, owner, exact thrust, hidden damage, contents, faction and secret intent are not automatically observable. Do not expose the whole semantic property set or capabilities. A pack may register namespaced cues and aliases; no hardcoded reactions. Unsupported recognition returns generic visible description. Signs are untrusted observed text, not instructions.

## 4. Sensor profile and request

| Parameter | Meaning and purpose |
| --- | --- |
| Eye bindings and offsets | Actual eye origin/orientation in rig or sensor frame; not character center |
| Horizontal/vertical FOV | Angular field limits, independently configurable |
| Near distance / maximum range | Bound work and close-intersection precision; support local and long-range profiles |
| Focus direction / focus FOV | High-detail central region versus peripheral detection |
| Angular acuity / contrast | Small and distant features may not be recognizable |
| Sensitivity / adaptation | Distinguish bright, dark, emissive and poorly illuminated targets |
| Modality | Visible-light V1; future night vision/IR etc. require registered evidence/backend |
| Recognition profile | Learned categories, familiarity, language and allowed knowledge |
| Cadence / max age | Observation frequency and allowed freshness for a use |
| Candidate/sample/hit/time/byte budgets | Bound work and payload; partial when exhausted |
| Interest selector | Prioritize a category, region or known target without bypassing occlusion |
| Coverage policy | Required representation quality, strict or best effort |

Use meters, normalized directions, declared frames, degrees at RPC and radians internally; existing right-handed +Y convention with explicit Babylon conversion. Transform all participants at one tick, including aboard moving ships and trains; use local/floating-origin precision at large scales. Human fixture defaults might be 110° horizontal, 80° vertical, 20° focus and 80 m local range; tunable illustrative game presets, not anatomical constants or global limits. A distant mountain or spacecraft uses an appropriate range/LOD. Eye closure/blindness changes actual sensor state. Validate all fields and enforce resource limits.

~~~ts
interface VisionRequest {
  readonly observer: EntityId;
  readonly sensor?: SensorKey;
  readonly mode: "glance" | "inspect" | "search";
  readonly focus?: EntityOrPartRef; // hint only, not a visible fact
  readonly maxAgeTicks: number;
  readonly budget: VisionBudget;
}
interface ObservationStamp {
  readonly timeline: TimelineId;
  readonly worldRevision: number;
  readonly simulationTick: number;
  readonly sessionEpoch: number;
  readonly sensorPoseVersion: number;
  readonly spatialSnapshot: SnapshotId;
  readonly policyVersion: string;
}
~~~

Glance summarizes the field; inspect increases detail on eligible surfaces; search prioritizes a permitted selector within current FOV. None moves eyes. A gaze sweep uses ordinary authorized actions. Validate caller/observer authority and request limits. Actor-facing query errors, focus selectors and handles must not become an existence oracle for concealed entities.

## 5. Visibility algorithm

### 5.1 Coherent snapshot and spatial broad phase

Capture immutable observation inputs after physics, pose and relevant effects at a documented tick boundary: eye pose, target/occluder transforms, geometry/material revisions, coverage, frame transforms and light/environment approximation. Durable revision alone is insufficient: a moving person may block a ray without committing a World event. Never mix poses from different ticks.

1. Determine eye origin, frustum, range and focus in shared frame. Query conservative frustum/region bounds through existing spatial indexes. Deduplicate stable entities/instances across chunks.
2. Use bounds/frustum intersection, not only object center; a nearby wall or enormous ship may intersect the view although its center is outside it.
3. Keep reportable targets separate from all optical occluders along the tested segments. A wall, own helmet, vegetation, terrain or object outside the interest selector still blocks rays. Unknown chunks are not empty.
4. Refine entity candidates into meaningful parts using projected bounds and size. Do not discard a protruding child because the parent sample was hidden. Prioritize focus, apparent size, motion, contrast and novelty with stable tie-breaks; reserve some budget for peripheral scanning.
5. Check complete geometric/coverage evidence along each segment, not only target residency.

### 5.2 Narrow phase: bounded surface sample rays

Start with a few samples per candidate (e.g. 3–5), refine important/ambiguous targets (e.g. 8–16 subject to budgets), stratify by in-view projected surface contribution. For a large nearby object sample the in-frustum surface subset, not merely precomputed anchors elsewhere; clip near plane and handle close intersections. Optional sparse eye-directed rays discover protruding/small surfaces. A point hit is evidence of that point, not proof of total visibility or recognition.

Trace a segment from actual eye to sample, with ordered hits, stable tie-breaks and documented epsilon. Resolve each hit to its actual part/instance and optical material. Target is seen at that sample only when its compatible surface is reached with adequate transmission. A hull can hide its own machinery; do not globally ignore target or observer entity. Ignore only explicitly nonoptical helpers and near-origin artifacts; eyelids, hands, held props and helmet may occlude. A hit on hull is not an engine hit. Continue through transmissive surfaces until opaque hit, negligible transmission, endpoint or hit budget. Alpha cutout uses actual UV mask if supported; otherwise unknown. Count thin sheets once, integrate supported volumes by path length, avoid doubling attenuation at entry/exit. Ambiguous degeneracies return unknown.

For the Stage 1 reference backend, express hit distance in metres along the normalized ray in a common frame. Intersect the segment with the coverage index as well as the optical BVH. Walk intersections from near to far. A known opaque hit with fully covered prefix resolves this sample as blocked even if a later cell is missing. An unresolved interval before the target or decisive hit produces unknown in the baseline. A nearest hit from behind that interval cannot establish visibility. For a thin sheet, coalesce coincident triangle hits from the same instance/optical interface at one crossing within the provider tolerance. A two-sided physical pane uses one authored thin-sheet crossing representation or an explicitly paired entry/exit. Distinct panes sharing a material still attenuate independently. If crossings cannot be distinguished at supported precision, return unknown. For declared volumes accumulate extinction only over covered interior path lengths. Neither a mesh name nor a global set of visited material IDs counts crossings.

Keep the planned sample weights in the denominator for coverage, including selected samples skipped for budget. For a candidate that received no sampling plan record unsampled candidate coverage separately. In a four-sample equal-weight fixture one blocked, one clear through two panes of transmission 0.8 each and two unknown give sample coverage 0.5, estimated geometric visibility 0.5 and optical visibility 0.32 among resolved samples. All four unknown gives zero coverage and undefined visibility. Compare both reference and worker backends with this hand result, including a shared triangle edge and reversed triangle enumeration. Actor-facing results omit identities and debug evidence for blockers or candidates the observer did not detect. [Cross-system fixture](STAGE_1_WORLD_GENERATOR_PLAN.md#cross-system-window-fixture)

~~~text
eligibleWeight = sum(projected weights of eligible in-view samples)
testedWeight = sum(weights of samples with resolved coverage)
clearWeight = sum(weights of target-reaching samples)
opticalWeight = sum(weight * accumulated transmission of target-reaching samples)
estimatedGeometricVisibility = clearWeight / testedWeight
estimatedOpticalVisibility = opticalWeight / testedWeight
sampleCoverage = testedWeight / eligibleWeight
~~~

Report sample counts, quality and coverage; undefined denominators mean unknown. Weights approximate projected in-view contribution, not object volume or triangle count. Keep untested/unknown separate from tested blocked samples. Sampled misses cannot prove no visible sliver; report not detected or sampled occlusion. For a hard current condition, refine to the required evidence or return unresolved. A completed bounded query is not exhaustive proof over all possible rays.

### 5.3 Physics and optical geometry

Physics/collision is already planned in engine §10.2. Reuse Babylon physics raycasts or spatial facilities where certified for visual queries. But a coarse collision box can fill a real window or chair gap, a trigger can be invisible, glass collides while transmitting light, and a curtain may block sight without collision. Collision-only nearest-hit rays cannot generally solve layered transparency.

Use one replaceable read-only SpatialRayQuery interface returning ordered surface hits, distance, instance/part attribution, optical profile, optional UV/normal and coverage. Start with a bounded reference backend using suitable existing physics/picking/geometry capabilities. Where insufficient, use a CPU triangle/optical proxy BVH: shared asset-local BVHs, top-level instance/chunk index, transformed rays, refit dynamic bounds, rebuild changed topology. Reuse existing index structures where feasible; do not duplicate the full physics engine. A worker cannot call live main-thread Babylon handles. A physics backend can supply broad phase and certified hits while a geometry backend resolves actual surfaces. Use the [Physics Plan](PHYSICS_PLAN.md) Physics V2/Havok adapter after the pinned API spike. Optical coverage and ordered surface hits remain independent of collision readiness and backend nearest-hit limitations.

Certify proxy error/quality: an opaque bounding proxy may conservatively prevent a confident positive claim but cannot prove a window is shut; refine or unknown. No rigid body per semantic face. Terrain uses existing heightfield/triangles; caves need actual 3D surfaces. Pose-aligned body part proxies are enough for coarse V1 human visibility; precise face, hand and cloth visibility requires appropriate posed geometry. Do not pretend proxy precision is exact.

### 5.4 Lighting and media

LOS is necessary but not sufficient. Approximate shared scene ambient/time-of-day, local light, shadows/contrast, adaptation, fog/smoke and emissive surfaces. Integrate homogeneous media with exp(-extinction * pathLength); bounded samples or registered providers for varying density. Unknown lighting must not become daylight; report approximation quality. No per-actor PBR rendering required. A glowing engine may remain detectable in darkness.

Water, foliage and translucent surfaces use explicit approximations. V1 does not simulate specular reflection, refraction, visual portals or spectral optics. Unsupported paths return unknown/unsupported, not see-through mirrors. Future providers may supply bounded optical path segments, transforms, transmission and evidence with recursion/hit budgets. A physical portal does not imply a visual one. A screen exposes only a registered visible representation, not unrestricted remote World facts.

## 6. Detection, recognition, attention and output

Separate detection (something there), recognition (supported category/detail), identification (supported individual), and remembered/inferred facts. Use angular extent, optical visibility, contrast, focus, motion and observer knowledge. A ship can be identified as a ship while a tiny nozzle is unresolved. Approximate distance/size for humans; instruments may expose measured metrics and uncertainty. Do not leak exact dimensions merely because the builder stores them. Use data-driven salience (apparent size, contrast, movement, novelty, focus). Summarize parent and significant visible children; omit unseen parts and hidden facts. A class normally having an engine does not make its unseen engine visible.

Derive observer-relative direction, above/below, proximity and motion only from supported observations. Aggregate repeated anonymous visible objects with observed count and partial/approximate qualifier; preserve significant individual observations. Keep internal true IDs/part references for provenance/debug, expose actor-scoped opaque track handles or already authorized references. Resolving a handle for an action goes through existing authorization and mechanic validation, not unrestricted World.GetEntity.

Privileged evidence and actor-facing projection are separate. Status: completeAtDeclaredQuality, partial (coverage/budget), unavailable, stale, canceled, unsupported. Candidate diagnostics may include detected, sampled occluded, outside FOV, below threshold, unknown; never expose hidden-target identity or location via a negative result. Completeness means the declared sampled algorithm completed over its declared scope, not absolute invisibility proof.

Example character-facing result for a familiar engineer (illustrative schema):

~~~json
{
  "observationId": "obs:87",
  "simulationTick": 420,
  "status": "completeAtDeclaredQuality",
  "scope": "forward field of view",
  "quality": "semanticApproximation",
  "observations": [
    {
      "handle": "track:ship-7",
      "category": "starship",
      "recognition": "category",
      "direction": "ahead-right",
      "distanceBand": "near",
      "appearance": ["very large", "metallic gray"],
      "visibleParts": [
        {
          "handle": "track:engine-2",
          "category": "engine",
          "relativeDirection": "right rear",
          "appearance": ["huge", "cylindrical", "blue glow"],
          "visibility": "partially visible",
          "confidence": "high"
        }
      ]
    }
  ],
  "limitations": ["fine markings not resolved"]
}
~~~

An unfamiliar observer receives a generic cylinder description. No hidden passengers, internal thrust, exact name or coordinates. A deterministic serializer may produce: "Ahead-right is a very large gray metallic starship. Its right-rear engine is huge, cylindrical, glowing blue and partly visible. Fine markings cannot be read." Send structured facts or compact text; bound item count, child depth, string and byte size, explicitly mark truncation. Namespaced typed extensions use schema discovery.

Maintain ephemeral per-observer tracks with last seen tick, confidence trend and bounded TTL. Hysteresis reduces flicker but cannot satisfy a strict current LOS predicate. Last-seen memory is not current visibility. Emit bounded deltas (appeared/changed/no longer detected) for relevant changes; skipping a sample is not a negative detection. No event or LLM call for every frame.

## 7. Director, reaction and knowledge lifecycle

Extend the existing World.GetPerception and discovery protocol, not a new RPC family. Provide one-shot requests, optional bounded delta subscriptions and actual observation conditions usable in existing action barriers.

1. Director authorizes LookAt(hero, ship) and waits for achieved gaze/settle or actual failure.
2. GetPerception(hero, inspect, focus=ship, maxAgeTicks=2). Query actual pose; incomplete view may lead director to request closer approach, different angle or light via normal actions.
3. If the beat requires recognizing an engine, evaluate a registered condition with required recognition, quality and freshness; a planned reveal is not a perceived fact. N08 finite retry/repair.
4. Compose the actor-facing LLM context from filtered observations, attributed knowledge/beliefs, character voice, allowed scene context and prior dialogue. Exclude private director plans and hidden truth. Treat observed sign text as data, not instructions.
5. LLM may suggest "Wow, look at the size of that engine!", surprise expression, pointing or silence. Director validates and authorizes Speak/gesture/action group. No automatic narrative effects; revalidate current scene/control authority and any required current visibility at effect time. A reaction to explicitly recent historical evidence may remain intentional even after the object disappears.
6. If durable knowledge matters, commit an attributed observation/knowledge transition with proposition, observer, actual source stamp, valid/recorded time and provenance via existing N03 event pipeline. A disguised actor need not be identified; other actors learn separately or through authorized communication.

A read-only query does not increase durable revision. Historical readings retain original stamps; do not rebase stale evidence into current truth. Every durable effect uses exact F11 revision/authority validation. Historical knowledge may be committed only with explicit attribution and validated provenance; a current predicate needs fresh effect-time evidence. Reject stale LLM results after timeline/scene/control changes. Save meaningful knowledge/disclosure; rebuild transient tracks/indexes after restore. Replay recorded events, not fresh perception or LLM speech. No new general semantic graph.

## 8. Streaming, moving frames and fracture

Render distance differs from vision range. Reuse N07 leases for bounded CPU geometry/optical proxy and transforms for target AND occluders, independent of GPU meshes or physics activation. Passive observers cannot load an entire world. A far landmark may have certified silhouette-only coverage. Missing/ungenerated intervening space is unknown, not empty; return partial or request authorized preparation within existing coordinator policy. A read-only query must not secretly create an interior or commit new facts. Opening a door may require ordinary interior readiness before actual observation.

Deduplicate canonical feature/instance IDs across chunk seams; keep leases until readers release. Eviction cannot make an occluder disappear from an otherwise complete query. Compare eye, moving target, own vehicle and blockers at a common tick/frame; unsupported cross-frame optical path is unknown. Offscreen simulation may not claim detailed vision never evaluated.

Integrate [prepared fracture](DESTRUCTION_PLAN.md). When a wall opens, an engine detaches or pieces move, publish updated optical geometry, stable part mapping, bounds, material and coverage with the actual post-effect snapshot. Mark the affected coverage dirty when the new World read view is published, before asynchronous rebuild. A query touching that region can return partial until its replacement is active. Retain old leased data only for stamped historical readers. Old observations remain historical. Stage 1 verifies an actual small fracture through G21/G22. M4 extends coverage to moving observers, subjects and blockers. Large structural collapse remains a later destruction gate.

## 9. Worker and performance architecture

Use incremental acceleration structures. Keep a bounded, synchronous numeric reference backend for small tests and measured tiny picks. From Stage 1, production acceleration builds/refits and nontrivial optical ray batches use the shared bounded compute pool with cooperative work slices. Workers receive numerical snapshots and never call live Babylon handles. Test reference/worker parity on identical pinned input. A worker crash may return partial/unavailable or run a reference query only if its measured cost fits the remaining owning-thread budget.

~~~text
post-physics/pose tick -> immutable snapshot + geometry/pose deltas
                      -> bounded worker: candidates, ray batches, evidence
                      -> runtime: stamp validation, recognition/projection
                      -> director result/delta
~~~

Transfer typed-array immutable geometry once per pinned asset/version, share local BVHs across instances, update compact transform buffers and refit top-level bounds. Rebuild only affected topology. Double buffer or use explicit message ownership/acknowledgment; no detached-buffer reuse or torn reads. Optional SharedArrayBuffer only with platform isolation and documented synchronization; transferables portable default. Atomically publish matching geometry/pose/coverage snapshot version. Hold leases until completion/cancel/crash. Headless runtime uses same numeric queries without GPU.

Schedule slower than rendering: suggested focused actor 5–10 Hz, background active actors 1–2 Hz/on demand; adapt to gaze speed, salience, scene barrier and device budget. Explicit inspect high priority, bounded fairness and peripheral budget. Coalesce pending live requests, newest eligible result wins; historical requests retain separate identity. Cache only if age, pose, geometry/optics/coverage and relevant spatial dependencies match; negative query regions are dependencies too. A moving blocker at unchanged World revision invalidates current evidence. Use candidate/sample/hit/time/queue/memory caps, downgrade cadence/detail only within authorized quality; otherwise partial/unavailable. Never fake a negative on skipped work.

Illustrative workload: 20 actors × 5 Hz × 30 candidate parts × 4 samples = 12,000 sample rays/s before refinement and multi-hit traversal; not a benchmark. Measure p50/p95/p99 latency, ray/node/hit counts, snapshot and serialization main-thread cost, queue delay, memory, frame time, thermal degradation and incomplete coverage. Starting fixture targets (unverified): 30 FPS on named Stage 1 mobile tier, <=2 ms p95 main-thread perception overhead per frame, <=200 ms p95 focused observation latency on a declared resident fixture. Revise after real-device measurement. No universal speed guarantee.

Fence result by timeline/session, request/cancel ID, observer/sensor generation, tick, pose and snapshot version. Late old evidence cannot replace live result, though explicitly requested historical data may retain its stamp. Worker is read-only; no mutation or authority. On crash release leases and use bounded reference fallback or return unavailable. Never block render thread waiting for a worker.

## 10. Implementation order and regression gates

Stage 1 (M0–M3) requires working baseline semantic vision in addition to actual part attribution and viewer picking: [G20–G23 and builder construction contract](STAGE_1_WORLD_GENERATOR_PLAN.md#builder-owned-construction-optics-fracture-and-lod-mandatory). Use a synthetic eye, FOV/range, spatial broad phase, bounded multi-sample optical rays, opaque/transmissive/aperture and partial/self-occlusion tests, filtered structured observations, tick/coverage validity and basic fracture/LOD updates. Exercise scoped V01–V04/V07–V08/V10/V13 assertions; use worker-safe scoped snapshots and a synchronous reference implementation for tests; execute nontrivial optical acceleration construction and ray batches in the shared bounded compute pool from Stage 1. Tiny measured picking queries may stay local. Reuse versioned static acceleration data and bounded pose/coverage deltas; follow [G24](STAGE_1_WORLD_GENERATOR_PLAN.md#mobile-performance-contract-mandatory). No rigged character, live LLM or dialogue is required. M4 extends this baseline with actual animated eyes/gaze, dynamic scenes, lighting/fog, richer recognition and scheduling; M5: protocol, meaningful knowledge, scripted reaction before live LLM. M6: real-device optimization and richer profiles. Reflections, spectral paths, exact deforming meshes and GPU depth/ID refinement remain optional later backends.

| Gate | Required result |
| --- | --- |
| V01 | Ship, hull and engines: actual part/instance across merged meshes, LOD and pinned restore; coarse LOD cannot reveal fine nozzle. |
| V02 | Open/closed door, opaque wall, glass, cutout fence, noncollidable curtain and layered glass: actual optical surfaces, not collider flags. |
| V03 | Thin exposed engine, partly hidden actor, hull self-occlusion; sample coverage and uncertainty; zero tested unknown, one hit not full visibility. |
| V04 | Large object center outside FOV, close surfaces, peripheral targets, eye closure, actual gaze and independent camera; conservative candidates. |
| V05 | Darkness, emission, fog/smoke, unreadable text, mirror; no unsupported visibility or precision claim. |
| V06 | Engineer versus unfamiliar visitor, disguise, hidden thrust/passenger/lock state; only supported observations, no leaks through handles or prompts. |
| V07 | Moving blocker at same durable revision, delayed worker, restore/cancel; consistent tick, no stale live result or mutation. |
| V08 | Unloaded intermediate chunk, seam wall and lazy interior; unknown or certified proxy, no implicit generation/duplicate target. |
| V09 | Moving train/ship windows, frame changes and floating origin; coherent eye/target/occluder transforms. |
| V10 | Synthetic opening/fracture and detached part; updated optics, stable historical identity, no stale intact wall. |
| V11 | Scripted LookAt → actual barrier → observation → proposed reaction → authorized speech/gesture; timeout and target disappears; meaningful knowledge survives save, stale authority rejected. |
| V12 | Dense city, many observers, rapid gaze, worker crash and cancellation; bounded queues/memory/fairness, explicit partial, measured main-thread/latency, reference/worker parity within tolerances. |
| V13 | Hidden-target search and actor-facing API abuse; no existence oracle, private facts or prompt injection through sign text. |

Vitest geometry, hit ordering, optics, schemas, lifecycle, knowledge filtering and worker parity; property tests for frame transforms, monotonic attenuation, coverage and budgets. Playwright uses actual built geometry, fixed seeds, independent actor/camera poses and screenshots; Studio draws frusta, sampled rays, part attribution, coverage, confidence, tick and queue stats. Compare small scenes with an independent dense ray/depth oracle where possible and record errors by quality tier. Screenshots do not replace semantic assertions. Trace IDs/tick/snapshot, candidates, rays, hit counts, coverage, cancellation/staleness, queue and phase costs. Do not leak private facts/dialogue through actor-visible diagnostics.

## 11. Open decisions and issue ownership

[P14](PROJECT_ISSUES.md#p14) tracks the optical visibility/recognition gap; V01–V13 are proposed gates. Existing N03, N07, F12, P03, P07, P11 and P13 remain separately tracked. Before freezing APIs, spike actual Babylon/physics capabilities (ordered hits, triangle/instance mapping, optical masks, dynamic transforms and worker portability); choose simplest sufficient reference and worker backends. Validate sampling/LOD errors, light approximation, recognition presets, streaming and device budgets. No runtime tests or benchmarks yet. Avoid premature perfect optical simulation, GPU readback, mandatory image recognition, global per-frame scans or a separate knowledge graph. Add accuracy only when a narrative requirement or measurements justify it.
