# Stage 1 release checklist

**Starting point:** [`803041e`](https://github.com/Fleynaro/Scenurgy/commit/803041efc4f648c5e0081c06ad7f866c5c68cf3a), branch `stage-1/world-generator`. This is a dated source-and-test audit, not a replacement for the [21 task rows](STAGE_1_WORLD_GENERATOR_PLAN.md#task-dependencies), the [implementation history](STAGE_1_IMPLEMENTATION_STATUS.md) or the [issue register](PROJECT_ISSUES.md). Evidence below is deliberately scoped: a passing component, a screenshot or a receipt for one fixed assembly is not a Stage 1 gate pass.

**Baseline evidence rerun:** on Node 22.16.0 with the locked dependencies, `npm run typecheck` and `npm run lint` passed. `npm exec -- vitest run --minWorkers=1 --maxWorkers=2` at this revision passed **503 tests in 115 files** (unit, property and integration). This is neither a browser run nor a coverage, visual, performance or release verdict.

For the current [integrated player evidence](#integrated-player-evidence) and controls see the latest checkpoint below. The baseline describes the previous state at the audited revision.

## What could a player start at the baseline?

At the audited revision, run Node **22.16.0**, `npm ci`, then `npm run dev`; open the local URL printed by Vite. The [main menu](../apps/client/index.html) opens **Explore terrain demo**. It lets a player inspect a bounded generated terrain window; [the browser fixture](../tests/browser/terrain.spec.ts) checks the committed revision, resident geometry, native contacts, camera demand and cleanup. **New world** and **Continue** are disabled on that revision. The [ten fixture entries](../packages/test-harness/presets.ts) are names, seeds and expectations, not ten runnable worlds. Opening Studio or a diagnostic URL is not a substitute for player entry.

**First playable milestone:** from the cold player menu, choose a genuinely supported starter and seed, review the request, submit ordinary `World.Generate`, wait for a checked first view, explore with keyboard/touch, save, close the page and **Continue** in a new browser session. Assert the same seed, selected recipes/IDs and World history, not just a matching picture. Test cancellation before publication, activation failure after publication and a corrupt/missing save without destroying a previous good World. This can ship for a bounded starter before *all* presets are ready; label its coverage honestly. Stage 1 requires an explorable world, not a later-stage character-action or multiplayer system.

## Implementation and acceptance work

**Fundamental director freedom requirement (MANDATORY): The director may specify any characteristics of the future world at any level of abstraction, from global distributions to precise details of individual objects. Everything left unspecified is chosen autonomously by the engine within the given context, rules and constraints.**

**Unverified until demonstrated:** the mixed-abstraction autonomous-completion cases in [Stage 1](STAGE_1_WORLD_GENERATOR_PLAN.md#1-release-contract) and [GD01–GD06](GOAL_DRIVEN_GENERATION_PLAN.md#acceptance-gates) must pass through the actual production path. Existing placement, provider and preset evidence does not establish automatic count/density or mixed-scale composition. No gate is marked passed by this documentation update.

All exit claims in this table are **open at this baseline**. Start the first-playable integration and establish device access early. Develop independent columns in parallel, but close the gates in the [normative dependency order](STAGE_1_WORLD_GENERATOR_PLAN.md#task-dependencies).

| Workstream / task rows | Evidence to build on | What must pass through the real path |
| --- | --- | --- |
| Foundation, entry and tools · T01, T01u, T05u, T10u | [Player shell and separate Studio tests](../tests/browser/shell.spec.ts); [isolated asset previews](../apps/studio/README.md). | First playable loop above, then all three inputs: preset, offline schema-driven form and optional text translation with intent review. Test missing network, edits during translation, scoped cancellation, accessibility and resource disposal. Same public gateway, no per-preset executors. UI01–UI07, GP01–GP05, Q01–Q03. |
| Meaning and authority · T02, T03, T04, T05 | [Typed admission](../packages/contracts/admission/README.md), [relational rules](../tests/integration/generation/relational-rules/README.md), [same-lock access](../tests/integration/generation/access-policy.test.ts), [World transactions](../tests/integration/world/transactions.test.ts). | Close all pre-builder races, then run public Discover → Query → Generate → refine on a scoped, already occupied World. Verify role capacity, reversible rule/context support, alternate producers/placements, joint checks and one-worker progress. No mutation from a read; unknown, exhausted search and conflict remain different; only a fenced F11 commit publishes. G01–G05/G11–G16 as applicable. |
| Surface and settlement · T06, T07, T08 | [Mixed-detail terrain seams](../tests/integration/nature/terrain-seams.test.ts); [measured frontage choices](../tests/integration/settlement/frontage-placement.test.ts), [hall](../tests/integration/hall/hall-native.test.ts) and [bridge](../tests/integration/crossing/crossing-native.test.ts) have narrow independent oracles. | Combine terrain, flowing channel profile, roads/junctions, viable parcels, interiors and furnishings from shared capabilities. Produce the river-town’s **c1–c12 on one revision**, twelve houses including a two-storey hall, west lodge and a measured continuous route. Re-run with an alternate arrangement, blocked frontage, wrong stair/door and wet/dry/alternative support. Preserve earlier exact-lock saves. G06–G08, G17–G18. |
| Underground and starter coverage · T09, T09p | Spatial primitives and independent probes exist; the [five positive release fixtures](STAGE_1_WORLD_GENERATOR_PLAN.md#positive-release-fixtures) and [ten required presets](STAGE_1_WORLD_GENERATOR_PLAN.md#generation-entry-and-ten-release-presets) specify distinct obligations. | Real six-room loop and required bottleneck, vertically separated cave chambers, continuous open terrain throat; a cap or stale portal fails. Compose and explore P01–P10 with default/alternate seeds and classified negatives, verify both scoped setting packs and install the independent walkway through public exports without engine edits. G05/G09/G14/G16; GP01–GP03. |
| Physical construction and visual fidelity · T05m, T05p, T05l, T06v, T06d, T10a | [PBR factors](../tests/unit/surface-palette.test.ts), [native sweeps](../tests/integration/physics/capsule-sweep.test.ts), [chair geometry/LOD](../tests/integration/assets/chair.test.ts), [authored assets](../tests/integration/assets/two-couriers.test.ts). | Validate actual part/slot mappings, textures/UV/color spaces, two real LODs and independent physics. Run all four [two-bay window steps](STAGE_1_WORLD_GENERATOR_PLAN.md#cross-system-window-fixture): synthetic eye vs collision (including two panes), one-instance repaint and idempotent damage, delayed intact updates after split, cold restore with no resurrection or replay impulse. G17–G18/G20–G23; MAT01–MAT08, PHY01–PHY05 and scoped optical/destruction gates. |
| Stream, save and extend · T10 (also T10a/u) | [Bounded terrain demand](../packages/generation/spatial/README.md), [pinned browser checkpoint](../tests/browser/checkpoint.spec.ts), [World reservations](../tests/integration/world/reservations.test.ts). | Genuine IndexedDB durable writes, restart/fork, old pins, lost reply, competing tabs and stale writer. Demand exterior, floors and underground independently across a sparse region; instrument actual builds for 64 houses to exclude eager interiors. Hold an unready frontier safely; replay A→B and B→A chunks with the same shared features/recipes. G10–G15/G19 and release-scale G23. |
| Candidate evidence · T01 & T11 | [Foundation CI](../.github/workflows/foundation.yml) runs `verify:foundation`; the [starting scripts](../package.json) did not supply the separate read-only `verify:stage1`. | One exact candidate: G01–G24, Q01–Q05, UI01–UI07, GP01–GP05, MAT01–MAT08, PHY01–PHY05 and the scoped companion assertions. Reject missing/zero tests, coverage gaps, wrong catalog/build/profile or unreviewed output. Review actual fixed-camera images and independent geometry; never accept new baselines inside verification. |

## Two dependencies not supplied by a headless test suite

- **Named physical midrange smartphone and repeatable workload (G24/UI07).** Record model, SoC/RAM, OS/browser, viewport/quality, source/lock/pins, seed and worker profile. Run the [foreground traversal and mixed workload](STAGE_1_WORLD_GENERATOR_PLAN.md#mobile-performance-contract-mandatory) for at least ten minutes **after** warm-up; capture first usable view, input/frame tails, frontier waits, completed route, early/late thermal trend and resource plateau. Physical hardware is needed for sign-off, not to start implementing the game. Desktop software rendering or a mobile viewport is not this result.
- **Configured optional text adapter.** Deterministic offline CI must cover missing/network-failure and stale/malformed draft paths; separately record a successful configured translator smoke with reviewed normalized intent. Presets and forms must still work offline. Do not ship secrets, log prompts indiscriminately, or silently substitute canned text for an exercised adapter.

For each exit retain: suite-qualified gate/assertion ID and scope (e.g. `generation/G24/physical-mobile`, not merely `G24`); exact branch commit/lock, seed, catalog/pack versions, browser/device and profile; ordinary entry point; command and executable negative control; independent measurement, report and reviewed capture when applicable. Record newly passing or blocked assertions in [implementation status](STAGE_1_IMPLEMENTATION_STATUS.md) with their exact candidate. A well-formed manifest and matching artifact hash do not independently establish who produced an external phone or visual-review report; retain its run/reviewer provenance and compare its assertions. Do not silently lower a hard requirement, promote a diagnostic-only browser run, or call a preview the finished engine.

## Work after the audit

The [player milestone](STAGE_1_IMPLEMENTATION_STATUS.md#first-player-launch-and-cold-resume)
adds the first normal menu-to-World-to-checkpoint path. It remains terrain exploration, not a
claim that all player input modes, prefabricated Worlds or movement checks work. The new
[release preflight](../tools/stage1/README.md) names missing or untrusted evidence and exits
nonzero while acceptance is open. It does not record test, visual or physical-device passes.

The first [static optical query](../apps/client/perception/README.md) evaluates independently
validated construction triangles and ordered transmission. It does not make photographs or mesh
IDs into actor knowledge, and it leaves the worker, perception protocol and joined fixture open.

[Prepared fracture](../packages/asset-runtime/README.md#flat-fracture-preparation)
evaluates bounded wear and rigid islands over exact SDK recipes. It rejects
missing anchor evidence and a changed owner or recipe. The local controls
measure real chair and table support surfaces in both LODs and compare the
joint graph to an independent oracle. This covers preparation only, not G22
or the joined fixture: actual cap geometry, authoritative effects, activation
and cold recovery of a pending or settled split remain missing.

The first [subtractive volume](../asset-packs/nature/volumetric/README.md) contributes a real
terrain opening and independently verified collider. Native capsule sweeps distinguish the
open and sealed mouth, and the browser review inspects actual mesh surfaces. The underground
topology, end-to-end route and release fixture still need integration.

The [terrain player input slice](../apps/client/player/README.md) now exercises a typed seed
and relief form and a raw Director JSON editor. Both route to normal World.Generate, and the
same constraint submitted in metres, centimetres or millimetres has the same admitted hash.
Review does not start world generation. A malformed or foreign request cannot consume the
saved World or select a different authority. This is terrain-only evidence for part of GP02 and
T10u, not the ten presets or the configured text adapter.

The [headless terrain passage installation](../asset-packs/nature/specialists/portals/README.md)
accepts directed paths and dimensional requirements through World.Generate. Under the same
lock, different positions and axes publish independently measured render/contact geometry;
cold replay retains the measured placement and rejects disagreement at F11. Its result
fits the [shared static surface projection](../apps/client/rendering/static-surfaces/README.md)
without scenario-specific renderer inputs. The same retained witness now drives the
[ordinary player menu and cold Continue](STAGE_1_IMPLEMENTATION_STATUS.md#terrain-passage-from-the-player-menu).
This is not the full underground preset, physical walking, underground streaming, or final art.

The [foreground timing recorder](../apps/client/diagnostics/README.md) measures one
predeclared route without double-counting overlapping readiness holds. It rejects skipped
or implausibly fast checkpoints, hidden pauses, and incomplete traversal. An unobserved or
unintegrated route still produces no valid mobile evidence; G24 and GP04 remain open.

[Grounded traversal](../apps/client/physics/traversal/README.md) advances one bounded input
step against stamped static Havok contacts and keeps the last accepted pose when coverage,
floor, clearance or scope fails. Native tests walk two recovered passage orientations and
reject an obstruction or stale contact. The menu still opens an inspection view; browser
input, collider activation and saveable player movement have not been wired into it.

[Director translation](../apps/world-host/director-translation/README.md) can review
additive text-derived constraints against pinned discovery and the existing gateway,
without a World writer. A real loopback HTTP test exercises the server-only transport
with injected responses; it is not a configured live model smoke. The player text editor
and full three-mode launch parity remain open.

A [closed chamber network verifier](../asset-packs/nature/volumetric/topology/README.md)
reconstructs bounded rooms and passages from the issued surfaces, not from an intended
plan graph. The six-room fixture checks the loop and mandatory passage, exercises each
link in both directions with Havok and rejects an unlisted physical bypass. This is not
a general dungeon builder, a World publication, vertically separated cave or P07 sign-off.

The [native static-contact lease](../apps/client/physics/static-contacts/README.md)
activates only the independently pinned physical stream and explicit coverage.
It rejects using visual triangles as collision evidence. A recovered World supplies
its retained binding for the native movement proof. Player viewport activation
and input are still separate work; no physical-mobile timing was collected.

## Integrated player evidence

The [current checkpoint](STAGE_1_IMPLEMENTATION_STATUS.md#playable-checkpoint--2026-12-12) records four player capabilities and [twenty-five portable examples](../apps/client/player/examples/README.md). From the [main menu](../README.md#development), start the two-station example and select each visible table. Then open the passage, walk under the roof, inspect the view, save, close the document and continue. These actions use the public generation, inspection and checkpoint paths.

| Area | Reproduction | What is covered |
| --- | --- | --- |
| Site generation and recovery | `npm exec -- vitest run tests/integration/generation/site-composition.test.ts tests/integration/settlement/site-spatial.test.ts tests/integration/settlement/site-exploration.test.ts` | Twenty [director intents](tests/GENERATION_GENERALIZATION.md), negative controls, wet support, real capsule contacts and direct optical probes. |
| World composer | `npm run test:browser -- site-editor player-examples` | Touch and keyboard painting, role pins, review, portable inputs, native movement, camera framing and cold recovery. |
| Logical composition and projection | `npm exec -- vitest run tests/integration/generation/relational-rules tests/integration/generation/furnishing.test.ts tests/integration/generation/furnishing-facing.test.ts tests/unit/finite-search.test.ts` | Typed formal binding, rule chaining, explicit group construction, exhaustive finite default probes, direct membership, rejected alternatives and unchanged existing-only reuse. |
| Frontier, physics and cold demand | `npm exec -- vitest run tests/integration/generation/interior-demand.test.ts tests/integration/settlement/detail-frontier.test.ts` | Counted shell/detail builds, cancellation, held coverage and the source-to-destination native capsule crossing. |
| Player | `npm run test:browser -- player- furnishing walking-input optical-worker` | Both browser projects, including touch controls, saved viewpoint, independently refreshed sight, request review, actual worker output, presentation and disposal. See [browser evidence](../tests/browser/README.md). |
| Release preflight | `npm run verify:stage1` | Read-only pending result. Complete candidate manifest, trusted assertion mapping, executable release profiles and external evidence remain outstanding. |
| Focused local GD02 | `npm run verify:stage1:local` | [Three exact source cases](../tools/stage1/README.md#a-focused-local-execution) exercise independent furnishings, measured fallback, cold recipe recovery and refusal to substitute a hard pin. Not release evidence. |
| Focused local GD04 | `npm run verify:stage1:local -- --profile node-single-worker-signed-frontage-feedback-v1` | Four [source-only signed district cases](../tools/stage1/README.md#a-focused-local-execution) distinguish measured refusal and safe retry, fixed-pin refusal, closed access and exact cold history. Not release evidence. |
| Focused local GD03 regression support | `npm run verify:stage1:local -- --profile node-single-worker-cross-pack-composition-v1` | Five [exact local cases](../tools/stage1/README.md#a-focused-local-execution) cover cross-pack publication and categorical refusal, actual fitted approaches, and independent market stock. Not the unseen property cohort, reviewed architecture or release evidence. |

Local verification of [the integrated code and tests](https://github.com/Fleynaro/Scenurgy/commit/39ec6c29093f9547136f79483cb285a40ead0ef7) used Node 22.16.0 and the locked dependencies. `npm run test:coverage -- --minWorkers=1 --maxWorkers=3` passed 646 cases in 151 files. The configured V8 scope reported 97.03% line and 86.37% branch coverage. Type checking, ESLint, Vite production build, documentation link checks and seven fixture-tool tests passed. Vite reported a minified Babylon scene chunk of approximately 619 kB. The size warning remains relevant to device startup.

The [adaptive display change](https://github.com/Fleynaro/Scenurgy/commit/72f1d71db9728540c599b018a1576e7091fac275) adds camera density, model selection and disposal tests. The coverage run passed **656 tests in 154 files** with the same aggregate line and branch percentages. The release command still reports pending. The [measured camera case](STAGE_1_IMPLEMENTATION_STATUS.md#camera-driven-provider-detail) records its counts independently of these unit and integration results.

To inspect a bad-provider control, run the furnishing test with the filter `-t "actual delivered stock"`. Both probes produce supported oak geometry when a group requires walnut. The solver evaluates the original rule against delivered stock and rejects publication. The unchanged World head, immutable view and empty batch list are asserted independently.

The desktop [workshop](../apps/client/player/examples/workshop.png), [individual exception](../apps/client/player/furnishing.png), [return view](../apps/client/player/passage-return-view.png) and [surface observation](../apps/client/player/perception/sight-review.png) are inspected rendering examples. Before the camera-detail update, the production capture of the revised group-rule input matched the original workshop image byte for byte. The later viewport has a larger inspection backdrop for distant shots. All 40 runs of the local player and furnishing subset passed across development and production. The local software Chromium environment disabled unsupported gamepad discovery in temporary test copies. Near and far captures matched byte for byte between both profiles. The checked-in browser tests and Foundation workflow run without this local workaround.

The full P01–P10 compositions, co-publication of the river town, continuous multi-level cave access, generalized role creation and occupied-floor editing, the integrated material, vision and fracture sequence, and release-scale streaming remain open. G24 needs the named physical device workload. The configured live translator smoke and Q03 independent visual review remain outstanding. A successful Foundation workflow does not supply those observations.
