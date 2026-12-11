# Scenurgy — Automated Testing, Builder Visual Feedback and Quality Gates

> **Status:** Adopted planning requirements; implementation and measured evidence pending. Command names, directory names, sample counts and initial thresholds below are proposed bootstrap defaults, not existing APIs or measured capabilities.
> **Parent:** [Engine plan §16](IMPLEMENTATION_PLAN.md#16-testing-and-visual-validation).
> **First delivery:** [Stage 1](STAGE_1_WORLD_GENERATOR_PLAN.md#9-implementation-order), M0–M3, G01–G24 plus the cross-cutting requirements in this document.
> **Related:** [Builder SDK](BUILDER_ARCHITECTURE_PLAN.md), [Semantic layer](SEMANTIC_LAYER_PLAN.md), [Catalog](SEMANTIC_CATALOG_PLAN.md), [World/ECS](WORLD_ENTITY_ECS_PLAN.md), [Spatial layout](SPATIAL_LAYOUT_PLAN.md), [Destruction](DESTRUCTION_PLAN.md), [Vision](SEMANTIC_VISION_PLAN.md), [Issue register](PROJECT_ISSUES.md), [reference gallery](images/README.md), [design-level E2E tests](tests/).

## 1. Principles and scope

**Fundamental director freedom requirement (MANDATORY): The director may specify any characteristics of the future world at any level of abstraction, from global distributions to precise details of individual objects. Everything left unspecified is chosen autonomously by the engine within the given context, rules and constraints.**

Test autonomous completion at multiple abstraction levels independently of asset placement. A manually expanded input list, a translator that guesses every ordinary object, a fixture-specific generator or a successful screenshot alone is not evidence that the engine can infer the required composition. Assert that sparse intent is respected, unspecified details are chosen by reusable rules, and exact constraints are not lost.

A procedural generator is not correct merely because it compiles, returns a mesh, or matches yesterday's image. Scenurgy must produce believable, physically and semantically usable assets and worlds across a broad input space without sacrificing responsiveness. Test three independent dimensions: (1) contractual correctness, (2) regression stability for equivalent inputs, (3) visual plausibility and intended appearance. A new beautiful design may differ substantially from an old design; a visually identical chair with an invalid sit anchor is broken. Passing one dimension cannot waive another.

- Test production providers and public entry points, not a parallel mock generator. Reuse one test harness, fixture schema, probe library and artifact format across packs; no custom test framework per object.
- Use independent evidence read from actual descriptors, vertex/index data, resolved transforms, colliders, runtime bindings, durable read views and real browser captures. Do not assert that the provider's claimed result equals the provider's claimed input.
- Hard requirements (safety, identity, collision policy, support, reachability, authority, budgets, schema, finite geometry) fail automatically. Visual style, perceived quality and intentional aesthetic differences require an explicit review, not an invented mathematical oracle.
- Implement tests with the corresponding feature, not in a final cleanup milestone. Every bug gets a minimized permanent reproducer. Every new provider ships its test manifest and visual cases, including maintained third-party packs.
- No test-only production shortcuts, unconditional fixture-specific branches, live LLM dependency, internet textures or time-based random inputs in required CI. Test-only inspection and capture entry points are isolated from production bundles.
- Preserve the existing F/N/B/SL/D/V/G gate identifiers; this document supplies shared tooling and additional verification requirements rather than replacing normative specifications. Future mechanisms are tested when implemented, not declared working today.

## 2. Tooling and execution layers

| Layer | Tool / environment | Main purpose |
| --- | --- | --- |
| Static | TypeScript strict typecheck, lint, package boundary checks | Schema exhaustiveness, SDK isolation, no forbidden core-to-pack or browser-to-Node dependency |
| Unit | Vitest, Node | Pure math, semantic IR, rules, seeded sampling, graph algorithms, reducers, geometry and validation |
| Property and model-based | fast-check with Vitest | Seeded valid/invalid inputs, shrinking, permutations, state-machine traces |
| Integration | Vitest, real SDK exports and coordinator with deterministic adapters | Provider composition, independent CPU probes, transactions, controllable task scheduling, storage failure injection |
| Browser | Playwright Test, actual Babylon.js renderer, actual Web Workers and IndexedDB | Rendering, GPU upload, optical/collision queries, storage, readiness, UI and user journeys |
| Visual regression | Playwright Test, pinned Chromium reference environment; shared image comparison helper if needed | Per-view PNG, golden comparisons, diffs and review sheets |
| Performance | Vitest work/byte/counter tests; Playwright benchmark; physical phone | Complexity, frame/input tails, streaming, thermal and memory budgets |
| Exploratory quality | Human or image-capable coding agent using rendered artifacts | Style, realism, composition, omissions, visual defects |

Use Vitest for most tests. Do not use jsdom or Babylon NullEngine as proof that real WebGL rendering works. NullEngine may support fast CPU-side adapter tests only. Playwright owns screenshot assertions and actual browser lifecycle; share pure fixture and oracle modules rather than invoking a second browser from each Vitest case. Add fast-check as a small development dependency; V8 coverage via Vitest. Lock versions of Node, browser, Babylon, dependencies and fixture pack resources. Add other browser/GPU profiles when supported; no requirement to maintain identical images across drivers.

References: [Vitest coverage](https://vitest.dev/guide/coverage.html), [fast-check with Vitest](https://fast-check.dev/docs/tutorials/setting-up-your-test-environment/property-based-testing-with-vitest/), [Playwright visual comparisons](https://playwright.dev/docs/test-snapshots), [Playwright snapshot assertions](https://playwright.dev/docs/api/class-snapshotassertions).

## 3. Shared harness and reproducibility

Proposed layout (adapt to the actual workspace, keep one owner per fixture):

    tests/
      unit/
      integration/
      browser/
      fixtures/
        generation/
        regressions/
      support/
        fixture-runner/
        independent-oracles/
        geometry/
        scheduler/
        visual/
        reporting/
      baselines/visual/
      gate-manifest.json
    packages/<asset-pack>/tests/
      provider-cases.ts
      provider-contract.test.ts
    test-results/                 # ignored generated artifacts

The existing docs/tests directory remains design-level thought experiments, not executable test files. Register every pack's fixture manifest with the shared runner via public SDK exports. The runner validates manifests, enumerates case IDs and tracks missing/duplicate cases. Every fixture uses explicit IDs, revisioned schema, canonical inputs and finite budgets.

Record: fixture ID, provider ID/version, pack/catalog lock and byte digests, normalized request and concrete resolved parameters with provenance, world seed, provider seed, coordinate frame/units, algorithm version, quality/LOD, requested/effective capabilities, camera and material settings, virtual time/tick, expected oracle policies, actual result class, commit revision (when relevant), environment fingerprint, and source Git revision. Distinguish the engine seed from the property-test seed/path. Save the exact minimized input and schedule, not just a PRNG seed whose generator may change. Store asset bytes locally under approved versioned pins or fetch them once during setup and verify hashes; no network dependency during a run.

Inject a deterministic clock, stable RNG with reference vectors, bounded controllable queues, faultable storage and telemetry sinks through existing interfaces. Use explicit scheduler steps and barriers, not arbitrary sleeps. Real browser tests use actual workers/storage with deterministic request order and explicit readiness; test one and multiple workers. Keep timeouts as failure bounds, not evidence of readiness. Scope fake clocks to the tested component; do not freeze the actual browser rendering loop accidentally.

Separate canonical logical hashes (facts, part/port identity, descriptors and versioned recipes) from transient job IDs, frame timings, spans and allocation order. Sort only unordered collections; ordered paths, transforms and winding remain meaningful. Compare same inputs/pins on cold/warm/cache-off, scalar/batch, different completion orders, reload and eviction. Cross-runtime integer and serialization reference vectors must be exact; floating-point geometry uses explicit metric-specific tolerances where appropriate. Never silently round authoritative facts to conceal defects.

## 4. Mandatory provider test manifest

Each provider or cohesive provider family exposes fixture declarations, supported parameter domains and applicable contract profiles. Reuse semantic catalog schemas, roles, ports, collision policies and construction recipes. The test manifest adds expectations and scenario selection; it is not a second production semantic model. A provider with no applicable test case or missing required probe fails discovery in CI.

Minimum matrix per provider, where supported:

| Case class | Purpose |
| --- | --- |
| Canonical default and each major supported style/family | Recognizable expected asset and useful output; style families may be semantic rule combinations |
| Deliberate mixed style and local override | Verify composable style inputs, actual visible differentiation and unaffected unrelated fields |
| Feasible low/high and coupled boundary combinations | Extreme proportions and dependencies, not a blind Cartesian product of invalid inputs |
| Multiple fixed seeds at identical parameters | Meaningful allowed variation while retaining required invariants; no forced diversity for deterministic authored assets |
| Invalid, contradictory, unsupported or out-of-domain input | Classified failure, no silent clamp unless declared, no published partial state or leaked resources |
| LOD, transform, attachments and composition | Same stable semantics across representation, correct interfaces in real usage |
| Damage, open/closed or other runtime state | Only for advertised capabilities; verify actual state transitions and geometry |
| Regression cases | Every minimized formerly failing seed, plus its relevant visual view when useful |

Start with 3 seeds per important visual family and 1 representative seed for secondary visual cases; cover all major declared families at least once. Start with about 50–100 cheap property samples per provider per PR and 500–1000 in nightly for affordable providers; calibrate by cost, retain fixed regressions regardless of budget. Expensive features use a smaller explicit matrix. Use pairwise or targeted higher-order combinations for influential inputs; do not enumerate a giant profile space. Generate valid correlated inputs as well as invalid inputs deliberately. A test that discards most samples as invalid is not meaningful coverage.

Example manifest (illustrative, use actual SDK names and normalized values):

    {
      id: "chair.royal-throne.01",
      provider: "chair",
      seed: 41017,
      request: { family: "royal", styleMix: { gothic: 0.25 } },
      expect: {
        result: "success",
        requiredRoles: ["seat", "backrest", "armrests"],
        profiles: ["seating", "ground-supported", "solid-construction"],
        measures: { seatHeightM: [0.38, 0.60] },
        forbiddenPairs: [{ a: "seat-clearance", b: "solid-obstruction" }]
      },
      visual: { views: ["front", "right", "back", "left", "threeQuarter"] }
    }

Values above are fixture requirements, not universal chair dimensions or mandatory armrests for all chairs. The harness resolves actual catalog keys, checks declared capabilities and measures emitted geometry. Expected semantics come from the test/request, not from whatever roles the producer happens to emit. Chair cases include plain wooden chair, royal throne, futuristic seat, mixed style, armless design if supported, tall/low feasible proportions, pedestal versus legs if supported, an impossible seat clearance, and a chair placed on actual flooring. Do not require four legs for a pedestal chair.

Other Stage 1 examples: table with support and usable top; doors/windows with true apertures and opening/handle bindings where supported; house exterior and furnished stair-connected floors; bridge supported on both banks with road access; authored asset with correct pins, actual scale and labeled geometry; river/city/forest with several seeds and neighboring tiles; natural cave and dungeon with continuous usable entrance.

## 5. Geometry and semantic correctness oracles

### 5.1 Common validators

Use cheap linear scans and spatial broad phase first; refine candidate contacts using a suitable independent narrow phase. Heavy analysis is offline/test tooling, not an extra per-frame production workload. AABB overlap is a candidate, not proof of actual penetration, contact or support. Where production algorithms are reused for integration, validate them separately against analytic fixtures or a small brute-force reference implementation. Apply predicates only where their geometric assumptions hold.

| Probe | Independent evidence and failure examples |
| --- | --- |
| Buffer validity | Actual position/normal/UV/index lengths, finite values, index range, legal primitive topology, nonzero triangle area where required, valid transforms and bounds recomputed from vertices |
| Topology | Edge incidence, winding, normals, disconnected components, self-intersection where applicable; watertight/manifold only for declared closed solids, not leaves, cloth, terrain boundaries or intentional sheets |
| Dimensions and units | Recompute bounds and role-specific cross-sections in the correct local/world frame; check requested ranges and proportions, negative/nonuniform scale and imported asset unit conversion |
| PBR and textures | Validate actual material slots, channels, color space, UVs, resource pins, normals/tangents, finite and supported values; check appearance separately |
| Semantic parts | Every required part exists on actual surfaces; independently raycast known samples and compare hit/ancestry/material/port bindings through mesh merge, instance, LOD and restore |
| Attachments | Transform actual contact anchors and mating surfaces into common coordinates; verify orientation, compatibility and separation within metric tolerance; detect handle attached to empty air |
| Support | Independently measure contact and a path to a supported root under declared gravity/load policy; unsupported required structural parts fail |
| Intersections | Check forbidden solid volume penetration, declared contact rules, swept moving volumes and functional clearance; distinguish permitted contact/overlap from defects |
| Accessibility | Reconstruct or sample actual traversable surfaces, use swept body/footprint volumes and verify declared path/clearance, not merely graph connectivity |
| Collision and optical fidelity | Compare sampled render/analytic surface points and gameplay collider/optical proxies with their declared error bounds; check thin barriers and open apertures; apply the [Physics Plan](PHYSICS_PLAN.md) descriptor/real-adapter probes and explicit collision policy |
| LOD and damage | Stable logical keys, required ports and semantic attribution; measured resource reduction for complex models, no resurrected pieces or unsupported remaining parts |
| Budget and cleanup | Actual triangles, instances, materials, CPU/GPU resource estimates, collider/optical complexity, allocations, worker transfer bytes and disposal |

Report oracle ID, case/seed, involved stable entities/parts, expected policy, measured value and units, tolerance, witness locations/bounds, and optional overlay. Distinguish FAIL from unsupported/not applicable and insufficient evidence. A required probe with insufficient evidence is not a pass. No global arbitrary epsilon; define tolerances in domain units with scale-aware numeric slack, independently of actual error and version them. For example, an initial furniture contact gap tolerance might be 2 mm plus floating-point slack; calibrate per construction type. It must not allow a leg to hover visibly.

### 5.2 Support and contact

Do not infer structural contact from proximity of centers or parent-child hierarchy. Use builder-authored construction/attachment roles and actual transformed geometry to identify intended joints. Measure port-to-port alignment, nearest surface distance/contact area or adequate analytic proxy contact, and permitted overlap depth. Build a test-only support/contact graph from verified connections. For an ordinary gravity-supported chair, load-bearing seat to legs/pedestal to floor must have a valid support path. A detached decorative component with a required attachment must have its own valid attachment; a connected but floating whole object must fail the floor test. For a static stability check on rigid upright objects where applicable, verify projected center of mass inside the support polygon with declared margin using measured or validated mass properties. This is not a full structural engineering solver; hanging objects, wall-mounted objects, buoyant vehicles, intentionally airborne assets and zero-gravity scenes have distinct explicit support policies.

Inject adversarial cases: translate one leg upward by 20 mm; detach a backrest; move the entire chair above the floor; place contact ports correctly but shift their actual mesh; create a floating island within a terrain fixture; intentionally suspend a lamp from a valid ceiling mount. Ensure the first five appropriate bad cases fail and valid suspension passes.

### 5.3 Forbidden overlap, joint penetration and usable clearance

Classify by semantic role pair and context: allowed joined solids with bounded overlap, touching allowed, forbidden penetration, decorative layering, containment, explicit pass-through, and swept functional clearance. Reuse existing SDK contact/port and spatial predicates; avoid globally forbidding every intersection. Bolts in wood, stair treads connected to supports, window glass seated in a frame and roots below ground are normal. A wall filling a door opening, a chair arm obstructing the required sitting volume or two exclusive building footprints are defects.

Compute broad phase from AABBs/BVH or spatial hash, then narrow phase with analytic primitives/OBB SAT, triangle intersection/closest-distance tests, containment tests for closed solids or a suitable bounded volume approximation. A triangle intersection test alone misses complete containment. Treat grazing contacts, concave shapes, holes, coplanar surfaces and tolerance boundaries explicitly; do not claim exact volume from rough sampling. For ambiguous or unsupported geometry report uncertainty or require a better proxy/witness. Test positive and negative pairs including overlapping bounding boxes of disjoint geometry, nested solids, legitimate joints and fully contained forbidden objects.

For seating, probe actual sitting surface, usable width/depth/height, supported pose frame, entry and occupant clearance using a synthetic body profile; for tables inspect usable top and support; for doors test actual aperture and swept leaf clearance; for rooms use a swept capsule/box over reconstructed walk surfaces. Before full character mechanics exist use static profiles, not pretend animations. Later verify real actions and collision responses.

### 5.4 Test the testers

Keep small hand-authored analytic fixtures with known coordinates and outcomes. Inject controlled defects into copies of real outputs through test adapters: missing part binding, corrupt index, inverted face, flipped port, wrong seed, stale revision, floating support, penetration, sealed opening, material mismatch, LOD resurrection, duplicate collider and resource leak. Each associated oracle must fail with the intended reason; valid counterexamples must pass. Never commit corrupted fixture outputs as golden successes. This is more valuable than a large coverage number alone.

Material providers and material-dependent geometry/scene providers additionally exercise [MAT01–MAT08](MATERIALS_PLAN.md#8-stage-1-scope-studio-and-verification): actual per-slot bindings, material swatches and room cohesion/intentional exception, copied design, shared-resource isolation, channel/color-space/UV defects, graph capability validation, save/LOD/chunk continuity and mobile resource budgets. Validate against actual Babylon-bound values and independently inspected images; use the existing fixture runner rather than a separate material test harness.

## 6. Visual capture infrastructure: the asset laboratory

Build a standalone development-only Babylon viewer using the actual public provider resolver and materializer, actual PBR pipeline and production asset bytes. It can render one object without starting the whole world or a live director; a second mode submits the same fixture through the public world gateway. The isolated mode is for quick authoring; the world mode catches context, placement and composition errors. Do not reimplement production materialization in a screenshot script.

For each relevant asset case capture four canonical orthographic sides (front, right, back, left) in the provider's declared asset-local forward/up frame, plus one fixed perspective three-quarter view by default. Preserve camera convention in a fixture so mirrored orientation cannot silently pass. Use a shared neutral background, scale reference/floor, locked PBR environment, exposure, color space, shadow policy, DPR, resolution (initially 768x768 per view), renderer backend, quality tier and time. Include a fixed-scale orthographic set across related variants; auto-fit framing may also be emitted for inspection but must not hide changes in absolute size. Freeze camera/framing from the baseline fixture for regression comparisons. Include top/bottom, close-up, cutaway, interior, human-eye-level or animation samples when important. Do not auto-fit entire world shots: use fixed world-space viewpoints and a reproducible path.

Browser readiness must explicitly identify fixture/job revision, dependencies, uploaded buffers/textures, shader readiness, active camera, requested LOD and tick; render a bounded warm-up and confirm stable captured frames or report instability. Disable or deterministically sample temporal effects, particle animation, wind, physics, motion blur and procedural time. Use actual renderer path; special capture settings must be documented and separately exercise ordinary runtime settings. Fail if blank/uniform, missing meaningful geometry, clipped framing, browser errors, lost context or timeout. Do not accept an empty stable frame as a baseline.

Produce a labeled contact sheet: rows = cases, columns = four sides and three-quarter view. Preserve original full-resolution PNGs; split large sheets to avoid tiny tiles for agent vision. Capture debug overlays separately (semantic part colors and IDs, collision/optical proxies, support/port arrows, bounds, offending pair, wireframe, LOD and scale). Keep clean beauty shots free of overlays. For terrain/city use overview, low-level traversal, river/road/bridge junctions, cross-chunk edges, exterior/interior and cave mouth; show both sides of seam, cutaway if useful, actual ordinary view separately.

## 7. Pixel regression is not plausibility

Use three explicit comparison policies, selected per fixture/run, with separate results.

| Policy | Applies to | Decision |
| --- | --- | --- |
| Strict unchanged-output | Refactor, logging, scheduling, cache, equivalent semantics and unchanged renderer | Canonical output should remain equal at the declared abstraction; compare reference-profile PNGs with exact or calibrated near-zero noise tolerance. Unexpected difference is a regression until investigated. |
| Tolerant regression | Stable visual contract with known rendering noise | Use per-pixel color threshold plus allowed changed pixel count/ratio per view and optional foreground/region metrics. Exceeding threshold produces review-required or failure, never an automatic baseline rewrite. |
| Intentional visual change / first baseline | New provider, intentional geometry/style/material improvement | Render old/new/diff where prior exists; hard probes remain mandatory. Require explicit visual assessment of all changed required views and review of the requested change; accept only deliberately approved baselines. |

Playwright's threshold is the per-pixel difference criterion, not the percentage of changed pixels. Configure maxDiffPixels or maxDiffPixelRatio independently. Initial candidate strict profile: threshold 0 with maxDiffPixels 0 when a pinned profile is demonstrated deterministic; otherwise measure repeated independent runs and use the smallest defensible noise envelope. An initial tolerant candidate is threshold 0.10 and maxDiffPixelRatio 0.001, only after empirical calibration per profile. These are examples, not a universal definition of visual acceptability. A large legitimate change may fail snapshot regression and still be acceptable after review. A tiny visually/semantically important change may pass a global image metric and fail a hard probe. Keep thresholds versioned with rationale and compare each view independently; do not average away a missing leg in one view.

For an object against a neutral background, optional foreground/silhouette masks, silhouette IoU, per-part regions or a perceptual metric such as SSIM may help triage and rank diffs. Compute foreground masks from separately rendered ID/alpha or well-defined background; do not infer them from arbitrary color. Avoid global background domination and inspect localized diff clusters. These diagnostics are optional after the baseline harness works, not a mandatory ML model, not a proof of realism and not a replacement for semantic/geometry checks. No automatic acceptance based on an image embedding or an LLM score. Preserve exact original images.

Maintain one canonical locked reference profile (CI OS/container, browser revision, software or fixed GPU backend, GPU driver if applicable, fonts, DPR, lighting, quality, fixture pins). Check actual renderer fingerprint and fail unsupported profile rather than comparing unrelated snapshots. Software rendering is suitable for reproducible captures if supported, not a mobile performance proxy; independently check real GPU and physical phones. Platform-specific baseline sets only when genuinely necessary. Toolchain upgrades use an explicit migration, separate old/new evidence and review.

Baseline changes are never automatic on regular test runs. Store curated compact PNGs and manifests in version control (or content-addressed durable storage with reviewed manifest when size warrants); do not store every random seed forever. Candidate runs write only ignored artifacts. A separate explicit accept command selects exact fixture/view IDs, verifies source/input/profile hashes and records reviewer, reason, old/new digest, oracle status and review artifact. Require maintainer review for deliberate changes to baseline policy, large baseline churn, unresolved ambiguity or weakening a hard invariant. An agent can perform visual assessment and propose intentional asset revisions; a blind snapshot update or self-declared success without actual images is forbidden. CI reports missing/review-required baseline as incomplete, not success.

## 8. Agent feedback protocol and reports

Every generation/visual change must use this loop before completion:

1. Run targeted Vitest provider contract cases (including changed input domains and regression seeds).
2. Render actual provider scenarios in the asset laboratory, produce full views, contact sheets and diagnostic overlays. If rendering fails, preserve the exact error and fix or report blocker.
3. Open the image files using an image-capable agent tool (local file image viewer or browser screenshot attachment). A path, stdout or image hash is not visual feedback. Inspect all required views, zoom into suspect regions and compare requested style, scale and actual reference gallery qualities. If no visual-capable agent/tool is available, report review pending; no claim of visual success.
4. Read independent oracle and image diff reports. Classify defect (geometry, semantic mapping, material, composition, renderer/environment, deliberate change); fix general provider logic, not special-case the seed.
5. Rerun failed and neighboring cases, re-render, inspect new output and compare against prior run plus golden. Promote minimized regression fixtures. Use a bounded iteration budget and report remaining defects instead of silently dropping cases.
6. For deliberate change record review and candidate baseline approval; otherwise original baselines remain unchanged. Run relevant broader integration and browser checks before claiming completion.

Example throne review: slightly thicker armrests are allowed if still recognizable, support/contact, occupant clearance, style, dimensions and requested constraints pass. New geometry means an intentional-change diff, not a reason to raise every threshold. A floating leg, a missing seat, a backrest facing the wrong way or a blocked sit volume fails even when the image diff is tiny. A new provider with no golden image still requires visual review and hard oracles.

Artifacts for each run:

    test-results/<run-id>/
      summary.md
      report.json
      junit.xml
      fixtures/<case-id>/
        request.json
        resolved.json
        environment.json
        oracles.json
        metrics.json
        review.json
        images/front.png
        images/right.png
        images/back.png
        images/left.png
        images/threeQuarter.png
        contact-sheet.png
        overlays/
        comparisons/             # expected, actual, diff
        reproduction.json
        trace.json                # bounded or link

Generate a self-contained local HTML index and a compact Markdown summary linking files; no dashboard service required. JSON contains case IDs, status (passed/failed/review-required/not-applicable/not-run), expected and actual values, diagnostic IDs, artifact paths, exact reproduce command and stable witness coordinates. Record reviewed image digests and actual findings, not just a checkbox. Review is bound to captured candidate hashes, so a later code change invalidates stale review. Upload failure artifacts and changed visual evidence in CI even if test execution fails; keep bounded retention, compress reports and retain useful selected goldens. Agents can immediately reopen local files without needing CI or downloading artifacts.

### Mandatory goal-driven / anti-specialization test protocol

**Mandatory mixed-abstraction regression matrix (shared production path).**

Use the same production pipeline and installed rules/providers for all of these acceptance cases, without a scene recognizer, prompt expansion into a hand-authored list of ordinary objects, or new core case per combination:

- An isolated field with exactly two houses, no coordinates for either, and no additional buildings allowed. Preserve the exact count and demonstrate automatic placement and terrain completion without inventing a settlement.
- The same scope with a bounded high housing density or a count range, not a list of houses. Derive the required multiplicity and feasible placement from the registered metric and context. A density value must have defined units/denominator; do not substitute a fixed count for every scope.
- A settlement with an authored river and a few pinned landmarks, a regional style/default, and a deliberately different named building or part. Infer ordinary buildings, parcels, appropriate infrastructure and demanded contents from applicable rules and aggregate requirements, preserve pins and scoped exceptions, and check the final counts, density, containment, and connectivity as applicable. Include a smaller room-scale case using the same semantic mechanisms.
- A negative control with incompatible hard marks or impossible capacity, and a missing-provider control. Neither may silently weaken requirements, create forbidden content, or report a completed witness. Vary seeds, scope sizes, role names and order; independently inspect the generated state and actual geometry, not just the expanded input.

Run [GD01–GD06](GOAL_DRIVEN_GENERATION_PLAN.md#acceptance-gates) on the real public generation path using actual catalog registration, rule expansion, provider selection, geometry and independent readback. Add metamorphic tests that alter role count, names, order, nesting, explicit versus inferred goals, compatible implementations and context under the same applicable installed lock. For independent-pack tests compare two properly pinned catalogs, without changing core or peer code. Assert semantic relationships and feasibility rather than identical meshes for non-equivalent inputs. Use fixed seeds and bounded counters; verify that an alternative is considered after specialist rejection, a hard explicit implementation cannot be substituted, missing capability remains unknown/unsupported, and rule-derived obligations are not treated as physical evidence. Every relevant agent report contains the [main-plan anti-specialization self-review](IMPLEMENTATION_PLAN.md#mandatory-anti-specialization-review--how-to-detect-architectural-drift) and actual results. A fixture replay or screenshot alone cannot pass these gates.

## 9. Subsystem coverage and executable scenarios

The following matrix supplements existing named gates. Test positive, negative, boundary, cancellation and restart cases as applicable. Use real adapters for integration boundaries at least once.

| Subsystem | Mandatory test families |
| --- | --- |
| Catalog and asset delivery | Registration collisions, type cycles, unit/domain validation, discovery scope/aliases, independent pack extension, incompatible version/hash, missing resource, malformed payload, untrusted package rejection, old pin retention, migration |
| Semantic layer F03–F06/F10 | JSON/TS parity, exhaustive finite reference enumerator, distinct/shared references, cardinality and incomplete sets, rule support/retraction, hard/soft and local override, family composition, contradictory/unknown/budget outcomes, specialist feedback and proof scope, no runtime mutation from generation |
| Entity/ECS | Stable identity and lifecycle, component dependencies, indexed queries vs scan, relation inverse and integrity, frame transforms, authority and read views, despawn/cold vs nonexistent, capability compatibility |
| Coordinator and worker pool | Dependency DAG and cyclic rejection, one-worker progress, bounded fan-out, cancellation/stale reply, timeout/exception, dedup, transfer ownership, malformed result, cold/warm cache equivalence and invalidation including negative reads |
| Spatial and streaming B/SL/G | Exact small reference geometry, negative chunk indices, order-independent seams, mixed LOD edges, overlapping envelopes and vertical separation, feature ownership, non-grid roads, parcel/stair/portal feasibility, hydrology/terrain agreement, cold scope completeness, lazy detail and eviction |
| Authoritative events and persistence F11 | Pure replay, idempotency, atomic event/outcome commit, same-revision races, stale writer/timeline, cancel before/after commit, crash at every publication barrier, lost reply, quota/transaction abort, migration, branching, missing historical asset, no replay of side effects |
| Rendering and Babylon adapter | Real resource/mesh/material binding, picking and semantic hit, PBR import, normal/tangent behavior, instancing, LOD, resource disposal, context loss/recovery where supported, camera transitions and device resizing |
| Vision V gates | Actual surface reference on small scenes, FOV/range, opaque blocker, aperture, glass, partial and self-occlusion, unloaded coverage, recognition vs hidden truth, same tick and stale fences, demand-only scheduling, bounded ray/candidate budgets, post-fracture invalidation |
| Destruction D gates | Piece/bond recipe validation, zero/local/repeated/full damage, attached/detached graph, material caps, actual colliders/optics, unsupported policy, one authorized effect, no resurrection, reload and LOD, bounded fragment work |
| Interaction and mechanics (later beyond Stage 1 subset) | Action state machine, capability dispatch, preconditions, reservation and competing actors, real animation/physics barriers, interrupt, timeout, moving frames, cancellation, idempotency, camera not changing actor knowledge |
| Director/player/cinematic (later) | Scripted director through public protocol, missing/unsupported capability, constrained outcomes, choice epochs, observation disclosure, activation barriers, save/restart and causal history, bounded negotiation, no omniscience; optional live LLM smoke separate and never required CI |
| Studio/UI and telemetry | Browser input/selection/inspection, schema-driven parameters, export/repro, trace propagation, span cleanup, telemetry disabled/exporter failure does not change World or frame budget, diagnostic privacy and bounded labels |

Use one requirements-to-test manifest. Key each assertion by source suite, gate ID and a stable assertion name (for example `catalog/V02/new-type` and `vision/V02/two-panes`, or `presets/P10/sparse-cells` and `issues/P10/negative-cache`). Keep the historical IDs in the plans. Each record declares full or stage-limited scope, oracle, executable case, applicable profiles and required artifacts. A single run can supply several assertions if each has its own checked result. Physics assertions use the physics/PHYxx namespace and distinguish independent descriptor oracles from actual browser/Havok evidence. Track verdicts per assertion and evidence type. A passing vision V02 must never satisfy catalog V02. An unrun, stale or zero-case result cannot satisfy a release requirement.

The Stage 1 manifest explicitly enumerates G01–G24, [GD01–GD06](GOAL_DRIVEN_GENERATION_PLAN.md#acceptance-gates), Q01–Q05, UI01–UI07, GP01–GP05, MAT01–MAT08, PHY01–PHY05, the ten first-party presets and the applicable B/SL/catalog/vision/destruction/semantic/narrative/E2E assertions in Stage 1 §8. Include evidence references for the [joined fixture](STAGE_1_WORLD_GENERATOR_PLAN.md#cross-system-window-fixture), [independent pack installation](STAGE_1_WORLD_GENERATOR_PLAN.md#independent-pack-installation-test) and G24 physical-device run. Verify build identity, lock digests, profile, oracle/fixture versions and declared scope before consuming an artifact. Later assertions are explicitly scheduled in their own milestone. Deliberately supply only the other V02, remove one MAT assertion, or attach an older device run and check the release verifier fails with the exact missing/mismatched key.

Map the [pre-T05 cases](STAGE_1_WORLD_GENERATOR_PLAN.md#before-integrating-the-first-builders) individually under the existing gate IDs. Use stable assertion names such as `generation/G01/metric-equivalence`, `generation/G02/shared-first-genesis`, `generation/G11/cancel-duplicate`, `generation/G11/unchanged-receipt`, `generation/G13/revision-precondition` and `generation/G14/partial-dependencies`. Keep isolated decoder, solver and writer results separate from integrated gateway and browser results. A successful isolated check covers only its declared layer.

Convert existing [semantic stress tests](SEMANTIC_LAYER_STRESS_TESTS.md), [narrative stress tests](NARRATIVE_DIRECTOR_STRESS_TESTS.md) and [E2E thought experiments](tests/) into deterministic executable fixtures incrementally. Start with Stage 1 river-town request, exact counts/ports/route, independent generated geometry, stale worker and reload. Add semantic-only alternate layout, cave entrance and basement tunnel, lazy interior demand, optical/damage/LOD sequence and missing pinned resource. For each assert reply class, actual committed facts, independently measured geometry and negative counterexample. Later extend the same fixtures through action scheduling, director feedback, knowledge and cinematic state. Do not test natural-language exact output as an engine contract; use scripted typed director messages and structured response validators.

## 10. Property, differential and concurrency testing

Use fixed reference vectors, exhaustive enumeration of tiny domains and simplified test-only state models. Compare feasible sets, evidence classes and canonical projections; the reference model must not call the same production algorithm it checks. Check metamorphic properties: changing an unrelated rule does not change a pinned subject; reordering unordered inputs does not change canonical semantics; rotating/translating the same local construction transforms ports and contact witnesses consistently; changing LOD does not change authoritative state; changing logging or worker count does not change logical output; a seed change may alter unconstrained choices but cannot violate hard constraints. Do not demand different output for every different seed.

Use generated command sequences for entity lifecycle, generation, cancellation, queue scheduling, load/evict/restore and authorized damage. Model small states independently, include duplicate operations, conflicting commands, faults before/after durable commit, stale session/revision and delayed completion. Assert invariants after each step, not only at the end. Shrink failures and preserve exact seed/path, normalized sequence and schedule. Cover real asynchronous browser workers and IndexedDB in separate integration tests so a deterministic fake cannot hide actual structured-clone, transfer or transaction behavior. Use bounded retries and stable explicit barriers; a flaky failure is still a failure until root-caused.

Track the World revision, event sequence and command cursor independently in the test model. Interleave an unrelated prepared write with a receipt-only command. Verify that the write remains eligible, then mutate the referenced entity and redeliver the earlier command. Require the historical receipt under authorized access, a current read of the changed state and correct deduplication after reopening and forking. A denied caller gets no stored bindings. Abort the receipt write and verify that no terminal acknowledgement escapes.

At T06d and T10a use the [joined fixture](STAGE_1_WORLD_GENERATOR_PLAN.md#cross-system-window-fixture) and [D07 recovery schedule](DESTRUCTION_PLAN.md#71-recovery-between-split-and-settlement). Compare the pending group's first installed pose and velocities with the durable state before stepping. Check the settled state after restart, with no extra impulse, body or effect. Inject stale callbacks and a failed settlement write.

## 11. Coverage, CI and performance policy

Coverage is a floor, not a proof. Include all implemented production packages, including files not imported by existing tests. Exclude generated code, declaration-only files and test fixtures by documented patterns; do not exclude difficult branches. Start from a high coverage floor as code is introduced: proposed global 90% lines/statements/functions and 85% branches, critical pure semantic/transaction/geometry kernels 95% lines and 90% branches or higher, and 100% coverage of explicitly enumerated critical invariant/failure cases. Aim for all reachable meaningful behavior; document genuinely unreachable defensive branches rather than writing meaningless assertions for a percentage. Track per-package results and ratchet; no aggregate score masking a neglected package. Collect Node coverage and instrumented browser/worker coverage where feasible separately; report unsupported worker/GPU code as an evidence gap, not as covered. Do not merge incompatible reports or double-count. Review branch gaps and use targeted mutation/defect injection first; automated mutation testing optional later.

| Run | Scope |
| --- | --- |
| Local targeted | One provider/case, fast unit/property and geometry tests, one browser reused for sequential visual cases, report/preview available offline |
| Every PR / push | Typecheck/lint, all unit and integration, fixed regressions, baseline browser smoke and changed provider/dependency visual cases, coverage, deterministic work budgets; required impacted gates cannot be skipped |
| Nightly / full | Full provider/style and browser matrix, larger property/model schedules, cache/stream churn, resilience and cross-browser smoke, performance trend and visual artifact generation |
| Stage/release | All required scoped gates, full curated visual review, complete positive/negative E2E, physical mobile G24 evidence, manifest completeness and known issue status |

Select impacted providers by dependency graph (shared schema, resolver, materializer, lighting or oracle changes expand scope conservatively); if dependency selection is uncertain, run the full relevant suite. Shard only independent cases, bound browser concurrency by CPU/GPU memory; reuse browser processes with fresh isolated scene/context/storage as appropriate. Dispose assets, workers, clocks, DBs and render targets after each case even on failure. Cap total screenshot bytes and test runtime; optimize harness rather than skipping required tests. Keep ordinary PR suite practical (initial goal under 10 minutes on named CI runner, calibrate). Separate heavy full matrices from fast feedback, but never defer required Stage 1 release evidence to an unspecified future.

Performance: Vitest asserts deterministic work/counter budgets, e.g. number of candidates, ray samples, triangles, bytes, cache entries, leases, retries, queue bounds, no unsolicited per-frame perception, no eager unrelated interiors. Measure wall-clock distributions only in controlled repeated benchmarks (warm-up plus enough samples, median/p95/p99 as appropriate), not hard millisecond assertions on arbitrary shared CI machines. Browser benchmark measures frame/input tails, long tasks, upload stalls, main thread slices, worker waits, peak and post-warm resource estimates, and repeatable workload. Real physical phone tests follow Stage 1 §6/G24, record device/browser/GPU/quality/resolution, sustained thermal trend and exact conditions. Software-rendered screenshots and desktop CPU throttling are not phone evidence. Use existing Stage 1 budgets as authoritative; do not invent a second conflicting mobile FPS target. A budget exceedance must preserve a safe frontier/structured outcome and responsiveness. Check profiling and telemetry overhead, disabled and exporter failure modes. No test tooling in production frame hot path.

For [G24 and GP04](STAGE_1_WORLD_GENERATOR_PLAN.md#entry-and-traversal-timing), preserve the profile limits, requested input timeline, first usable frame, actual checkpoints, movement and blocked intervals. Recompute elapsed traversal, effective speed and waits from those observations. Feed the verifier a smooth frame trace with a stalled crossing, a skipped checkpoint and a missing cold run as separate negative controls. None may pass. Run deterministic checks with virtual time and require the matching physical run for sign-off.

## 12. Commands and first-stage implementation

Keep the Stage 1 existing commands. Suggested additional scripts (names may adapt but behavior is required):

| Command | Behavior |
| --- | --- |
| npm run test:property | Vitest property/model suite; normal fast subset also runs through unit/integration |
| npm run test:coverage | Vitest coverage on all implemented packages, enforce documented floors |
| npm run test:builder -- --provider chair --case royal-throne | Run production-provider contract + selected cases and report exact results |
| npm run test:visual -- --provider chair | Run Playwright reference capture/comparisons, generate contact sheets and diff artifacts without modifying baselines |
| npm run test:visual:accept -- --case ID --reason "..." | Explicit scoped candidate approval; require matching evidence and no hard oracle failure |
| npm run test:reproduce -- --report PATH | Recreate exact case/seed/parameters/pins/schedule/profile; fail explicitly if dependencies unavailable |
| npm run test:browser | Existing browser E2E command, actual workers/storage |
| npm run test:perf | Existing deterministic and browser/physical performance workflows |
| npm run verify:stage1 | Read-only against reviewed baselines. Aggregate required tests, coverage, scoped manifest verdicts, reviewed captures and matching physical-device evidence. Fail on missing evidence, zero-case selections or auto-update mode. Baseline promotion and targeted reproduction are separate commands. |

Commands are examples, not claims that scripts already exist. Build a small CLI around fixture selection and report output; no separate server/database for testing. Use a single Playwright configuration with tagged projects/cases or equivalent filtering, so browser and visual commands reuse the same tests rather than run them twice in the aggregate.

| Gate | Earliest task | Required proof |
| --- | --- | --- |
| Q01 Harness & reproducibility | T01 | Vitest/Playwright/fast-check/coverage configured; one real screenshot, one pinned fixture, explicit readiness, structured report and repro; one injected failure produces readable evidence |
| Q02 Independent contracts & test-the-tester | T02–T05, expand T06–T09 | Typed fixture registration, independent math/geometry probes; bad floating, penetration, wrong mapping and valid intentional contact controls; coverage floors |
| Q03 Provider visual feedback | T05, expand with every pack | Chair/table/authored representative matrix, four sides + perspective, fixed and fit views where useful, actual inspected sheets and overlays, baseline candidates/diffs, intentional-change approval and nonvisual stability test |
| Q04 Cross-system determinism & failure | T03–T10a | Finite reference oracles, property schedules, independent geometry, semantic/worker/storage fixtures with exact reproduction, scoped G/B/SL/D/V/F/N gate mapping |
| Q05 Quality/performance/release | T11 | Full required coverage manifest, curated visual review, browser/world composition evidence, no unresolved hard failures, physical G24 evidence, CI artifacts and documented commands |

Build Q01's small capture/report path before content. T05 starts real provider previews, T05m/T05l add material and LOD probes, and T06v/T06d add analytic optical and fracture cases. Extend world-space probes through T06–T09, public preset/extension tests through T09p and real browser race/restore through T10/T10a. T10u covers all three entry modes. T11 verifies the whole candidate with existing suites. [Stage 1 task dependencies](STAGE_1_WORLD_GENERATOR_PLAN.md#9-implementation-order)

## 13. Definition of done and limitations

For every meaningful implementation change: relevant tests added/updated; production path exercised; assertions and negative controls meaningful; seed, versions and failure repro available; coverage and gate mappings current; all required hard gates pass; actual screenshots inspected for visual changes; deliberate baseline changes explained and scoped; performance-sensitive changes measured; known failures and unrun tests reported. Maintain [PROJECT_ISSUES.md](PROJECT_ISSUES.md) when discovering architecture problems or changing resolution evidence. Tests and reports must distinguish design proposed, implemented but unverified, and verified on a named environment.

No finite automated suite proves arbitrary procedural inputs, visual beauty, universal physics correctness or every future director request. Contact sampling and collider approximations have declared limitations; visual review may miss defects. The approach deliberately combines complementary evidence, minimizes false confidence and makes reproducible failures easy for an agent to inspect and repair. Start with the smallest working tools described here; add perceptual metrics, advanced mutation testing or dedicated GPU farms only when actual evidence shows a need.
