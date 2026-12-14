# Scenurgy — Project Issues and Resolution Log

> **Purpose:** Central, living register of known problems, architectural gaps, risks and fixes across every Scenurgy subsystem.  
> **Scope:** Project-wide; not restricted to semantic generation.  
> **Initial inventory:** 2026-12-10, repository baseline [c0e680c](https://github.com/Fleynaro/Scenurgy/commit/c0e680c1695d98315abb2b5407ab9c3345d428a6).  
> **Status authority:** This register is the single cross-subsystem index for issue status and resolution history. Detailed design contracts remain in their respective plans; stress-test documents retain the original counterexamples and executable-test specifications.

## How to maintain this log

- Register each newly discovered problem here, even if its detailed investigation lives elsewhere. Keep IDs permanent; never renumber or delete resolved issues. Use the next unused project-wide P-number for new entries unless an existing review already assigns a stable unique ID. Preserve F01–F13 and N01–N08 as historical IDs.
- Include subsystem(s), severity, status, concrete failure mode, proposed or accepted fix, links to evidence/specification, and a verification gate. When available add owner, implementation commit/PR and actual test evidence. Do not invent these fields; unassigned and unverified are valid.
- A proposal is not an accepted decision. An accepted design is not implemented code, and implemented code is not a verified fix. Change status only on evidence and record the transition in the entry history and dated change log.
- Keep the detailed plans normative for behavior, and this file normative for tracked issue status. Link overlapping issues rather than duplicate them; mark duplicates with a canonical ID. A new problem found in another subsystem belongs here, not in a separate status register.
- Update the index and counts when editing entries. Reopen regressions with evidence; preserve previous resolution history. Deferred work must state its reason and revisit condition. Do not mark an item verified merely because a plan describes a test.
- Severity reflects impact on the relevant milestone, not implementation progress. Unrated risks from the architecture plan have not been assigned a severity by the owner.

### Status definitions

| Status | Meaning |
| --- | --- |
| OPEN | Problem identified; proposed mitigation may exist, but the complete repair is not approved. |
| DESIGN_ACCEPTED | Repair approved and incorporated in the architecture; implementation and validation still pending. |
| IN_PROGRESS | Implementation has started; link actual work. |
| IMPLEMENTED | Code fix exists; required verification remains outstanding. |
| VERIFIED | Required tests/evidence demonstrate the fix at its declared scope. |
| DEFERRED | Explicit decision to postpone; record reason and revisit trigger. |
| REOPENED | Previously resolved or deferred issue requires renewed work; preserve history. |
| DUPLICATE | Tracked under another canonical issue ID. |

## Current inventory

| Status | Count |
| --- | ---: |
| OPEN | 21 |
| DESIGN_ACCEPTED | 17 |
| IN_PROGRESS / IMPLEMENTED | 6 |
| VERIFIED | 2 |
| DEFERRED / REOPENED / DUPLICATE | 0 |
| **Total** | **46** |

The inventory covers 13 semantic findings, eight narrative findings and 25 project-wide issues. [P22](#p22), [P23](#p23) and [P24](#p24) track failures in physical bounds, rule activation and reuse after orientation exceptions. [P20](#p20) tracks scenario-specific generation bypassing goal composition. [P21](#p21) covers explicit null at the first provider's assignment boundary. [P20-deps](#p20-deps) tracks dependency audit findings. [P19](#p19) tracks equivalent metric inputs that disagree on bounds or identity. P18 tracks the shared collision/physics foundation. P17 tracks false release results from missing or mismatched test evidence. P16 tracks per-surface material truth and resource isolation. P15 tracks presentation isolation. P13/P14 track fracture and optical consistency. P11 tracks live obligation invalidation and P12 covers setting-scoped authored identity. P01 has documentation-only verification. Runtime gates still require executable evidence.

| ID | Problem | Subsystems | Severity | Status |
| --- | --- | --- | --- | --- |
| [F01](#f01) | Semantic realization and capability truth | Semantic / Asset SDK | High | IN_PROGRESS |
| [F02](#f02) | Context lifetime and moving entities | Semantic / World | High | OPEN |
| [F03](#f03) | Existential binding, reuse and identity | Semantic / World | Critical | DESIGN_ACCEPTED |
| [F04](#f04) | Reversible rule derivation and defaults | Semantic / Solver | Critical | DESIGN_ACCEPTED |
| [F05](#f05) | Coupled specialist solving | Generation / Asset SDK / Spatial | Critical | DESIGN_ACCEPTED |
| [F06](#f06) | Deferred commitments and future feasibility | World / Generation / Streaming / Persistence | Critical | DESIGN_ACCEPTED |
| [F07](#f07) | Recursive expansion and constraint scalability | Semantic / Solver / Spatial | High | OPEN |
| [F08](#f08) | Reverse discovery and historical creation authority | Semantic / World / Protocol | High | OPEN |
| [F09](#f09) | Objective weights, variation and reproducibility | Semantic / Solver / Asset SDK | Medium | OPEN |
| [F10](#f10) | Static versus temporal requirements | Semantic / Actions / Director | Critical | DESIGN_ACCEPTED |
| [F11](#f11) | Concurrent commit, fencing and idempotency | World / Streaming / Protocol / Persistence | Critical | DESIGN_ACCEPTED |
| [F12](#f12) | Versioned assets and semantic part persistence | Asset SDK / Persistence | High | OPEN |
| [F13](#f13) | Expressibility, ambiguity and proof limits | Semantic IR / Protocol | High | OPEN |
| [N01](#n01) | Scene bootstrap and runtime readiness | Director / Generation / Simulation / Rendering | Critical | DESIGN_ACCEPTED |
| [N02](#n02) | Generation liveness under active simulation | World / Streaming / Generation | Critical | DESIGN_ACCEPTED |
| [N03](#n03) | Causal history, authorial intent and actor knowledge | World / Semantic / Director / Perception | Critical | DESIGN_ACCEPTED |
| [N04](#n04) | Control ownership and temporal races | Simulation / Director / Protocol | Critical for direct control; High for choice-only V1 | DESIGN_ACCEPTED |
| [N05](#n05) | Durable director decisions and continuation | Director server / Protocol / Persistence | Critical | DESIGN_ACCEPTED |
| [N06](#n06) | Executable spatial transitions across frames | Spatial / Simulation / Streaming | High; Critical before seamless vehicle/portal traversal | DESIGN_ACCEPTED |
| [N07](#n07) | Multi-focus residency and offscreen simulation | Streaming / Simulation / Rendering | High | DESIGN_ACCEPTED |
| [N08](#n08) | Bounded narrative negotiation | Director / Protocol / Semantic | High | DESIGN_ACCEPTED |
| [P01](#p01) | Stale repository guidance | Engineering / Documentation | High | VERIFIED |
| [P02](#p02) | Procedural humans and complex motion cost | Characters / Animation | Unrated risk | OPEN |
| [P03](#p03) | Mobile resource and thermal limits | Rendering / Performance | Unrated risk | OPEN |
| [P04](#p04) | Untrusted extension execution | Asset SDK / Security | Unrated risk | OPEN |
| [P05](#p05) | Telemetry overhead and sensitive data | Observability / Security / Performance | Unrated risk | OPEN |
| [P06](#p06) | Bespoke action and animation composition | Simulation / Animation / Asset SDK | Unrated risk | OPEN |
| [P07](#p07) | Authoritative entity facts and ECS projection consistency | World / Semantic / Simulation / Persistence | High (proposed) | OPEN |
| [P08](#p08) | Dynamic composition invalidates running mechanics | Simulation / World / Asset SDK | High (proposed) | OPEN |
| [P09](#p09) | Cross-pack spatial interface interoperability | Asset SDK / Spatial / Generation | High (proposed) | DESIGN_ACCEPTED |
| [P10](#p10) | Stale generation cache and incomplete dependency fingerprints | Generation / Asset SDK / Streaming | High (proposed) | DESIGN_ACCEPTED |
| [P11](#p11) | Runtime invalidation of deferred feasibility witnesses | World / Actions / Generation / Director / Persistence | High (proposed) | OPEN |
| [P12](#p12) | Wrong design, universe or individual can satisfy a named request | Semantic / Catalog / Asset SDK / World | High | DESIGN_ACCEPTED |
| [P13](#p13) | Fractured geometry, structural support and durable state may diverge | Asset SDK / World / Physics / Navigation / Streaming / Persistence | High (proposed) | OPEN |
| [P14](#p14) | Optical visibility, incomplete scene coverage and observer recognition | Perception / Asset SDK / Physics / Streaming / Director | High (proposed) | OPEN |
| [P15](#p15) | Presentation themes, stale projections and previews can bypass authority or leak state | GUI / World / Asset SDK / Renderer / Security | High (proposed) | OPEN |
| [P16](#p16) | Surface material semantics, design cohesion and resource isolation | Semantic / Asset SDK / Rendering / World / Persistence | High (proposed) | OPEN |
| [P17](#p17) | Release checks may accept missing evidence or rewrite visual references | Testing / CI / Stage 1 release | High (proposed) | OPEN |
| [P18](#p18) | Missing or inconsistent collider/body recipes and physics readiness | Asset SDK / Physics / Streaming / Testing | High (proposed) | OPEN |
| [P19](#p19) | Equivalent units change admission and command identity | Contracts / Spatial / GUI / Persistence | High (proposed) | IN_PROGRESS |
| [P20](#p20) | Scenario-specific paths bypass general goal composition | Semantic / Generation / Asset SDK | Critical for Stage 1 (proposed) | IN_PROGRESS |
| [P20-deps](#p20-deps) | Locked runtime and verification dependencies have reported advisories | Dependencies / Observability / Testing | High (proposed) | OPEN |
| [P21](#p21) | Explicit null can silently select chair defaults | Interior pack / Provider input contracts | Medium | VERIFIED |
| [P22](#p22) | Generated geometry exceeds verified site boundaries | Settlement / Spatial / Asset SDK | High (proposed) | IMPLEMENTED |
| [P23](#p23) | Equivalent hard goals can activate different mandatory checks | Semantic / Solver | High (proposed) | IMPLEMENTED |
| [P24](#p24) | Multiple valid facing exceptions prevent read-only reuse | Furnishing / Solver / World | High (proposed) | IMPLEMENTED |

## Semantic-generation findings

### F01

**Semantic realization and capability truth**

**2026-12-11 · Measured counterexample.** [R3](../reviews/2026-12-11-goal-driven-generation.md#r3) records a separately installed 2.20 m worktop accepted for seated use with a 0.46 m chair. Include a relative-height and reach check on transformed functional ports in the verification gate. F01 was OPEN at review time.

- **Subsystems:** Semantic / Asset SDK
- **Severity:** High
- **Status:** `IN_PROGRESS`
- **2026-12-12 · OPEN → IN_PROGRESS.** [Seated-use verification](https://github.com/Fleynaro/Scenurgy/commit/c9690d3936b79d8af53992baf1637091577449ab) now checks declared contact locations against transformed geometry and the active reach profile. [Adversarial suppliers](../tests/integration/generation/furnishing-evidence.test.ts) cover excessive rise, missing contact surfaces and feasible alternatives. General capability truth for all active uses and dynamic interactions remains open.

**Problem:** A provider may echo a requested style or capability without realizing it in geometry or mechanics. Subjective appearance has no universal verifier.

**Proposed fix / existing mitigation:** Distinguish requested, supported and achieved properties; require declared provider mappings, observable realization checks and executable capability validation. Treat subjective aesthetics as preferences or explicitly defined proxies.

**Verification gate:** Reject a provider that claims an unavailable mechanic or ignores a required mapped property; verify style mapping in actual descriptors and visual fixtures.

**References:** [SEMANTIC_LAYER_PLAN — 8 builders and spatial solvers](SEMANTIC_LAYER_PLAN.md#8-builders-and-spatial-solvers); [SEMANTIC_LAYER_STRESS_TESTS — case 01  abstract tavern two styles and a wealthy owner](SEMANTIC_LAYER_STRESS_TESTS.md#case-01--abstract-tavern-two-styles-and-a-wealthy-owner); [SEMANTIC_LAYER_STRESS_TESTS — case 08  goal directed generation from a capability](SEMANTIC_LAYER_STRESS_TESTS.md#case-08--goal-directed-generation-from-a-capability); [SEMANTIC_LAYER_STRESS_TESTS — case 11  weighted style diversity and semantic truth](SEMANTIC_LAYER_STRESS_TESTS.md#case-11--weighted-style-diversity-and-semantic-truth).

**History:** Imported as OPEN on 2026-12-10; no complete approved fix recorded.

### F02

**Context lifetime and moving entities**

- **Subsystems:** Semantic / World
- **Severity:** High
- **Status:** `OPEN`
- **Implementation / verification evidence:** None recorded.

**Problem:** Current containment can accidentally change intrinsic appearance, origin or clothing when an entity moves.

**Proposed fix / existing mitigation:** Define per-property context sources and lifetimes; distinguish design/manufacture, ownership, origin and live environmental context. Commit intrinsic properties; use events for legitimate changes.

**Verification gate:** Move a committed chair between differently styled rooms without changing its design; independently update live environmental state.

**References:** [SEMANTIC_LAYER_PLAN — 6 context inheritance and overrides](SEMANTIC_LAYER_PLAN.md#6-context-inheritance-and-overrides); [SEMANTIC_LAYER_STRESS_TESTS — case 01  abstract tavern two styles and a wealthy owner](SEMANTIC_LAYER_STRESS_TESTS.md#case-01--abstract-tavern-two-styles-and-a-wealthy-owner).

**History:** Imported as OPEN on 2026-12-10; no complete approved fix recorded.

### F03

**Existential binding, reuse and identity**

- **Subsystems:** Semantic / World
- **Severity:** Critical
- **Status:** `DESIGN_ACCEPTED`
- **Implementation / verification evidence:** The [local T04 checkpoint](STAGE_1_IMPLEMENTATION_STATUS.md#local-t04-identity-cuts-rule-budgets-and-seeded-ties) covers direct role identity propagation and committed-snapshot exhaustion against an independent oracle. The [first-genesis fixture](STAGE_1_IMPLEMENTATION_STATUS.md#pre-t05-shared-first-genesis) verifies shared named reservations and one actual in-memory event. Capacity, late membership, shared-seat and provider-level verification remain open.

**Problem:** Independent ensure calls can duplicate entities or alias incompatible roles; collection counts may be invalidated by later generation.

**Accepted fix:** Adopted: typed reference variables with canonical owner/role/slot keys; explicit reuse/new and scope policies; joint search over witnesses, capacity, identity and cardinality. Rule/effect IDs identify supports, not entity identities. Deduplicate aggregates by physical ID and recheck late membership.

**First creation.** The [shared candidate contract](SEMANTIC_LAYER_PLAN.md#33-collections-identity-and-existential-bindings-f03) covers new and existing identities. G02/G05 must exercise a previously unbound subject with two roles, rollback, a conflicting distinctness request and two distinct instances of the same design.

**Verification gate:** Finite brute-force comparison for seat assignment, shared role, shared bench, subset selection and alias rollback; no duplicate objects or invalid occupancy.

**References:** [SEMANTIC_LAYER_PLAN — 33 collections identity and existential bindings f03](SEMANTIC_LAYER_PLAN.md#33-collections-identity-and-existential-bindings-f03); [SEMANTIC_LAYER_STRESS_TESTS — case 02  existential bindings distinct visitors and shared seats](SEMANTIC_LAYER_STRESS_TESTS.md#case-02--existential-bindings-distinct-visitors-and-shared-seats); [SEMANTIC_LAYER_STRESS_TESTS — case 08  goal directed generation from a capability](SEMANTIC_LAYER_STRESS_TESTS.md#case-08--goal-directed-generation-from-a-capability).

**History:** Owner-approved design incorporated in [942634c](https://github.com/Fleynaro/Scenurgy/commit/942634ca0fdab440670622d44daee24349ecdb2d); imported as DESIGN_ACCEPTED on 2026-12-10. No runtime verification recorded.

### F04

**Reversible rule derivation and defaults**

- **Subsystems:** Semantic / Solver
- **Severity:** Critical
- **Status:** `DESIGN_ACCEPTED`
- **Implementation / verification evidence:** The [local T04 checkpoint](STAGE_1_IMPLEMENTATION_STATUS.md#local-t04-identity-cuts-rule-budgets-and-seeded-ties) demonstrates cumulative rule resources across rejected branches and classified unknown evidence. [Scoped catalog rule execution](STAGE_1_IMPLEMENTATION_STATUS.md#t04-scoped-catalog-rule-execution) checks binding-specific replacement, invariant retention and branch rollback. Recursive closure and integrated default defeat remain open.

**Problem:** Failed family choices, changed guards and overridden defaults can leave derived facts or remove independently required objects.

**Accepted fix:** Adopted: immutable roots/catalog/overlays, guarded branch-specific derivations, independent support provenance and deterministic rebuild of bounded provisional state on backtrack or invalidated assumption. Reject unsupported negative/default recursion; fence obsolete jobs.

**Verification gate:** Compare rebuilt state to fresh solve; failed family leaves no facts, independent support survives, warm/cold and local override tests pass.

**References:** [SEMANTIC_LAYER_PLAN — 511 active support and guarded derivation f04](SEMANTIC_LAYER_PLAN.md#511-active-support-and-guarded-derivation-f04); [SEMANTIC_LAYER_PLAN — 721 reversible evaluation algorithm f04](SEMANTIC_LAYER_PLAN.md#721-reversible-evaluation-algorithm-f04); [SEMANTIC_LAYER_STRESS_TESTS — case 03  coherent families and nonlocal backtracking](SEMANTIC_LAYER_STRESS_TESTS.md#case-03--coherent-families-and-nonlocal-backtracking); [SEMANTIC_LAYER_STRESS_TESTS — case 04  local rule overrides unknown guards and rollback](SEMANTIC_LAYER_STRESS_TESTS.md#case-04--local-rule-overrides-unknown-guards-and-rollback).

**History:** Owner-approved design incorporated in [942634c](https://github.com/Fleynaro/Scenurgy/commit/942634ca0fdab440670622d44daee24349ecdb2d); imported as DESIGN_ACCEPTED on 2026-12-10. No runtime verification recorded.

### F05

**Coupled specialist solving**

- **Subsystems:** Generation / Asset SDK / Spatial
- **Severity:** Critical
- **Status:** `DESIGN_ACCEPTED`
- **Implementation / verification evidence:** [Local specialist dependency planning](STAGE_1_IMPLEMENTATION_STATUS.md#local-specialist-dependency-planning) verifies bounded component construction and initial dependency readiness against an independent graph oracle. The [static browser path](STAGE_1_IMPLEMENTATION_STATUS.md#t05-public-static-asset-worker-path) binds one reference mesh trial to its request, dependency pins and joined post-state. The [headless frontage migration](STAGE_1_IMPLEMENTATION_STATUS.md#headless-parcel-and-entrance-placement-migration) separates the authored support/access policy, scoped geometric placement and saved-edition F11 readback. The [painted field checkpoint](STAGE_1_IMPLEMENTATION_STATUS.md#painted-fields-guide-measured-placement) ranks or excludes actual supported alternatives with typed constraints and independent footprint readback. Coupled portal selection and multiple specialist continuation and geometry gates remain open.

**Problem:** One-way child-first construction cannot resolve cyclic geometry dependencies; heuristic failure may falsely prune feasible plans.

**Accepted fix:** Adopted: GenerationCoordinator owns shared typed variables, bounded iterative coupled solving, job dependencies and final joint verification. Specialists return witnesses, proven cuts under assumptions, exact rejected assignments or unknown; only sound evidence prunes.

**Verification gate:** Interior/tunnel specialists agree on one portal; rejected branch jobs fenced; budget failure never becomes proof; final geometry verified. The [same-lock composition and context controls](adr/0003-demand-led-composition.md) additionally check that the jobs and their scoped inputs actually arise from the request, not a hardcoded whole-scene recipe. Sharing F11 dispatch between two pinned reference editions does not establish that property.

**References:** [SEMANTIC_LAYER_PLAN — 82 coordinator and bidirectional specialist protocol f05](SEMANTIC_LAYER_PLAN.md#82-coordinator-and-bidirectional-specialist-protocol-f05); [IMPLEMENTATION_PLAN — 6 generation orchestration and solvers](IMPLEMENTATION_PLAN.md#6-generation-orchestration-and-solvers); [SEMANTIC_LAYER_STRESS_TESTS — case 05  secret cellar room envelope and coupled geometry](SEMANTIC_LAYER_STRESS_TESTS.md#case-05--secret-cellar-room-envelope-and-coupled-geometry).

**History:** Owner-approved design incorporated in [942634c](https://github.com/Fleynaro/Scenurgy/commit/942634ca0fdab440670622d44daee24349ecdb2d); imported as DESIGN_ACCEPTED on 2026-12-10. No runtime verification recorded.

**Additional local evidence:** [Joint dry-route conflict reopening](../tests/integration/settlement/site-joint-grade.test.ts) preserves both exact pinned route goals for independent Civic and Utilities stock without cutting required paint or raising the shared work cap. An earlier solve exhausted the request even when closing the incidental shortcut exposed a valid detour. Replayed native samples and a Havok round trip check the reopened paths; no-detour and required-conflict cases remain atomic. This is not a general coupled-portal or release verification.

**Additional local evidence:** [Nested native occupancy and peer bounds](../tests/integration/settlement/site-occupied-fit.test.ts) avoids exploring unrelated furniture arrangements for a provably incompatible transformed pose. Ordinary World authoring with Levels, Furniture and Homeware now finds the free station under the same cutoffs, preserves exact accepted checkpoint bytes, and distinguishes missing measurements, exact occupied conflicts and budget stops. This exercises bounded backtracking, not general floor-packing completeness.

**Additional local evidence:** [An ordinary scoped native resource alternative](../tests/integration/generation/site-scope-resources.test.ts) verifies that an already-authorized fresh slot can complete a free whole-site activity when dormant exact stock cannot be activated. Existing pins and the independently installed seat remain, while explicit activation and the total capacity still refuse. The same ordinary recipe/relationship records restore the selected supplier; exact retained-source choice formats are unchanged. No signed or occupied authority is added.

**Additional local evidence:** [Typed socket birth with a dry civic route](../tests/integration/settlement/site-multilevel-links.test.ts) keeps a native two-storey venue, furnishings at separate measured heights and an independent outdoor provider in one ordinary World. The legacy socket reader now checks each directly authored planar link and explicit network edge against the original command. A physically good-looking layout cannot hide an omitted or weakened bound or substitute a reversed source link. Existing native walks, pins, valid saves and the legacy five-cell service surrogate are unchanged. Population-grounded links and rule effects do not receive new replay authority.

**Optional fitted contact source, 2026-12-13.** The [native room and dry Civic route](../tests/integration/settlement/site-fitted-contact-source.test.ts) use an exact direct-genesis reader to prove an authored supporting owner, room, floor and opening without the old five-cell service surrogate. Explicit planar demands are unchanged. Independent near and far readback preserves the adopted bodies and original source; absent native evidence does not authorize publication, including at the final writer fence. The old locked reader still rejects the fine-pitch case and recovers its existing coarse checkpoint unchanged. The native actor check verifies the aisle and stairs, not arm's reach, pickup, or a walk around all sides of the body. Counted, dynamic and occupied sources and Standard defaults are unchanged. The [editable Player import](../apps/client/player/examples/README.md#import-a-two-storey-furnished-apartment-building) now links this exact installation at revision zero through the existing file import and cold reader. It is not an amendment grant or a new default.

### F06

**Deferred commitments and future feasibility**

- **Subsystems:** World / Generation / Streaming / Persistence
- **Severity:** Critical
- **Status:** `DESIGN_ACCEPTED`
- **Implementation / verification evidence:** The [pre-T05 admission evidence](STAGE_1_IMPLEMENTATION_STATUS.md#pre-t05-commitment-group-admission) checks canonical groups and scoped authority. [Dependency coverage](STAGE_1_IMPLEMENTATION_STATUS.md#pre-t05-commitment-dependency-coverage) blocks a required route when its crossing lacks actual verification. [Protected planar reservations](STAGE_1_IMPLEMENTATION_STATUS.md#pre-t05-protected-planar-reservations) recover a checked layout and reject overlap through the in-memory writer. General occupancy, retained witness bytes, physical evidence and browser persistence remain open.

**Problem:** A committed facade or region can make a promised unseen room, path or building impossible later.

**Accepted fix:** Adopted: separate committed facts, reversible decisions and durable deferred obligations/reservations. Declare commitment scope and evidence level; require a sufficient feasible witness or certified extension for a promised guarantee. Report pending goals explicitly; defer mesh materialization independently.

**Partial scope.** [Commitment groups](STAGE_1_WORLD_GENERATOR_PLAN.md#commitment-groups) encode delivery and evidence per group. G12/G14 must reject a pending prerequisite of a mandatory route and preserve an authorized independent pending goal through restore.

**Verification gate:** Reject impossible facade before promising interior; preserve reserved parcels, witness and scope across later generation and reload; authorized partial never claims full success.

**References:** [SEMANTIC_LAYER_PLAN — 111 commitment scope and deferred obligations f06](SEMANTIC_LAYER_PLAN.md#111-commitment-scope-and-deferred-obligations-f06); [IMPLEMENTATION_PLAN — 83 incremental generation and commitments](IMPLEMENTATION_PLAN.md#83-incremental-generation-and-commitments); [SEMANTIC_LAYER_STRESS_TESTS — case 06  city river and two plot critical buildings](SEMANTIC_LAYER_STRESS_TESTS.md#case-06--city-river-and-two-plot-critical-buildings); [SEMANTIC_LAYER_STRESS_TESTS — case 07  lazy generation and promises about unseen content](SEMANTIC_LAYER_STRESS_TESTS.md#case-07--lazy-generation-and-promises-about-unseen-content).

**History:** Owner-approved design incorporated in [942634c](https://github.com/Fleynaro/Scenurgy/commit/942634ca0fdab440670622d44daee24349ecdb2d); imported as DESIGN_ACCEPTED on 2026-12-10. No runtime verification recorded.

### F07

**Recursive expansion and constraint scalability**

- **Subsystems:** Semantic / Solver / Spatial
- **Severity:** High
- **Status:** `OPEN`
- **Implementation / verification evidence:** None recorded.

**Problem:** Recursive creation can diverge; quantifiers, aggregates and pairwise constraints can explode.

**Proposed fix / existing mitigation:** Bound scopes and creation; reuse witnesses, enforce safe recursion and completeness, use indexed matching and specialist global constraints instead of eager pair enumeration. Specify deterministic budgets and tolerances. Partial safeguards are already required by F03/F04; full scalability remains unverified.

**Verification gate:** Finite reusable cycle converges; unbounded creation stops with typed result; benchmark large indexed overlap/aggregate scopes without quadratic materialization.

**References:** [SEMANTIC_LAYER_PLAN — 72 worklist propagation](SEMANTIC_LAYER_PLAN.md#72-worklist-propagation); [SEMANTIC_LAYER_PLAN — 122 performance policy](SEMANTIC_LAYER_PLAN.md#122-performance-policy); [SEMANTIC_LAYER_STRESS_TESTS — case 10  circular rules and world sized quantifiers](SEMANTIC_LAYER_STRESS_TESTS.md#case-10--circular-rules-and-world-sized-quantifiers); [SEMANTIC_LAYER_STRESS_TESTS — case 06  city river and two plot critical buildings](SEMANTIC_LAYER_STRESS_TESTS.md#case-06--city-river-and-two-plot-critical-buildings); [SEMANTIC_LAYER_STRESS_TESTS — case 08  goal directed generation from a capability](SEMANTIC_LAYER_STRESS_TESTS.md#case-08--goal-directed-generation-from-a-capability).

**History:** Imported as OPEN on 2026-12-10; no complete approved fix recorded.

### F08

**Reverse discovery and historical creation authority**

- **Subsystems:** Semantic / World / Protocol
- **Severity:** High
- **Status:** `OPEN`
- **Implementation / verification evidence:** None recorded.

**Problem:** A failed query or inverse rule search may invent an existing person or alter committed history.

**Proposed fix / existing mitigation:** Separate read-only Query, authorized Ensure and Mutate; specify creation/reuse scope, completeness and historical authority; index goal-producing rules/providers rather than reverse implications blindly. Coordinate with N03.

**Verification gate:** Preserve existing tavern owner; new shop only when authorized; no duplicate unloaded NPC or automatic mutation from query.

**References:** [SEMANTIC_LAYER_PLAN — 54 composition inverse planning and local rules](SEMANTIC_LAYER_PLAN.md#54-composition-inverse-planning-and-local-rules); [SEMANTIC_LAYER_STRESS_TESTS — case 09  reverse discovery identity and causal history](SEMANTIC_LAYER_STRESS_TESTS.md#case-09--reverse-discovery-identity-and-causal-history); [NARRATIVE_DIRECTOR_STRESS_TESTS — n03  causal world authorial freedom and character knowledge](NARRATIVE_DIRECTOR_STRESS_TESTS.md#n03--causal-world-authorial-freedom-and-character-knowledge).

**History:** Imported as OPEN on 2026-12-10; no complete approved fix recorded.

### F09

**Objective weights, variation and reproducibility**

- **Subsystems:** Semantic / Solver / Asset SDK
- **Severity:** Medium
- **Status:** `OPEN`
- **Implementation / verification evidence:** None recorded.

**Problem:** Mixing styles and counting repeated preferences without an objective policy can distort results; different seeds do not guarantee distinct designs.

**Proposed fix / existing mitigation:** Define priority tiers, objective/normalization and diversity metrics, design signatures and pinned per-role seed policy. Document nonuniform sampling and validate hard uniqueness.

**Verification gate:** Numeric objective matches reference; hard constraints preserved; exact design copy except permitted fields; deterministic fixture across worker order.

**References:** [SEMANTIC_LAYER_PLAN — 73 search and sampling](SEMANTIC_LAYER_PLAN.md#73-search-and-sampling); [SEMANTIC_LAYER_STRESS_TESTS — case 11  weighted style diversity and semantic truth](SEMANTIC_LAYER_STRESS_TESTS.md#case-11--weighted-style-diversity-and-semantic-truth).

**History:** Imported as OPEN on 2026-12-10; no complete approved fix recorded.

### F10

**Static versus temporal requirements**

- **Subsystems:** Semantic / Actions / Director
- **Severity:** Critical
- **Status:** `DESIGN_ACCEPTED`
- **Implementation / verification evidence:** None recorded.

**Problem:** Static solving cannot guarantee future actions and must not assign actual weather or rewrite existing state.

**Accepted fix:** Adopted: variable ownership/lifetime and time scope; static generation chooses authorized initial state only. Director observes events and issues action graphs with running/start/success/condition barriers, resource reservations, cancellation and failure reporting. No autonomous generation-rule mutations.

**Verification gate:** Unknown weather stays contingent; existing fire requires actual action; moving-car conversation starts after movement, exit after stop; replay does not rerun effects.

**References:** [SEMANTIC_LAYER_PLAN — 311 variable ownership and lifetime f10](SEMANTIC_LAYER_PLAN.md#311-variable-ownership-and-lifetime-f10); [SEMANTIC_LAYER_PLAN — 112 static generation versus temporal execution f10](SEMANTIC_LAYER_PLAN.md#112-static-generation-versus-temporal-execution-f10); [IMPLEMENTATION_PLAN — 9 commands actions events and simulation](IMPLEMENTATION_PLAN.md#9-commands-actions-events-and-simulation); [SEMANTIC_LAYER_STRESS_TESTS — case 12  conditional weather and runtime state transitions](SEMANTIC_LAYER_STRESS_TESTS.md#case-12--conditional-weather-and-runtime-state-transitions); [SEMANTIC_LAYER_STRESS_TESTS — case 13  a moving car temporal choreography and camera](SEMANTIC_LAYER_STRESS_TESTS.md#case-13--a-moving-car-temporal-choreography-and-camera).

**History:** Owner-approved design incorporated in [942634c](https://github.com/Fleynaro/Scenurgy/commit/942634ca0fdab440670622d44daee24349ecdb2d); imported as DESIGN_ACCEPTED on 2026-12-10. No runtime verification recorded.

### F11

**Concurrent commit, fencing and idempotency**

- **Subsystems:** World / Streaming / Protocol / Persistence
- **Severity:** Critical
- **Status:** `DESIGN_ACCEPTED`
- **Implementation / verification evidence:** [Failing module probes](#stage-1-contract-review), the [in-memory lost-reply and catalog transition regression](STAGE_1_IMPLEMENTATION_STATUS.md#pre-t05-lost-reply-across-a-catalog-change), and [public coordinator scheduling](STAGE_1_IMPLEMENTATION_STATUS.md#t05-public-generation-coordinator) exercise in-memory fencing and receipt identity. Real browser storage, durable artifact retention, tab takeover and crash recovery still require verification.

**Problem:** Disjoint writes can conflict through predicate reads; stale workers, tabs or crash retries can duplicate facts.

**Accepted fix:** Adopted: V1 parallel preparation and serialized commit with exact whole-World revision, timeline/writer/job tokens and pinned dependencies. Persist command hash/outcome and facts/reservations atomically; retry stale sessions from fresh snapshot. Fine-grained merge deferred; N02 tracks progress separately.

**Command lifecycle.** Use the [Stage 1 writer](STAGE_1_WORLD_GENERATOR_PLAN.md#7-authoritative-commitment-save-and-recovery) for shared admission, bounded retries with optional client revision, terminal cancellation and verified unchanged success. G11/G13/G15 check both cancellation orders, hash conflicts during preparation, old-lock redelivery and paired command/event prefixes at equal World revision.

**Verification gate:** Concurrent count and parcel queries, stale worker/tab, crash after commit before reply, repeated command; no duplicates or unauthorized mutation.

**References:** [SEMANTIC_LAYER_PLAN — 113 serial commit fencing and retry f11](SEMANTIC_LAYER_PLAN.md#113-serial-commit-fencing-and-retry-f11); [IMPLEMENTATION_PLAN — 12 persistence and save games](IMPLEMENTATION_PLAN.md#12-persistence-and-save-games); [SEMANTIC_LAYER_STRESS_TESTS — case 14  concurrent generation and stale predicate reads](SEMANTIC_LAYER_STRESS_TESTS.md#case-14--concurrent-generation-and-stale-predicate-reads).

**History:** Owner-approved design incorporated in [942634c](https://github.com/Fleynaro/Scenurgy/commit/942634ca0fdab440670622d44daee24349ecdb2d); imported as DESIGN_ACCEPTED on 2026-12-10. No runtime verification recorded.

### F12

**Versioned assets and semantic part persistence**

- **Subsystems:** Asset SDK / Persistence
- **Severity:** High
- **Status:** `OPEN`
- **Implementation / verification evidence:** The [prepared recipe and Studio fixture](STAGE_1_IMPLEMENTATION_STATUS.md#t05-real-chair-preview-and-visual-review) preserve part, slot and sitting port attribution across near and far chair geometry. The [in-memory World binding and replay](STAGE_1_IMPLEMENTATION_STATUS.md#t05-authoritative-initial-asset-bindings) preserve full preparation and its accepted placement. The [recovered browser view](STAGE_1_IMPLEMENTATION_STATUS.md#t05-rendered-world-binding-after-replay) rebuilds and displays that recipe through a separate demand. The [additive furniture release](STAGE_1_IMPLEMENTATION_STATUS.md#t05-joinery-table) also verifies exact linkage to the older chair-only manifest. Durable browser storage, automatic retention of historical dependencies, migration and the seated recovery gate remain open.

**Problem:** Stable entity IDs and seeds alone cannot preserve geometry, attachment frames or semantic parts after provider changes.

**Proposed fix / existing mitigation:** Persist actual bindings, part/contact contracts, recipe/version/hash and required artifacts; retain historical dependencies or validate explicit migrations; version deferred obligations. Existing plan includes pinning, but full migration/retention guarantees remain open.

**Verification gate:** Restore seated character and supported cup across upgrade; missing old pack produces explicit error; validated migration preserves part/attachment semantics.

**References:** [IMPLEMENTATION_PLAN — 12 persistence and save games](IMPLEMENTATION_PLAN.md#12-persistence-and-save-games); [IMPLEMENTATION_PLAN — 101 semantic parts are anchors](IMPLEMENTATION_PLAN.md#101-semantic-parts-are-anchors); [SEMANTIC_LAYER_STRESS_TESTS — case 15  persistence pack upgrades and stable semantic parts](SEMANTIC_LAYER_STRESS_TESTS.md#case-15--persistence-pack-upgrades-and-stable-semantic-parts).

**History:** Imported as OPEN on 2026-12-10; no complete approved fix recorded.

### F13

**Expressibility, ambiguity and proof limits**

- **Subsystems:** Semantic IR / Protocol
- **Severity:** High
- **Status:** `OPEN`
- **Implementation / verification evidence:** None recorded.

**Problem:** Arbitrary human requirements may be unsupported, ambiguous, unbounded or mathematically undecidable; random search failure is not a proof.

**Proposed fix / existing mitigation:** Specify typed operation meanings, units, frames/time, ownership and supported propagation/validation. Discover vocabulary, diagnose ambiguity or unsupported inputs, bound search and distinguish proofs from unknown. Preserve extensibility without promising arbitrary program solving.

**Verification gate:** Unknown hard operator rejected with path; finite contradiction proven only under assumptions; timeout distinct from impossibility; no vacuous future-universe guarantee.

**References:** [SEMANTIC_LAYER_PLAN — 32 expressions and constraints](SEMANTIC_LAYER_PLAN.md#32-expressions-and-constraints); [SEMANTIC_LAYER_PLAN — 74 result semantics](SEMANTIC_LAYER_PLAN.md#74-result-semantics); [SEMANTIC_LAYER_STRESS_TESTS — case 16  unknown concepts ambiguity and mathematical limits](SEMANTIC_LAYER_STRESS_TESTS.md#case-16--unknown-concepts-ambiguity-and-mathematical-limits).

**History:** Imported as OPEN on 2026-12-10; no complete approved fix recorded.


## Narrative and director findings

### N01

**Scene bootstrap and runtime readiness**

- **Subsystems:** Director / Generation / Simulation / Rendering
- **Severity:** Critical
- **Status:** `DESIGN_ACCEPTED`
- **Implementation / verification evidence:** None recorded.

**Problem:** A static committed scene can be unplayable because assets, physics, setup actions or camera are not ready.

**Accepted fix:** Adopted: bounded scene dependency closure with no mandatory planet, explicit commitment scope, runtime/asset/physics/navigation readiness, real World-clock preroll and actual entry barriers. Stable IDs and non-destructive post-commit recovery; no long transaction.

**Verification gate:** NS02/NS03/NS04: inject failures at each phase; no visible unready opening or duplicate objects/actions.

**References:** [NARRATIVE_DIRECTOR_STRESS_TESTS — n01  bootstrap is a runtime contract not merely a generation request](NARRATIVE_DIRECTOR_STRESS_TESTS.md#n01--bootstrap-is-a-runtime-contract-not-merely-a-generation-request); [IMPLEMENTATION_PLAN — 9 commands actions events and simulation](IMPLEMENTATION_PLAN.md#9-commands-actions-events-and-simulation).

**History:** Imported as OPEN on 2026-12-10; owner approved the repair on 2026-12-10. OPEN → DESIGN_ACCEPTED in the commit containing this update. Normative contract: [engine plan §11.2](IMPLEMENTATION_PLAN.md#112-scene-bootstrap-and-activation-n01), [adoption ADR](adr/0001-narrative-execution-and-continuity.md). No implementation or runtime verification recorded.

### N02

**Generation liveness under active simulation**

- **Subsystems:** World / Streaming / Generation
- **Severity:** Critical
- **Status:** `DESIGN_ACCEPTED`
- **Implementation / verification evidence:** None recorded.

**Problem:** Exact global revision checking (F11) can reject every generation attempt when authoritative commits arrive faster than solving.

**Accepted fix:** Adopted: retain F11; prioritize reachable frontier and revalidate reusable artifacts; bounded retries and authorized safe planning windows with fresh snapshot, wall-clock expiry, urgent-command abort and bounded queue. Safe traversal fallback and measured latency/margin; no stale merges.

**Verification gate:** 300 ms solve vs 50 ms commit fixture either makes bounded progress or returns declared safe failure; no infinite retry or crossing unloaded frontier.

**References:** [NARRATIVE_DIRECTOR_STRESS_TESTS — n02  safety does not imply liveness](NARRATIVE_DIRECTOR_STRESS_TESTS.md#n02--safety-does-not-imply-liveness); [SEMANTIC_LAYER_PLAN — 113 serial commit fencing and retry f11](SEMANTIC_LAYER_PLAN.md#113-serial-commit-fencing-and-retry-f11).

**History:** Imported as OPEN on 2026-12-10; owner approved the repair on 2026-12-10. OPEN → DESIGN_ACCEPTED in the commit containing this update. Normative contract: [engine plan §8.5](IMPLEMENTATION_PLAN.md#85-bounded-forward-progress-and-traversal-safety-n02), [adoption ADR](adr/0001-narrative-execution-and-continuity.md). No implementation or runtime verification recorded.

### N03

**Causal history, authorial intent and actor knowledge**

- **Subsystems:** World / Semantic / Director / Perception
- **Severity:** Critical
- **Status:** `DESIGN_ACCEPTED`
- **Implementation / verification evidence:** None recorded.

**Problem:** Unknown details do not justify contradicting prior evidence; director plans, actual facts and character beliefs can be conflated.

**Accepted fix:** Adopted: authorized time-scoped genesis/refinement with valid/recorded time, completeness and causal provenance; distinguish truth, intentions, beliefs and disclosure. Registered director-authorized offscreen mechanics with checked outcomes; no historical event fabrication.

**Verification gate:** NS01/NS07/NS08/NS09: identical geometry with different prior searches gives different allowed refinements/knowledge; planned death not actual death.

**References:** [NARRATIVE_DIRECTOR_STRESS_TESTS — n03  causal world authorial freedom and character knowledge](NARRATIVE_DIRECTOR_STRESS_TESTS.md#n03--causal-world-authorial-freedom-and-character-knowledge); [IMPLEMENTATION_PLAN — 103 perception](IMPLEMENTATION_PLAN.md#103-perception).

**History:** Imported as OPEN on 2026-12-10; owner approved the repair on 2026-12-10. OPEN → DESIGN_ACCEPTED in the commit containing this update. Normative contract: [engine plan §4.1 / 10.3 / 9.3](IMPLEMENTATION_PLAN.md#41-time-scoped-facts-genesis-and-refinement-n03), [adoption ADR](adr/0001-narrative-execution-and-continuity.md). No implementation or runtime verification recorded.

### N04

**Control ownership and temporal races**

- **Subsystems:** Simulation / Director / Protocol
- **Severity:** Critical for direct control; High for choice-only V1
- **Status:** `DESIGN_ACCEPTED`
- **Implementation / verification evidence:** None recorded.

**Problem:** Action reservations do not fully specify control handoff, stale callbacks, ordering and disconnect behavior.

**Accepted fix:** Adopted: V1 choice context epochs; exclusive scoped control-channel leases before direct gameplay, effect-time fencing and safe handoff. Ordered World tick boundary, cancellation/revocation precedence for uncommitted effects, explicit disconnect/clock policy.

**Verification gate:** NS08/NS09/NS15: exhaustive small race interleavings; no stale controller, duplicate choice or post-revocation effect.

**References:** [NARRATIVE_DIRECTOR_STRESS_TESTS — n04  authority and time are explicit resources](NARRATIVE_DIRECTOR_STRESS_TESTS.md#n04--authority-and-time-are-explicit-resources); [IMPLEMENTATION_PLAN — 92 director controlled policy](IMPLEMENTATION_PLAN.md#92-director-controlled-policy).

**History:** Imported as OPEN on 2026-12-10; owner approved the repair on 2026-12-10. OPEN → DESIGN_ACCEPTED in the commit containing this update. Normative contract: [engine plan §9.2](IMPLEMENTATION_PLAN.md#92-director-controlled-policy), [adoption ADR](adr/0001-narrative-execution-and-continuity.md). No implementation or runtime verification recorded.

### N05

**Durable director decisions and continuation**

- **Subsystems:** Director server / Protocol / Persistence
- **Severity:** Critical
- **Status:** `DESIGN_ACCEPTED`
- **Implementation / verification evidence:** None recorded.

**Problem:** Client command deduplication cannot prevent a crashed LLM director from deciding twice or skipping an input event.

**Accepted fix:** Adopted: durable decision/outbox before dispatch, atomic processed-event cursor accounting, stable command IDs/hashes and outcome reconciliation. Matching save checkpoint with quiesced dispatch or deferred save; fence old continuation.

**Verification gate:** NS12/NS13: fault injection at decision/send/commit/response/cursor boundaries; recover one intended effect and coherent checkpoint.

**References:** [NARRATIVE_DIRECTOR_STRESS_TESTS — n05  durable director continuation](NARRATIVE_DIRECTOR_STRESS_TESTS.md#n05--durable-director-continuation); [IMPLEMENTATION_PLAN — 12 persistence and save games](IMPLEMENTATION_PLAN.md#12-persistence-and-save-games).

**History:** Imported as OPEN on 2026-12-10; owner approved the repair on 2026-12-10. OPEN → DESIGN_ACCEPTED in the commit containing this update. Normative contract: [engine plan §12.1](IMPLEMENTATION_PLAN.md#121-durable-director-decisions-and-matched-checkpoints-n05), [adoption ADR](adr/0001-narrative-execution-and-continuity.md). No implementation or runtime verification recorded.

### N06

**Executable spatial transitions across frames**

- **Subsystems:** Spatial / Simulation / Streaming
- **Severity:** High; Critical before seamless vehicle/portal traversal
- **Status:** `DESIGN_ACCEPTED`
- **Implementation / verification evidence:** None recorded.

**Problem:** A connectedPath or frame hierarchy alone does not guarantee that a moving actor can traverse a transition.

**Accepted fix:** Adopted: typed graph transition descriptors with endpoint frames, capability/mechanic, evidence/time, readiness, pose/velocity/contact and atomic crossing; recheck dynamic state and retain source until transfer. No implicit metric assumptions for portals.

**Verification gate:** NS03/NS04/NS05/NS06: moving/rotating frame oracle, unavailable endpoint and interruption, no lost/duplicated actor.

**References:** [NARRATIVE_DIRECTOR_STRESS_TESTS — n06  spatial topology must support executable transitions](NARRATIVE_DIRECTOR_STRESS_TESTS.md#n06--spatial-topology-must-support-executable-transitions); [IMPLEMENTATION_PLAN — 4 world model and spatial identity](IMPLEMENTATION_PLAN.md#4-world-model-and-spatial-identity).

**History:** Imported as OPEN on 2026-12-10; owner approved the repair on 2026-12-10. OPEN → DESIGN_ACCEPTED in the commit containing this update. Normative contract: [engine plan §4.2](IMPLEMENTATION_PLAN.md#42-executable-cross-frame-transitions-n06), [adoption ADR](adr/0001-narrative-execution-and-continuity.md). No implementation or runtime verification recorded.

### N07

**Multi-focus residency and offscreen simulation**

- **Subsystems:** Streaming / Simulation / Rendering
- **Severity:** High
- **Status:** `DESIGN_ACCEPTED`
- **Implementation / verification evidence:** None recorded.

**Problem:** Multiple cameras, actors and active transitions may conflict with memory limits or lose causal events when unloaded.

**Accepted fix:** Adopted: multi-source demand/lease records, deduplicated resources and bounded priority arbitration. Explicit activity policy independent of mesh residency; permitted degradation/suspension or structured resource failure.

**Verification gate:** NS10/NS11: camera cuts, separated actors, route frontier and cancellation without lost events or resource growth.

**References:** [NARRATIVE_DIRECTOR_STRESS_TESTS — n07  multi focus residency and simulation policy](NARRATIVE_DIRECTOR_STRESS_TESTS.md#n07--multi-focus-residency-and-simulation-policy); [IMPLEMENTATION_PLAN — 13 rendering concurrency and performance](IMPLEMENTATION_PLAN.md#13-rendering-concurrency-and-performance).

**History:** Imported as OPEN on 2026-12-10; owner approved the repair on 2026-12-10. OPEN → DESIGN_ACCEPTED in the commit containing this update. Normative contract: [engine plan §13.4](IMPLEMENTATION_PLAN.md#134-multi-focus-residency-and-simulation-activity-n07), [adoption ADR](adr/0001-narrative-execution-and-continuity.md). No implementation or runtime verification recorded.

### N08

**Bounded narrative negotiation**

- **Subsystems:** Director / Protocol / Semantic
- **Severity:** High
- **Status:** `DESIGN_ACCEPTED`
- **Implementation / verification evidence:** None recorded.

**Problem:** The director may repeatedly propose impossible scenes or confuse dramatic intent with hard implementation requirements.

**Accepted fix:** Adopted: distinguish dramatic goals from hard static/action requests; discover catalog and bounded repair using normalized failure fingerprints, typed result classes, explicit authorization and terminal blocked beat.

**Verification gate:** NS14: unknown operator, no provider, proof, timeout, stale revision and readiness failure classified separately; finite retries.

**References:** [NARRATIVE_DIRECTOR_STRESS_TESTS — n08  bounded narrative negotiation](NARRATIVE_DIRECTOR_STRESS_TESTS.md#n08--bounded-narrative-negotiation); [IMPLEMENTATION_PLAN — 11 director protocol and player interaction](IMPLEMENTATION_PLAN.md#11-director-protocol-and-player-interaction).

**History:** Imported as OPEN on 2026-12-10; owner approved the repair on 2026-12-10. OPEN → DESIGN_ACCEPTED in the commit containing this update. Normative contract: [engine plan §11.3](IMPLEMENTATION_PLAN.md#113-bounded-adaptive-narrative-negotiation-n08), [adoption ADR](adr/0001-narrative-execution-and-continuity.md). No implementation or runtime verification recorded.


## Additional project-wide issues and risks

### P01

**Stale repository guidance**

- **Subsystems:** Engineering / Documentation
- **Severity:** High
- **Status:** `VERIFIED`
- **Implementation / verification evidence:** Documentation-only fix in the commit containing this entry; inspected the updated [AGENTS.md](../AGENTS.md) against the approved architecture and verified its document references and removal of the obsolete semantic instruction. No engine runtime test is required for this documentation discrepancy.

**Problem:** AGENTS.md previously instructed agents to keep semantic RDF facts, contrary to the native graph architecture. Identified in narrative review; confirmed at registry initialization.

**Accepted and applied fix:** Updated AGENTS.md to require the native typed entity/relationship graph, Entity/Constraint/Rule core, common JSON/TypeScript semantic IR and the six approved critical repair contracts. Added mandatory references to the governing plans, stress-test specifications and central issue register, including evidence-based status transitions. Preserved existing engineering, testing, observability and performance requirements. Pending architectural proposals remain unapproved.

**Verification gate:** Passed for documentation scope: the obsolete instruction is absent, the updated guidance matches the adopted architecture, and linked documents exist. Runtime implementation of F03–F06, F10 and F11 is not verified by this change.

**References:** [AGENTS](../AGENTS.md); [NARRATIVE_DIRECTOR_STRESS_TESTS — original finding](NARRATIVE_DIRECTOR_STRESS_TESTS.md#1-purpose-and-baseline); [IMPLEMENTATION_PLAN — semantic layer](IMPLEMENTATION_PLAN.md#5-semantic-layer-rules-and-constraint-resolution); [SEMANTIC_LAYER_PLAN](SEMANTIC_LAYER_PLAN.md).

**History:** Imported as OPEN on 2026-12-10; owner requested correction and documentation fix verified on 2026-12-10. OPEN → VERIFIED (documentation only).

### P02

**Procedural humans and complex motion cost**

- **Subsystems:** Characters / Animation
- **Severity:** Unrated risk
- **Status:** `OPEN`
- **Implementation / verification evidence:** The [character pack](../asset-packs/characters/README.md) and [registry tests](../tests/integration/assets/human.test.ts) cover one articulated adult at three detail levels, including independent physique parameters, fitted clothes and facial deformation. The [Babylon tests](../tests/unit/gallery-rig.test.ts) exercise native playback and resource disposal. The [1.1 gallery measurements](../asset-packs/characters/README.md#visual-review) cover 15 presets. The near model for Rowan uses 37,708 triangles and 2,711,492 buffer bytes. The far model uses 6,900 triangles and 503,260 bytes. Those arm clearance checks cover the bind pose only. The [current palette](../asset-packs/characters/human/README.md) has 61 deforming joints. The [motion benchmark](../asset-packs/animations/README.md#playback-cost-and-reproducibility) measures 118 programs and a mixed 32-actor CPU batch. The [capture index](../asset-packs/animations/previews/storyboards/README.md) includes additional angles, six everyday takes and [nine action takes](../asset-packs/animations/previews/README.md#action-reel).
- **Humanoid species, 2026-12-12:** The [1.2 gallery](../asset-packs/characters/species/README.md#visual-review) covers 36 appearances at three levels. The [clothed three-way blend](../tests/integration/assets/species.test.ts) uses 47,723 / 21,881 / 8,443 triangles and 55 joints. At maximum simultaneous trait growth the near test figure uses 66,235 triangles and 4,773,182 buffer bytes. These are single-character measurements. Large appendages can cross garments and the standing capsule excludes individual appendage contacts. Browser checks cover the gesture, face and LOD controls with software rendering.
- **Equipment, 2026-12-12:** [Open calf sleeves](../asset-packs/wardrobe/gaiters/README.md) built alone and with starter layers at all three LODs on 51 gallery presets. Stonekin at mid formerly rejected the isolated tee: an undressed shoulder triangle intersected three chest triangles. A [measured relief](../asset-packs/characters/human/body/README.md) at the rib edge fixes that source defect. Alpine trail passed 153/153 local compositions with chest and both sleeve index mapping and winding checked. [Independent triangle tests](../tests/integration/assets/equipment-tee.test.ts) cover the first two strips at Stonekin mid and Ash drake and Mira near. Other contacts remain possible below the rim and farther down layered sleeves; admission does not certify whole-garment separation, motion or device timing.

**Problem:** Realistic procedural anatomy and complex motion may be too expensive or insufficiently convincing on target devices.

**Proposed fix / existing mitigation:** Keep procedural motion isolated behind the shared rig interface. Restrict grain, textile weave and fibre shading to near detail. Validate frame times, peak memory and crowd scaling separately before treating the risk as resolved.

**Verification gate:** Measure representative rigs/motions, visual quality and frame/memory budgets on named targets.

**References:** [IMPLEMENTATION_PLAN — 104 characters animation and cameras](IMPLEMENTATION_PLAN.md#104-characters-animation-and-cameras); [IMPLEMENTATION_PLAN — 20 risks open decisions and deferred work](IMPLEMENTATION_PLAN.md#20-risks-open-decisions-and-deferred-work).

**History:** Imported as OPEN on 2026-12-10. On 2026-12-12 an isolated procedural provider and preview were implemented at the owner’s request. The 1.1 arm clearance correction in `a4f428f`, close-up material pass in `99fd9aa` and updated gallery in `23f65a5` provide reproducible desktop comparisons. On 2026-12-12 the extension in `226e1ab` and the benchmark in `c249af0` added a desktop comparison across motion detail and crowd scheduling. On 2026-12-12 the revised greeting and grip reel in `7cb2de2` and camera correction in `62361a8` extended visual checks to partner-local attachments. The 118-score sweep found no measurable gait ankle drift in 2,255 stance pairs, while the normal batch p99 exceeded 16.67 ms on the shared VM. P02 stays OPEN for physical devices, memory and end-to-end render budgets, plus broader review of skin, clothing and object contacts.

### P03

**Mobile resource and thermal limits**

- **Subsystems:** Rendering / Performance
- **Severity:** Unrated risk
- **Status:** `OPEN`
- **Implementation / verification evidence:** [Industrial measurements](../asset-packs/buildings/industrial/verification.md#resource-measurements) cover 36 assets at three detail levels. Individual asset geometry drops from a median 1,149,444 bytes at Near to 349,500 at Far. The sealed physical inventory persists at every level. The desktop render sweep leaves sustained device timing and thermal behaviour unmeasured.

**Problem:** CPU/GPU memory, frame time and thermal constraints may make a requested scene impractical.

**Proposed fix / existing mitigation:** Mandatory Stage 1 G24 adds one shared bounded worker pool (including single-worker progress), worker-local semantic search/expensive verification and optical/fracture preparation, scoped transferable inputs, main-thread activation/upload/disposal budgets, fixed-step bounded simulation, shared compact assets and adaptive quality. CPU/GPU/GC, queue/transfer overhead and thermal limits must be measured; coordinate with N07, N02, F07, F11, P05, P13 and P14. No verified fix.

**Progress.** [G24/GP04](STAGE_1_WORLD_GENERATOR_PLAN.md#entry-and-traversal-timing) also require usable entry time, longest and cumulative blocked time, effective travel speed and route completion. Smooth rendering during a prolonged readiness hold cannot establish success. The [bounded interval recorder](../apps/client/diagnostics/README.md) now checks ordering and computes the wait union to the first safe advance. It does not supply the real mixed journey, device attestation, or physical measurements.

**Worker receipt accounting, 2026-12-12.** The [shared compute transport](../apps/client/compute/README.md) retains the running job's byte charge and slot until synchronous host decoding settles. A [real terrain kernel fixture](../tests/integration/nature/landscape-worker.test.ts) transfers a tile, refuses an overlapping reservation inside its decoder, then serves the neighbor on the same worker path. Closure during decoding discards the obsolete receipt. This is a bounded host accounting check, not a physical-device memory or frame-time measurement.

**Resident player sight credit, 2026-12-12.** A [real restored portal and terrain probe](../tests/integration/perception/player-compute.test.ts) previously held a terrain worker while player sight started a second realm and bypassed the same byte reservation. Player sight now borrows the common credit, refuses a combined over-budget request, discards a stale eye, and recovers after temporary saturation. Closing the observer leaves sibling terrain work live and holds its own loan through the exact token release decoder. Site and other dedicated owners are not covered by this migration.

**Deferred worker admission, 2026-12-12.** The [shared queue](../apps/client/compute/README.md) can defer one heavy factory as metadata until its credit fits, without allocating a transfer or starting another realm. [Real floor and terrain transfers](../tests/integration/generation/shared-compute.test.ts) exercise a held decoder and later full-cap admission, including independent borrower cancellation. [Queue controls](../tests/unit/compute-pool.test.ts) also cover late preparation, competing admissions and reentrant startup. That generic change did not migrate Site or other dedicated deployments.


**Cold bounded terrain restore under shared worker pressure, 2026-12-12.** A [real wooded Player Restore](../tests/integration/nature/terrain-grounded-reversal.test.ts) bypasses fresh relief surveying and previously failed permanently on its first 512 KiB scenery cell while a retired Site still owned the existing 8 MiB encoder reservation. The serial scenery demand now waits on the existing metadata lane. A canceled first viewport dispatches zero jobs; once the exact old packet retires, the new viewport receives the same four typed scenery/contact packets, two visible cells and two independent Havok ray hits as an unpressured cold open. Old Site bytes never transfer. No pool-cap, physics contract or handset measurements changed.

**Initial Standard Site preparation, 2026-12-12.** The [active ordinary viewport](../apps/client/compute/site/README.md#standard-initial-preparation) now defers initial planning and geometry encoding under the same queue as terrain. In a [cold restored World control](../tests/integration/generation/site-shared-compute.test.ts), the former 6,356,430-byte legal geometry reservation plus 2,228,224 bytes held by accepted terrain work exceed the unchanged 8 MiB cap. The Site now delivers the same verified renderer input after the prior decoders settle, without a second realm or user retry. Stale waiting or transferred work and a relabelled result do not publish; independent neighboring terrain still decodes. Walking, later regional flight, historical editions and physical-device gates were outside that initial change.

**Standard spectator frontier, 2026-12-12.** The [active G route](../apps/client/compute/site/README.md#standard-spectator-continuation) now acquires a scoped loan on the same browser queue. The [native overlap regression](../tests/integration/assets/site-frontier-compute.test.ts) reproduces the former second realm starting a 30,974-byte signed packet while terrain is charged (8,581,628 bytes by the previous reservations, over the 8 MiB ceiling). It instead waits, then installs 25 handoff-verified pages on one Worker. A second verified source replaces only the memo. A late compact miss cannot rebind it after flight reverses; the next live demand makes one exact rebind, streams again, and returns to the original verified meshes. Walking, grade, editing and physical-device gates remain outside this migration.

**Mixed landscape progress, 2026-12-12.** The [real common-worker control](../tests/integration/nature/flight-compute-pressure.test.ts) previously classified a 512 KiB upcoming landscape cell as permanently unavailable while one terrain survey and a full Site metadata request owned the reservation order. An installed flight now keeps its prior coverage and waits in one small metadata slot on the same ledger. The original demand resumes after Site without another gesture, reuses 20 current meshes and loads five new cells. A real 8 KiB canopy request uses the same slot. A stale reversal launches no page; an independently relabelled result still refuses the handoff. No new byte ceiling, parallel scheduler, physical-device measurement or broad gate closure is claimed.

**Shared credit across transport epochs, 2026-12-12.** The [mixed worker regression](../tests/integration/nature/flight-compute-pressure.test.ts) holds an actual 30,982-byte Standard Site packet on the host between encode and digest. Previously the last loan ended, a new landscape job dispatched at once, and the live declared reservations totaled 8,912,896 bytes across two ledgers. The unused Worker still terminates immediately, but the retired preparation is now charged to the same 8 MiB ledger until its digest settles; it never transfers. A later fresh World survey or landscape page and a second Standard Site operation wait and then finish in order, without manual retry or ever overlapping physical workers. The new World publishes revision one and renders the 25-page landscape. No actual usage in WASM, GPU or mobile memory is inferred from these logical reservations.

**Single skyline pass on initial draw, 2026-12-12.** The [ordinary cold wooded Standard control](../tests/integration/generation/site-initial-framing.test.ts) previously fit the same orbit twice before first CPU render submission, scanning 407,176 vertices across two full passes. One exact 203,588-vertex pass now supplies the original pose, and a later true resize still refits. The same three Worker receipts, indexed foliage/road, saved World and camera contract remain. In the baseline headless sample the redundant warm scan was about 1 ms; materialization, upload, GPU readiness and physical-device benchmarks are separate.

**No packed arrays for an exhausted Site band, 2026-12-12.** In the [same cold Standard settlement](../tests/integration/generation/site-initial-framing.test.ts), the old first near job copied 4,851,316 bytes to final typed buffers before sending a zero-transfer split. The unchanged conservative face ledger now sends that control reply without the copy. The two fitting bands, direct row and limited single-row continuation match the original stream bytes, ordinals and bounds. A shape-valid removed road still fails whole-recipe verification. The worker still discovers the split by constructing its bounded prefix; this is not a reduction in provider search, a heap claim or a mobile timing measurement.

**One paid wet/wooded fringe, 2026-12-12.** The [held-out signed replay](../tests/integration/nature/flight-wet-rewind.test.ts) alternates two native water/canopy windows on the same Worker as restored Site geometry. The original loop issued 60 tile receipts, including 937,701 bytes of repeated transfers. It now issues 30, with no repeat transfers over the same three round trips. The common residency retains five disabled, independently checked old-only leaves at most (≤512 KiB, measured window union under 3 MiB), without duplicating overlap. Altered indexed data refuses a handoff, optical membership is removed while parked, and a different demand reclaims the old leaves before loading. A cold restored World and camera still read 25 pages. Legacy/soil or over-budget fringes reload normally; no handset timing or collision evidence is inferred.

**Signed window handoff, 2026-12-12.** [Common terrain residency](../apps/client/terrain/generation/README.md) rejects a retired or superseded lease after synchronous native admission, before it can hide the existing window or present the obsolete one. A [terrain worker regression](../tests/integration/nature/landscape-worker.test.ts) holds the prior coverage, disposes five rejected tiles and verifies an untouched seam on the opposite move without changing World state. The [ordinary native-window proof](../tests/integration/assets/site-ordinary-admission.test.ts) then transfers real signed pages into Havok, cancels during a real ray, and confirms the previous body's owner inventory is reverified before releasing the stale pages. A failing restoration reports no native coverage. Separately, [bounded terrain contact residency](../apps/client/terrain/physics/README.md) shares the fixed physical centre cell between actual camera windows in either order. The worker/Havok fixture observes one initial dispatch per cell, identical transferred bytes and native heights, same-body overlap and retirement of the old-only body before replenishment.

**Signed descriptor reuse, 2026-12-12.** [The flight scheduler](../apps/client/terrain/generation/README.md) keeps the address pins of its currently installed window only. Fifteen signed worker-backed windows require 151 SHA-256 requests instead of 375, including a disjoint move and a cold return. Indexed borders, source pins, and lease budgets still agree. Failed and cancelled candidates cannot become the next active descriptor source. No physical-device speed inference is made.

**Ordinary landscape reversal, 2026-12-12.** Returning into the installed centre now withdraws the obsolete shift without imposing its camera bounds or accepting its eventual success or failure. The [live terrain demand regression](../tests/integration/nature/flight-demand.test.ts) holds actual transferred terrain through the turn. Previously a valid obsolete receipt installed an extra window and a forged-owner receipt stopped all extension. Both paths now preserve the previous window and continue to the newest uncovered centre: one unsettled worker, 20 retained Babylon ground meshes and five necessary incoming tiles. This is a workload and readiness check, not a physical-device timing result.

**Signed habitat attribution, 2026-12-12.** The [mixed shore stream](../tests/integration/nature/mixed-flight-habitat.test.ts) checks real adjacent water endpoints/normals and individual Babylon canopy hits through a signed handoff and cold repeat at a different LOD. Previously a worker could relabel all trees with the real retained forest's namespace without changing any geometry, growth or owner coordinates, and the picking API reported a foreign feature. The [shared vegetation binding](../asset-packs/nature/vegetation/README.md) independently pins that namespace before tile allocation; failed incoming attribution leaves the installed shore and forest intact. Historical flight digests remain unchanged. This check is not hydrology, collision or a phone timing result.

**Verification gate:** [Stage 1 G24 mobile performance contract](STAGE_1_WORLD_GENERATOR_PLAN.md#mobile-performance-contract-mandatory): named physical modest smartphone, sustained mixed streaming/generation/vision/damage route, frame/input tail latency, long tasks, measured resource caps and post-warm memory plateau, single-worker progress and fault/backpressure runs. Repeat later milestones with their runtime workloads. No runtime evidence yet.

**Grounded camera reversal, 2026-12-12.** The [ordinary orbit control](../tests/integration/nature/terrain-grounded-reversal.test.ts) now distinguishes an uninstalled demand from a completed public pair. A late eastern scenery receipt used to trigger two redundant scenery deliveries and two fresh Havok contact cooks on an exact west return (9 jobs total); the same motion now stops after 5, with identical active meshes, bodies and independent ray heights. A later genuine east request still uses the shared middle body. A reversal after the ownership swap still needs the old pair's four new verification jobs. No device speed or walking proof is implied.

**References:** [IMPLEMENTATION_PLAN — 13 rendering concurrency and performance](IMPLEMENTATION_PLAN.md#13-rendering-concurrency-and-performance); [IMPLEMENTATION_PLAN — 20 risks open decisions and deferred work](IMPLEMENTATION_PLAN.md#20-risks-open-decisions-and-deferred-work).

**History:** Imported as OPEN on 2026-12-10; no complete approved fix recorded.

### P04

**Untrusted extension execution**

- **Subsystems:** Asset SDK / Security
- **Severity:** Unrated risk
- **Status:** `OPEN`
- **Implementation / verification evidence:** None recorded.

**Problem:** Remote executable asset/mechanic packs can compromise client state, credentials or availability; worker isolation is insufficient.

**Proposed fix / existing mitigation:** Existing mitigation: trusted curated packs initially, validated contracts and resource limits; design separate-origin restricted execution, permissions and watchdogs before unrestricted community packs. No verified sandbox.

**Verification gate:** Threat model and hostile-pack tests; no unauthorized network/storage/World access or unbounded resource consumption.

**References:** [IMPLEMENTATION_PLAN — 75 trust boundary](IMPLEMENTATION_PLAN.md#75-trust-boundary); [IMPLEMENTATION_PLAN — 20 risks open decisions and deferred work](IMPLEMENTATION_PLAN.md#20-risks-open-decisions-and-deferred-work).

**History:** Imported as OPEN on 2026-12-10; no complete approved fix recorded.

### P05

**Telemetry overhead and sensitive data**

- **Subsystems:** Observability / Security / Performance
- **Severity:** Unrated risk
- **Status:** `OPEN`
- **Implementation / verification evidence:** None recorded.

**Problem:** Detailed traces/logs may affect performance or expose player data.

**Proposed fix / existing mitigation:** Bounded metric labels, early level/sampling checks before costly payload construction, hot-loop counter aggregation, bounded buffering/batching, redaction and exporter failure isolation; measure impact under G24. Detailed solver/geometry tracing is opt-in in diagnostic runs, not unrestricted production hot-loop logging. No verified fix.

**Verification gate:** Benchmark telemetry enabled/disabled; inject exporter failure; inspect logs for sensitive data and unbounded labels.

**References:** [IMPLEMENTATION_PLAN — 17 observability](IMPLEMENTATION_PLAN.md#17-observability); [IMPLEMENTATION_PLAN — 20 risks open decisions and deferred work](IMPLEMENTATION_PLAN.md#20-risks-open-decisions-and-deferred-work).

**History:** Imported as OPEN on 2026-12-10; no complete approved fix recorded.

### P06

**Bespoke action and animation composition**

- **Subsystems:** Simulation / Animation / Asset SDK
- **Severity:** Unrated risk
- **Status:** `OPEN`
- **Implementation / verification evidence:** The [motion provider](../asset-packs/animations/README.md) compiles the same public request for 118 [compositions](../asset-packs/animations/catalog/README.md). The [held-out composition](../tests/integration/motion-catalog.test.ts) combines gait, speech, grip and a moving support with a remapped skeleton and reversed layers. The [kinematic regressions](../tests/unit/motion-kinematics.test.ts) cover dependency cycles, unreachable goals, additive limits and competing locks. The [runtime tests](../tests/unit/motion-runtime.test.ts) keep visual cues separate from authoritative effects.

**Problem:** Content may require scene-specific action code instead of composable reusable mechanics.

**Proposed fix / existing mitigation:** Existing mitigation: general scheduler, semantic contact frames, shared mechanics, interrupted-action tests and extension SDK. Related F10, N04, N06.

**Verification gate:** Demonstrate multiple unrelated scenes using the same action primitives and pack contracts without genre-specific core branches.

**References:** [IMPLEMENTATION_PLAN — 9 commands actions events and simulation](IMPLEMENTATION_PLAN.md#9-commands-actions-events-and-simulation); [IMPLEMENTATION_PLAN — 10 interactions perception and cinematic presentation](IMPLEMENTATION_PLAN.md#10-interactions-perception-and-cinematic-presentation); [IMPLEMENTATION_PLAN — 20 risks open decisions and deferred work](IMPLEMENTATION_PLAN.md#20-risks-open-decisions-and-deferred-work).

**History:** Imported as OPEN on 2026-12-10. On 2026-12-12 `1de3aad` corrected a false contact when a following hand was declared before the hand driving its target. `8296a33` preserved stronger pose locks and `0525d12` constrained summed poses. `1fd0378` made observed contact timing replayable and `09e7006` added a skinned grip check. On 2026-12-12 `d2e482f` added a local attachment pivot and checked the deformed hand and lip against a moving mug. `25b3b5f` preserved the shared palm contact while shifting weight. The [paired crossings](../tests/integration/motion-crossings.test.ts) in `743a036` and [light responses](../tests/integration/motion-impacts.test.ts) in `4bd22c5` reuse the same timing and reversible display primitives. P06 stays OPEN for interrupted action integration, surface-level interaction with arbitrary geometry and authoritative outcomes across unrelated scenes.

### P07

**Authoritative entity facts and ECS projection consistency**

- **Subsystems:** World / Semantic / Simulation / Persistence
- **Severity:** High (proposed)
- **Status:** `OPEN`
- **Implementation / verification evidence:** None recorded.

**Problem:** Independently mutable ECS components, relationship edges and semantic properties can disagree about ownership, occupancy, equipment, transforms or other facts. Stale indexes can incorrectly satisfy generation requirements or overwrite newer committed state.

**Proposed fix:** One canonical representation and mutation owner per logical fact; derive revision-consistent indexes and runtime views from authoritative World transactions/events. Separate transient observations, provisional planning and persistent facts; rebuild and validate projections after restore. Preserve F10/F11; no second authoritative store.

**Verification gate:** Compare semantic, ECS and relationship queries against authoritative event replay after create/equip/transfer/destroy, crash/retry and restore; inject stale projections and assert rejection or refresh. E04/E13 in the companion plan.

**References:** [World entity/ECS plan §9](WORLD_ENTITY_ECS_PLAN.md#9-relations-and-context), [§13](WORLD_ENTITY_ECS_PLAN.md#13-authoritative-state-and-persistence); [F11](#f11).

**History:** Added as OPEN on 2026-12-10; proposed contract, implementation and verification pending.

### P08

**Dynamic composition invalidates running mechanics**

- **Subsystems:** Simulation / World / Asset SDK
- **Severity:** High (proposed)
- **Status:** `OPEN`
- **Implementation / verification evidence:** None recorded.

**Problem:** Equipment, components, anatomical parts and type membership can change while actions depend on them. Removing a capability source can leave stale callbacks, contacts and reservations; removing one source may incorrectly remove another valid source.

**Proposed fix:** Track actual source/dependency bindings; validate coupled composition changes atomically, fence invalid effects, apply declared interruption, handoff, replan and cleanup policies. Preserve committed effects. Integrate F01/F12/N04 rather than introducing another action lifecycle.

**Verification gate:** Equip two compatible flight sources; remove each during flight, inject stale callbacks and save/reload. Verify remaining support, actual interruption and cleanup. Also test part replacement and incompatible component dependencies. E03/E09 in the companion plan.

**References:** [World entity/ECS plan §7](WORLD_ENTITY_ECS_PLAN.md#7-dynamic-composition), [§12](WORLD_ENTITY_ECS_PLAN.md#12-systems-and-action-scheduling); [F01](#f01), [F12](#f12), [N04](#n04).

**History:** Added as OPEN on 2026-12-10; proposed contract, implementation and verification pending.

### P09

**Cross-pack spatial interface interoperability**

- **Subsystems:** Asset SDK / Spatial / Generation
- **Severity:** High (proposed)
- **Status:** `DESIGN_ACCEPTED`
- **Implementation / verification evidence:** None recorded.

**Problem:** Two independently authored providers may advertise compatible semantic types yet produce incompatible geometry, port orientation, profiles, clearance, units or contract versions. A road/bridge or door/wall may appear connected while failing physical access. F05 handles joint solving and F12 persistence but neither alone establishes interoperability between independently authored operations.

**Accepted fix:** Shared namespaced versioned typed interface contracts, canonical port/variable ownership, declared compatibility and explicit validated adapters. Reject unsupported bindings, verify actual joint geometry, clearance and executable traversal before the promised readiness level. See B04/B05/B12; preserve F05/F12/N06.

**Verification gate:** Independently authored road/bridge and wall/door fixtures; reject mismatches and invalid adapters, prove valid actual connections, exercise version pins and runtime transitions.

**References:** [Builder architecture §4.2](BUILDER_ARCHITECTURE_PLAN.md#42-prepared-descriptors-and-cross-pack-interoperability), [§12.1](BUILDER_ARCHITECTURE_PLAN.md#121-builder-regression-gates); [F05](#f05), [F12](#f12), [N06](#n06).

**History:** Added as DESIGN_ACCEPTED on 2026-12-10 following owner request to document and address builder risks. Implementation and verification pending.

### P10

**Stale generation cache and incomplete dependency fingerprints**

- **Subsystems:** Generation / Asset SDK / Streaming
- **Severity:** High (proposed)
- **Status:** `DESIGN_ACCEPTED`
- **Implementation / verification evidence:** None recorded.

**Problem:** A cache keyed only by parameters/seed or positive query results can reuse prepared layouts, feasibility evidence or identity-bound parts after a new neighboring object occupies formerly empty space, a context/boundary changes or a pack version changes. Correct F11 commit fencing alone does not make an internally stale artifact correct on a fresh snapshot.

**Accepted fix:** Immutable bounded context/dependency projections, canonical cache keys including all output-affecting inputs and query scope/completeness/negative results, versioned recipes, scoped evidence assumptions and explicit invalidation or no cross-session cache if dependencies cannot be represented. Revalidate cached artifacts with fresh accepted inputs and F11; never cache authority, entity identity or heuristic failure as universal proof. Batch/scalar equivalence and resource disposal required.

**Verification gate:** B09/B10/B11: cache-on/off and cold/warm equivalence, inject newly occupied space and changed context/versions/boundaries, test stale publication, cancellation, batch identity and bounded resources.

**References:** [Builder architecture §3.2](BUILDER_ARCHITECTURE_PLAN.md#32-context-without-global-mutable-access), [§10.2](BUILDER_ARCHITECTURE_PLAN.md#102-correct-cache-keys-and-invalidation); [F07](#f07), [F11](#f11), [F12](#f12).

**History:** Added as DESIGN_ACCEPTED on 2026-12-10 following owner request to document and address builder risks. Implementation and verification pending.

### P11

**Runtime invalidation of deferred feasibility witnesses**

- **Subsystems:** World / Actions / Generation / Director / Persistence
- **Severity:** High (proposed); critical before live guarantees in mutable worlds.
- **Status:** `OPEN`
- **Implementation / verification evidence:** None; architectural thought experiment only.

**Problem:** F06 records conditional witness assumptions and recognizes authorized invalidating actions, but the operational contract across an actual runtime effect, durable obligation state, dependent action readiness and director feedback is not specified sufficiently. Closing a bridge gate can invalidate a previously published route witness; if invalidation is separate from effect commit, a crash can leave an obsolete live guarantee. Blocking all legitimate effects that change conditional goals is also incorrect.

**Proposed fix:** Refine F06 with explicit evidence lifetime/authority, dependency-based invalidation, atomic effect plus invalidation or durable dirty marker under F11, conservative unknown when impact cannot be determined, actual execution-time revalidation and correlated director feedback/reconciliation. Preserve historical facts and independent reservations; protect hard guarantees from unauthorized breach. No new semantic subsystem. Owner approval and detailed implementation contract pending.

**Stage 1 operating contract.** Serve static evidence at its verified revision and scope. On a current query, recheck changed assumptions or return unknown. Check transient inputs at use even if the World revision matches. Durable protected reservations are checked against the proposed joint post-state and survive restore. This gives the static generator a safe answer after the gate closes. The choice of a maintained live obligation protocol and correlated runtime notifications remains open. [Semantic evidence contract](SEMANTIC_LAYER_PLAN.md#111-commitment-scope-and-deferred-obligations-f06) · [Stage 1 G12](STAGE_1_WORLD_GENERATOR_PLAN.md#vitest-cases)

**Verification gate:** E2E-001-H/O — close a crossing before/during/after traversal, race generation, crash at durable boundaries, restore and query; no stale positive live witness, unsafe crossing, lost invalidation or silent release of independent obligations.

**References:** [E2E-001 finding](tests/E2E_001_RIVER_CITY_COURIER.md#p11-runtime-invalidation-of-deferred-witnesses), [F06](#f06), [F10](#f10), [F11](#f11), [N02](#n02), [N05](#n05), [N06](#n06), [P08](#p08).

**History:** Added as OPEN on 2026-12-10 after cross-subsystem thought experiment; no adopted repair or runtime verification claimed.

### P12

**Wrong design, universe or individual can satisfy a named request**

- **Subsystems:** Semantic selection, catalog, asset SDK, World identity and persistence
- **Severity:** High
- **Status:** `DESIGN_ACCEPTED`
- **Implementation / verification evidence:** The [static GLB import probe](STAGE_1_IMPLEMENTATION_STATUS.md#t05-pinned-static-authored-import) checks exact model bytes and independently approved node transforms, including a re-pinned artifact with a shifted part. The [Atlas courier](STAGE_1_IMPLEMENTATION_STATUS.md#t05-atlas-kestrel-courier) now verifies one setting's original resources, catalog eligibility, hard design assignment and approved livery variants. The two-setting B15 matrix and named World binding remain pending.

The [Star Wars pack](../asset-packs/star-wars/README.md) now exercises multiple retained editions of one setting. The shared worker registration exposes both cruiser providers under version 1.1.0 and only Arclight under 1.0.0. The [catalog tests](../tests/integration/assets/arclight-catalog.test.ts) pin the legacy manifest, sealed recipe and actual buffer digest independently. The new [Venator checks](../tests/integration/assets/venator.test.ts) cover the alternative design, including a single prow and two separate upper bridge decks. This is pack-level evidence only.

Edition 1.2.0 adds a named [Invisible Hand](../asset-packs/star-wars/spacecraft/ships/invisible-hand/README.md) subject backed by the repeatable Providence design. The catalog fixtures retain both earlier manifests and verify that opening a different setting cannot link this provider. [Geometry probes](../tests/integration/assets/invisible-hand.test.ts) check both sides of its transverse aperture against collision stock. The [browser fixture](../tests/browser/invisible-hand.spec.ts) exercises all three presets. This provides pack-level identity and representation evidence. Timeline-wide subject uniqueness remains a host responsibility.

Edition 1.3.0 introduces a distinct freighter type and the [Millennium Falcon](../asset-packs/star-wars/spacecraft/ships/millennium-falcon/README.md) as a named YT-1300. The retained 1.2.0 installation has no freighter operation. [Geometry checks](../tests/integration/assets/millennium-falcon.test.ts) measure the fork opening, ring docks and recessed machinery independently of the builder. The [gallery fixture](../tests/browser/millennium-falcon.spec.ts) exercises both receiver shapes through the worker. World binding and cross-timeline identity retain the scope above.

The [Death Star](../asset-packs/star-wars/spacecraft/stations/death-star/README.md) adds a separate battle station type in edition 1.4.0. The [registry probes](../tests/integration/assets/arclight-catalog.test.ts) reject cross-type selection and retain the 1.3.0 ship recipes and buffers. The [station fixtures](../tests/integration/assets/death-star.test.ts) check dish travel on complete and incomplete shells. This extends the pack evidence without changing P12 status.

Edition 1.5.0 places the repeatable LAAT/i design under the setting’s `star-wars:Gunship` type. The registry rejects a cruiser request pinned to its operation. A fresh worker can restore the 1.4.0 battle station, the 1.3.0 freighter and the three earlier cruiser designs from their retained editions. [LAAT/i builder](../asset-packs/star-wars/spacecraft/ships/laat/README.md) · [Catalog and restore fixtures](../tests/integration/assets/arclight-catalog.test.ts)

Edition 1.6.0 adds the [Munificent frigate](../asset-packs/star-wars/spacecraft/ships/munificent/README.md) and retains the 1.5.0 gunship operation for replay. The [frigate probes](../tests/integration/assets/munificent.test.ts) resolve individual parts through indexed surface ranges, including the five emitters that share a single draw. The model library groups a shared draw under its common ancestor and retains its per-range slot and part IDs. Actor perception, gameplay interactions and on-device performance still need their own evidence.

Edition 1.7.0 adds the [Imperial Star Destroyer](../asset-packs/star-wars/spacecraft/ships/star-destroyer/README.md) under the existing cruiser type. The [registry probes](../tests/integration/assets/arclight-catalog.test.ts) cover all 28 retained recipes from 1.0.0 through 1.6.0. The [ship probes](../tests/integration/assets/star-destroyer.test.ts) distinguish all seven drive assemblies and the hangar shutters at each level. Their CPU intersections and contact tests do not measure mobile performance or prove complete character perception.

The [Vehicles pack](../asset-packs/vehicles/README.md) contributes one unscoped type and repeatable road-car design. Its 28 gallery examples are parameter assignments without separate design or subject identities. The [vehicle registry probes](../tests/integration/assets/automobile.test.ts) check discovery in an unrelated setting, pin admission, detached replay, tyre supports and first surface hits at each LOD. This covers generic vehicle selection without closing the named-subject gate.

The [rail provider](../asset-packs/vehicles/trains/README.md) has a separate pinned namespace and one repeatable design. [Six fixture cases](../tests/integration/assets/train.test.ts) exercise admission, placement, endpoint budgets, [optical picks](../tests/integration/assets/train-optics.test.ts) and [batching](../tests/integration/assets/train-gallery.test.ts). The residency unit is one car. Consumers must retain the common train frame and stage complete sequences before publication. The gallery submits merged material buffers with instance-specific surface ranges. The SDK has no gallery instance stream for these cars. Runtime traffic, vertical curves, navigation through saloons, full observer-relative recognition and phone GPU costs remain unverified.

The [Arclight catalog cases](../tests/integration/assets/arclight-catalog.test.ts) load the procedural cruiser alongside Atlas. The Star Wars scope resolves its design alias and linked operation. The Atlas scope rejects the same qualified design, and a separately hashed manifest with the original version and operation IDs remains discoverable with its executable entry unlinked.

**Problem.** A generic freighter can score highly for “Millennium Falcon” despite using the wrong hull. Importing another setting can enable its rules in a Star Wars scene. Repeated requests in different chunks can create copies of the same named individual, while treating an entire Venator class as a singleton prevents a fleet.

**Accepted direction.** Scope eligible rules and provider exports by selected setting/continuity and edition. Select exact authored designs through hard family/realization constraints. Validate the pinned model or constrained recipe and stable parts. Distinguish repeatable design from a persistent named subject. Resolve permitted neutral content and explicit crossovers through the same solver. Commit unique subject bindings, actual variants and pins via World. Manifest field spelling and storage layout remain subject to the first independent pack fixtures.

**Verification gate.** B15 with two colliding setting packs, generic and named queries, repeated class instances, sole persistent subject, two competing genesis commands, locked geometry, missing resource, explicit crossover, LOD, cold revisit and pinned restore. Verify rule-derived background roles as well as explicitly named roles. The rendered silhouette, measured dimensions and stable port transforms must agree with the curated fixture.

**References.** [ADR 0002](adr/0002-setting-content-and-first-generator.md) · [Semantic selection](SEMANTIC_LAYER_PLAN.md#521-resolving-a-setting-design-and-named-subject) · [Builder realization](BUILDER_ARCHITECTURE_PLAN.md#43-authored-designs-and-permitted-variation) · [Stage 1 G05/G11/G15](STAGE_1_WORLD_GENERATOR_PLAN.md#vitest-cases) · [F01](#f01) · [F03](#f03) · [F12](#f12) · [P10](#p10)

**History.** Added on 2026-12-10 following the owner's requirement for recognizable authored objects and independent setting packs. Design acceptance records the product requirement and its integration with the approved architecture.

### P13

**Fractured geometry, structural support and durable state may diverge**

- **Subsystems:** Asset SDK / World / Physics / Navigation / Streaming / Persistence
- **Severity:** High (proposed; before structural destruction is exposed)
- **Status:** `OPEN`
- **Implementation / verification evidence:** The [bounded SDK fracture preparation](../packages/asset-runtime/README.md#flat-fracture-preparation) has local D02 wear and D03 connectivity controls over real chair/table recipes and a separate graph oracle. The [joinery projection](../packages/asset-runtime/README.md#verified-joinery-views) verifies existing buried triangular caps and a finite local aperture in independently rebuilt opaque stock. An [opt-in wear issuer and reader](../apps/client/assets/committed/README.md#opt-in-retained-joinery-wear) publish only monotonic sparse wear through F11 and restore the original pinned joinery. Live authorized damage, newly cut cap geometry, rigid-body/optical handoff and pending/settled split persistence remain open.

**Gallery-only follow-up (2026-12-14):** The transient [fracture viewer](../packages/asset-runtime/damage/README.md) now detects support lost from a previously connected, unmarked fitting. A regression deliberately removes the outer Venator drive's attachment metadata, then cuts its neck at all three LODs: the detached bell leaves the original picking geometry and the opposing drive stays in place. A decoration may follow a surviving seam but cannot weld the principal body back together. This does not satisfy the World persistence, physics or optical handoff gates above.

**Gallery play-test regressions (2026-12-14):** Invisible Hand's waist now uses a continuous equipment section without erasing the real transverse hangar; bridge glazing follows its detached owner. Munificent's raised fin surfaces and cut lining follow the moving cap. The Lucrehulk Core Ship detaches with its fittings when the measured berth circuit is severed; already undocked poses do not acquire a spurious tie. Further texture and whole-inventory coverage remain separate. These are transient preview checks, not durable World fracture verification.

**Furnished Levels regression (2026-12-14):** The [shared fixture release](../tests/integration/assets/level-fixtures.test.ts) separates furniture by assembly occurrence, then asks whether the surviving mesh still bears on verified local supports. Shallow marks retain the chair; a severed Archives back and a different Venator briefing seat release without opening the floor or moving neighbors. Repeated desk cuts carry thin indicators with their host, but indicators never transmit load. A rotated chair in the assembled Jedi Temple lands at its actual upper floor, not world zero. Supported authored Star Wars furnishings are verified in Gallery only; arbitrary loose World actors, wall or ceiling fixtures, and persistent physics are outside this proof.

**Models receiver regression (2026-12-14):** A free surviving transform could drift and pitch a whole vehicle through the visible inspection floor after a downward contact. [Flight floor contact](../apps/client/gallery/range/README.md#floor-contact-in-flight) now uses the fixed receiver datum and a revision-local indexed support survey. [Vehicle regression](../tests/integration/assets/vehicle-fracture.test.ts) and [release checks](../tests/unit/gallery-floor.test.ts) cover repeated impacts, lost supports, moving sections and absent receivers. Gallery-only; World status unchanged.

**Problem:** A global damage scalar or visual-only mesh swap can lose locality, leave old colliders and invalid capabilities, duplicate fragment ownership across chunks, or resurrect intact geometry on restore. A supported roof can be mistaken for detached or vice versa; lazy interior generation may ignore a committed collapse.

**Proposed fix:** Explicit fracture policy and pinned recipes for applicable breakable builders, local bond wear and canonical graph connectivity/support; bounded detached groups realized by the existing physics adapter; atomic durable fracture results and fenced runtime readiness; actual semantic, navigation and deferred-witness invalidation; stable identity, lazy detail, explicit offscreen fidelity and safe-point restore. Stage 1 requires preparation for applicable breakable builders and representative execution; advanced runtime behavior remains later. See the [Destruction Plan](DESTRUCTION_PLAN.md).

**Crash recovery.** [D07](DESTRUCTION_PLAN.md#71-recovery-between-split-and-settlement) and PHY04 cover a committed split before any safe save. Persist pending groups with post-impulse motion, then settle once. G22 tests failed activation, interrupted flight and settlement writes.

**Verification gate:** D01–D10, particularly cross-chunk collapse with cold interiors, moving-frame detachment, actual clearance, idempotent effect and restore without resurrection. Cross-check existing [F12](#f12), [P07](#p07), [P08](#p08), [P11](#p11), [N06](#n06) and [N07](#n07); do not treat this proposal as resolution of those issues.

**History:** Added OPEN on 2026-12-10 during the owner-requested destruction design. Exact implementation and support/fidelity limits require approval and executable evidence.

### P14

**Optical visibility, incomplete scene coverage and observer recognition**

- **Subsystems:** Perception / Asset SDK / Physics / Streaming / Director
- **Severity:** High (proposed), before character vision drives narrative
- **Status:** `OPEN`
- **Implementation / verification evidence:** The [worker receiver](../apps/client/perception/worker/README.md) independently checks the exact indexed facet, authorized terminal slot, covered prefix and measured distance of positive hits. A [real cold passage](../tests/integration/perception/worker-optical-rays.test.ts) distinguishes its genuine wall from a changed distance, absent or unrelated facet and a stale epoch. A reported clear ray also requires continuous host-certified coverage: forged clear receipts through a 0.5 mm residency gap remain unknown in both directions while the covered ray is preserved. This does not verify general closest-hit, absence of occluding geometry, transmission or recognition behavior.

**Problem:** Coarse colliders can cover window openings, glass can transmit light while colliding, and missing intervening chunks can appear empty. A ray hit does not establish recognition or permit hidden semantic facts to leak. Dynamic occlusion may change without a durable World revision change.

**Proposed fix:** Stable semantic surface attribution, validated optical geometry/proxies and coverage, bounded sample rays, coherent tick snapshots, explicit uncertainty and filtered observer-specific recognition. Reuse N03 knowledge, N07 residency, F11 authority, F12 part identity, P11 freshness and P13 fracture updates. Keep reference and worker query backends interchangeable.

**Verification gate:** V01–V13: actual optical geometry, partial/self occlusion, unknown chunk coverage, knowledge filtering, stale moving blockers, worker parity and scripted director reaction.

**References:** [Semantic vision plan](SEMANTIC_VISION_PLAN.md) · [N03](#n03) · [N07](#n07) · [F12](#f12) · [P07](#p07) · [P11](#p11) · [P13](#p13).

**History:** Added OPEN on 2026-12-10; owner review, implementation and measured validation pending.

<a id="p15"></a>

### P15 — Presentation isolation, stale projections and preview authority

- **Subsystems:** GUI, World, director protocol, renderer, Asset SDK, security. **Severity:** High (proposed). **Status:** OPEN.
- **Failure:** a cosmetic package hides required controls, binds arbitrary commands or sees private actor facts; preview reparents a live actor or changes equipment/animation; a stale view submits an action after ownership/control changed. A visually correct menu can corrupt World or disclose unrevealed narrative state. Related P03/P04/P05, F11, N03/N04 remain independently applicable.
- **Proposed mitigation:** scoped immutable projections, allowlisted data-only themes, trusted widget actions through the existing validated command gateway, current revision/control epochs, neutral system recovery, isolated Babylon preview leases and actual permission boundaries for Studio. No World mutation from cosmetics/preview. See [GUI architecture](GUI_PLAN.md#5-architecture-state-and-director-integration), [preview](GUI_PLAN.md#72-preview-rendering-babylon-bridge) and [trust](GUI_PLAN.md#10-trust-community-customization-and-fault-isolation).
- **Verification:** UI02/UI03/UI05/UI06/UI07 at M3, UI08/UI09 for real character and cinematic authority. Prove journal hash unchanged by preview/theme, reject stale/hostile actions, do not expose undisclosed data, dispose resources. Keep OPEN until verified at declared scope.

**2026-12-11 · Limited player evidence.** The [player route and flight checks](../tests/browser/free-flight.spec.ts) cover a retired launch, one World revision and worker across camera changes, same-document navigation and exit to the original view. Preloading lazy Babylon dependencies prevents Vite from restarting the document on first use. [Camera tests](../tests/unit/flight-view.test.ts) exercise handoff and teardown. These checks do not establish journal hash equivalence under third-party themes, disclosure policy or actor authority.

**2026-12-11 · Model library evidence.** The [isolated gallery](../apps/client/gallery/README.md) accepts installed preview modules and schema-checked control values. [Browser tests](../tests/browser/model-library.spec.ts) cover deferred worker and scene ownership, settings rejection and returning to the catalog. [Contract tests](../tests/unit/model-library.test.ts) exercise independent pack failure and invalid geometry. P15 remains OPEN for privileged operations, journal equivalence, disclosure and actor authority.

**2026-12-11 · Prompt authority evidence.** [Fresh world review](../tests/browser/world-prompt.spec.ts) isolates proposed intent until approval and rejects late responses. [Builder prompts](../tests/browser/model-prompt.spec.ts) exercise cancellation, invalid settings and one-step undo in the isolated viewer. The [local host test](../tests/integration/generation/director-translation/vite-host.test.ts) checks operator key isolation in dev and preview. P15 stays OPEN for deployed access control and wider presentation guarantees.

<a id="p16"></a>
### P16 — Surface material semantics, design cohesion and resource isolation

**Subsystems:** Semantic, Asset SDK, rendering, World and persistence. **Severity:** High (proposed). **Status:** OPEN.

**Failure mode:** A geometry builder can return an undifferentiated material or locally random palette, making a room inconsistent, an individual exception impossible, or a recolored shared material affect unrelated instances. A visual metal/paint shader can be mistaken for physical construction or optical truth. Unbounded shader variants and textures can break mobile streaming and stable reload.

**Proposed fix:** [Materials Plan](MATERIALS_PLAN.md) defines stable per-part surface slots, separate construction and treatment, reusable material/texture providers, scoped shared design sets and typed exceptions, validated native Babylon graphs, event-backed updates and resource budgets. Reuses F01/F02/F04/F05/F11/F12, P03/P10/P13/P14 rather than duplicating their contracts.

**Verification gate:** MAT01–MAT08 through Stage 1 G17/G18/G24, actual browser material binding, visual review, persistence, independent provider interoperability, negative and physical mobile tests. The complete gates remain open.

**Residential evidence, 2026-12-12.** A residential inventory within 8,192 construction records could exceed the ordinary 1 MiB authoring limit during sealing or worker capture. The [prepared assembly boundary](../packages/asset-sdk/README.md#prepared-assembly-size) now budgets that envelope separately. [Cold registry replay](../tests/integration/assets/apartment.test.ts) covers an occupied block, a tall exterior and an oversized interior rejection. The authoring gateway and World transaction limits still apply independently. Large occupied towers need multipart admission with stable contact, slot and port ownership before a single request can publish all floors. The [viewer measurements](../asset-packs/buildings/apartments/README.md#representation-cost) only establish geometry costs. Physical mobile verification remains outstanding.

**Committed view attribution, 2026-12-12.** Request correlation alone accepted a worker reply with unchanged geometry and recipe digest but a different appearance on a retained slot. The [receiving-side check](../apps/client/world/world-asset-view.ts) now compares actual rendered bindings and required LOD coverage against the World-owned construction. The [independent pack test](../tests/integration/generation/furnishing-evidence.test.ts) covers live publication, near/far recovery, metadata-only substitution and unchanged World state. This is partial T05g/MAT evidence, not a physical collider proof or mobile acceptance.

**Independent static appearances, 2026-12-12.** The [linked manifest palette](../packages/asset-runtime/README.md) supplies exact installed static PBR factors to the ordinary furnishing display without editing the central swatches. [World and Babylon tests](../tests/integration/generation/furnishing-appearance-pack.test.ts) commit separate builder and pigment packs, display live and restored representations, and refuse wrong, missing, duplicate and malformed material data without changing the saved World. This does not certify textures, pixels, optical truth or mobile performance.

**Stable inspection slots across visual detail, 2026-12-12.** The [reference inspection lease](../apps/client/world/README.md) now retains a visible slot even when a distant mesh still includes its parent part and all ports. [Cold World and native material checks](../tests/integration/generation/furnishing-lod-slots.test.ts) preserve the old lease when one real indexed insert is omitted and allow a retessellated replacement that retains it. This does not revise the global SDK contract for lightweight visual output or native simulation.

**Physical local light boundary, 2026-12-13.** Current Streetscape
diffusers are visible opaque stock, and their optional mounting points
are inside the chambers. [Independent indexed reads](../tests/integration/assets/site-street-light-boundary.test.ts)
on both detail tiers of recovered World fixtures find obstruction at the
actual mount, not an emitted source. A short exterior candidate does not
grant transport, photometric behavior or World state. The linked provider
rejects an added photometric record even under a renewed recipe digest.
A new versioned source, verification and bounded resident consumer are
still required; the earlier appearance tests do not establish them.

### P17

**Release checks may accept missing evidence or rewrite visual references**

- **Subsystems:** Testing / CI / Stage 1 release
- **Severity:** High (proposed)
- **Status:** `OPEN`
- **Failure mode:** Catalog and vision both use V02. A runner keyed only by ID can mark an untested suite green. The earlier aggregate command also included a visual baseline update among its preceding scripts and omitted explicit material assertions. A new screenshot or an older phone profile can then appear to satisfy a test it never passed.
- **Planned correction:** Use suite-qualified assertion keys, non-mutating aggregate verification and exact candidate/lock/fixture/profile evidence. Scope baseline approval to one explicitly reviewed case. [Testing manifest](TESTING_PLAN.md#9-subsystem-coverage-and-executable-scenarios) · [Stage 1 release command](STAGE_1_WORLD_GENERATOR_PLAN.md#9-implementation-order)
- **Verification gate:** Run two distinct V02 cases, remove one required MAT assertion, substitute an older G24 report and enable visual-update mode in separate trials. Each defective aggregate must fail and leave baseline bytes unchanged. Verify a complete positive candidate separately. No runner or runtime evidence exists yet.
- **History:** Registered during the 2026-12-10 Stage 1 review of `d12244e` through `f514214`.

### P18

**Missing or inconsistent collider/body recipes and physics readiness**

- **Subsystems:** Asset SDK / Physics / Streaming / Testing
- **Severity:** High (proposed)
- **Status:** `OPEN`
- **Failure mode:** A render mesh may have no physical body; automatic bounding proxies can seal doors, fill caves or incorrectly block optical rays. Missing or duplicated bodies across chunks or fracture can invalidate a supported route, while unbounded activation can stall mobile frames.
- **Planned correction:** Builder-owned explicit collision/body policy and versioned descriptors, shared Physics V2/Havok adapter, T05p before dependent work, filtered physical queries, independent optical/physical coverage and bounded leases. [Physics plan](PHYSICS_PLAN.md).
- **Verification gate:** PHY01–PHY05, including actual body/sweep/filter probes, sealed-aperture negative control, missing coverage, cross-chunk and damage replacement, restore and physical-device timing. No runtime evidence yet.
- **History:** Registered in the 2026-12-10 physics foundation review; related risks P03/P05/P13/P14 remain open or retain their existing status.

The [finite floor fixture](STAGE_1_IMPLEMENTATION_STATUS.md#t05-measured-static-placement-and-support) checks actual reference triangles for placement contact and penetration. Havok collision readiness, load and filtered runtime probes remain open.

**Static primitive placement, 2026-12-12.** The [placement probe](../packages/generation/spatial/primitive-placement.ts) separately checks collider geometry in the authorized frame. An independently installed provider could previously publish a sealed foot collider 35 mm below the floor while its visual triangles and support ports still passed. The [real worker/World regression](../tests/integration/generation/furnishing-evidence.test.ts) retains unchanged visual bytes, rejects the solid without a write, and restores the valid sibling.

**Same-owner load-bearing point, 2026-12-12.** The [common static probe](../packages/generation/spatial/README.md) now measures the declared floor point against both the actual underside and a solid owned by its part. [Independent seat and table cases](../tests/integration/generation/furnishing-solid-support.test.ts) refuse unchanged render stock with one raised or sideways solid, restore the supported pair exactly and deny new display readiness for the original unsupported archive without rewriting it. This is static geometry, not a native load test.

**Functional solid backing, 2026-12-12.** Independent [tabletop and seated pose witnesses](../asset-packs/interior/layout/README.md) require the named visible plane and the owning part's actual analytic solid, without changing ordinary visual-only probes. [The two-provider World test](../tests/integration/generation/furnishing-solid-support.test.ts) refuses raised/lowered slab stock and an old unsupported display, distinguishes unknown backing and keeps a separate supported patch eligible. This proves sampled static interfaces, not arbitrary 3D assembly or load capacity.

### P19

**Equivalent units change admission and command identity**

- **Subsystems** — Contracts, spatial layout, GUI and persistence
- **Severity** — High (proposed)
- **Status** — `IN_PROGRESS`
- **Failure mode** — The same physical scope can cross an authority bound or produce conflicting command hashes after binary floating-point scale conversion. See the [original module probes](#stage-1-contract-review).
- **Planned correction** — Use one [versioned unit policy](SPATIAL_LAYOUT_PLAN.md#canonical-input-units) for requests, grants and historical comparisons. Convert decimal SI scales before checking bounds, keep explicit grids separate from continuous fields and hash canonical values.
- **Verification gate** — G01/G06, GP02 and SL01 require equivalent bounds and identical unchanged sketches through JSON, typed authoring and forms. Include the just-outside negative control, off-grid case and historical retry. Cross-check [F11](#f11).
- **Evidence** — The [public gateway tests](../tests/unit/normalize.test.ts) verify equal IR and hashes for metres, centimetres and millimetres at the exact authority boundary. They also check true excess, raw rounded-away excess and fractional field indices. The production form round trip and historical policy selection remain open.
- **History** — Registered OPEN on 2026-12-11. Transitioned to IN_PROGRESS after implementing and testing the exact decimal gateway policy.

### P20

**Paired measured provider choices, 2026-12-13.** [An optional typed assessor](../asset-packs/settlement/specialists/site/README.md#measured-pairs-in-one-survey) measures two independently selected actual bodies in the same survey frame. [Ordinary World checks](../tests/integration/generation/site-paired-measurements.test.ts) reject the first locally feasible supplier only after native and opaque clearance fails, then cold-replay the verified substitute without altering exact points, facings or scoped finishes. Readdressing the peer, missing evidence and exhausted work cannot publish a partial batch. The same tests now also derive an exact measured pair and a transitive lighting role through two separately pinned rules. An activation constraint's identity is not its first bound body; the reader checks both or refuses a physically valid substitute with forged provenance. This is a local genesis witness, not a general attachment or release gate.

**Disjoint signed birth replay, 2026-12-13.** The [optional pin-owned 1.8 reader](../asset-packs/settlement/specialists/site/CORE_SOURCE_CONTRACT.md#executable-safeguards) retains several independent directly authored local scopes without an extra manifest slot or planner. [One ordinary mixed World](../tests/integration/generation/site-signed-source.test.ts) cold-reads native apartments and a shop with distinct bounds, finishes and exact floor counts against the shared signed road/district account. Physically valid scope exchange/omission cannot reuse the original signed command. Overlapping/conditional grants, remote authoring, occupied signed revision and release/default activation are not implied. Exact Standard and 1.7 controls are unchanged.

**Bounded provider projection, 2026-12-13.** The ordinary Site and circulation adapters share a metadata projector that respects hard fit and exact designs before forming provider tuples, with independent inspection and candidate budgets. [Standard gateway and cold recovery checks](../tests/integration/generation/site-provider-projection.test.ts) use native building stock after 70 ineligible alternatives. A conflicting pin and an over-cap candidate domain leave the journal unchanged. This opens a larger trusted Site installation, not arbitrary catalog composition, metropolitan scale or mobile readiness.

**Transitive floor provider installation, 2026-12-12.** The [ordinary floor host](../apps/client/player/capabilities/floor-installation.ts) discovers current suppliers through their exact pinned dependency ancestry, including retained intermediates. [World checks](../tests/integration/generation/floor-dependency-discovery.test.ts) assemble two separately registered seat types with actual measured geometry, cold-rebuild the same bindings and refuse name-compatible wrong or missing dependency bytes. Cross-domain installation and release gates remain open.

**Pinned native floor reads, 2026-12-13.** [One scoped Site observation](../asset-packs/settlement/specialists/site/README.md#observing-one-retained-native-floor) joins exact retained owner, pose, recipe and complete near/far bearing to a separately installed Asset SDK recipient. [Held-out World regressions](../tests/integration/generation/site-placed-floor-read.test.ts) derive two physically measured chair placements from real Levels and Buildings floors, reissue the identical dependency cold, and distinguish missing detached native contact from the optimistic envelope. The generic read seam has no write grant. Shared inter-host authority, occupancy and complete release evidence remain open.

**Consume a read at the existing F11 barrier, 2026-12-13.** [An independent binding check](../packages/generation/spatial/placed-floor-support.ts) measures one real SDK receiver using an issued immutable floor in an already authorized proposal. The [World cases](../tests/integration/generation/site-placed-floor-read.test.ts) preserve the donor, refuse wrong support, an illicit relationship and a retired writer with no prefix, and cold-rebuild actual contacts. Native Site append and independent SDK publication remain separately authorized: with the native grant, a Bookcase's published directed use cold-reopens, while the SDK-only offer is still Unsupported. No change to public host dispatch, current locks or release acceptance.

**Authenticated prior publication read, 2026-12-13.** [Shared World custody](../packages/world/history/README.md) recovers the exact protocol-admitted before/after root snapshot as a read-only projection, including interleaved receipt-only commands. Cold Sidewalk Fixtures rereads its actual retained signed bearings through this path instead of reconstructing a specialist-local writer. The original Site dependency can now be read before its later native edge without ignoring any fact in the full recovered room. This is a prerequisite for a joined SDK recipient, not its authorization, clearance or external relationship replay.

**Measure occupied floor clearance, 2026-12-13.** [Bounded native Site readback](../asset-packs/settlement/specialists/site/floor-clearance.ts) checks complete nearby geometry, not a nominal aisle width. Independently installed Levels and Buildings rooms admit full-height narrow aisles; widening the same aisle into the retained native chair fails by its actual attributed surface. The same clear scope reopens on an authenticated prefix, while an unverified independent body makes the complete occupied frame unresolved. A shared joined-recipient writer still needs an explicit relationship and independently authenticated external recipe/occupancy; this read grants neither.

**Transfer bounded floor-use evidence, 2026-12-13.** [Live scoped preparation](../packages/generation/spatial/placed-floor-support.ts) carries an independently measured body and standing aisle across two real SDK job periods while the exact World remains current. An authorized F11 rehearsal accepts the small body, rejects the wider real chair that fit the original broader bearing, and rejects a copied shape without genuine clearance, unproved historical custody and a retired writer. Binding and snapshot history preserve the same donor. A production joined edge still requires the receiver's exact opted-in authoring authority and positively verified cold relation; no such writer or new durable proof record is added here.

**Joined recipient on one retained room, 2026-12-13.** [One exact opt-in deployment](../apps/client/composition/site/README.md#a-joined-native-workroom-recipient) accepts a real independently owned SDK Chair on either measured native Levels or Buildings floors and publishes the new binding and directed service in the same World. It preserves the old donor and atomically refuses a physically undersized body. Cold opens the authenticated original source, re-admits the exact request, verifies both actual providers again and rejects a changed persisted endpoint. This is an explicit bounded composition, not a blanket cross-host writer, Standard promotion or the normal Player Continue/render path.

**Independent bounded construction choices, 2026-12-12.** The [catalog provider symbol](../packages/contracts/catalogue/README.md) can advertise exact finite inputs for a selected output. The [ordinary furnishing solver](../asset-packs/interior/specialists/furnishing/README.md) now sends direct and member-scoped finish choices to two independently pinned builders, checks actual prepared values, and rebuilds the same walnut-bound triangles on cold recovery. Unadvertised or out-of-domain values remain unresolved without opening jobs. The old stock manifests and existing fixed-schema providers are unchanged. This establishes finite finish projection for the current floor contract, not arbitrary declarative builder parameters across all domains.

**Coplanar typed contact, 2026-12-12.** The installed [seat and work interface](../asset-packs/interior/layout/README.md) accepts an independent supplier's exact plane-local patch without requiring an artificial height. [Actual two-supplier samples](../tests/integration/generation/furnishing-solid-support.test.ts) require the same indexed triangles and a finite solid behind each contact, both at publication and after recovery. Above- or below-plane domains still refuse publication; zero-thickness boxes remain invalid. This does not certify loads or arbitrary three-dimensional joins.

**Independent activity composition, 2026-12-12.** The [under-specified trade test](../tests/integration/settlement/site-activity-composition.test.ts) sends no named stock to the ordinary World gateway. A linked policy and contact derive a retail premises and a freight service from independent Buildings and Vehicles providers. The open survey admits a Boxcar; a physically restricted berth exhausts that attempt and the existing search publishes a Lorry instead. Both exact outputs feed the Babylon upload path after cold readback. The original shipped catalog and executable providers do not change. `site:servedBy` here certifies service proximity and independently measured support, not cargo transfer. A reusable alignment proof for compatible typed building and vehicle transfer ports remains open.

**Measured road seat work on the shared Worker, 2026-12-12.** An [optional typed task](../apps/client/compute/road-seats/README.md) runs bounded support-seat measurements over detached indexed views and returns only candidate scalars. [Tests](../tests/integration/spatial/reviewed-road-crossing.test.ts) compare real Worker and direct output, and refuse forged or stale replies. The World verifier stays independent; ordinary player wiring and device performance remain separate.

**Reviewed crossing authoring in Composer, 2026-12-12.** [Signed road survey](../apps/client/player/README.md#build-or-inspect-one-signed-upper-crossing) can build one measured upper span after explicit review on a fresh editable World. The [Chromium case](../tests/browser/road-crossing-authoring.spec.ts) draws the survey, applies and saves revision two, opens it with Continue, and checks that a terminal refusal leaves the original World saveable without new stock. This does not add ramps, pedestrian or vehicle traversal, or autonomous metropolitan composition.

**Committed upper crossings in Continue, 2026-12-12.** The ordinary Site scene shows a [verified optical overlay](../apps/client/rendering/site/transport/README.md) only after exact inherited stock readback. The [Chromium case](../tests/browser/road-outlet-review.spec.ts) picks a published span and refuses a missing bearing without changing the saved slot. This does not grant physics, walking, road attachment or an ordinary crossing writer.

**Furnishing provider traversal, 2026-12-12.** The [ordinary floor host](../asset-packs/interior/specialists/furnishing/README.md#extension-and-feedback) uses the existing spread policy rather than exhausting later roles for each early provider. In the [two-supplier World test](../tests/integration/generation/furnishing-provider-spread.test.ts), measured tall seats failed both of the former ordered choices under a low ceiling. The same two-trial allowance now reaches the independently pinned low seats; one trial still refuses without publishing, and the original successful archive hash stays unchanged. This keeps the same bounded search and does not prove every remaining assignment infeasible.

**Resume budgeted provider choices, 2026-12-12.** The [shared planner](../packages/generation/planning/README.md) redistributes unused trials to suspended alternatives without retrying a tuple. Two [ordinary installed worlds](../tests/integration/generation/shared-branch-budget.test.ts) now find viable mixed footprints within the original cumulative limit; a genuinely exhausted search stays unresolved and writes no events.

**Automatic reviewed road outlets, 2026-12-12.** Composer now [checks a bounded set of signed outlets](../apps/client/player/README.md#build-or-inspect-one-signed-upper-crossing) when no exact one is pinned. The [Chromium case](../tests/browser/road-crossing-authoring.spec.ts) rejects a west pin, chooses north in Auto, restores the exact owner and does not change the checkpoint on unresolved physical input. The existing Site worker pool runs footing trials; the choice is not a global feasibility certificate.

**Measured approaches to an upper road, 2026-12-12.** The [transport verifier](../asset-packs/settlement/transport/README.md) connects retained literal road and landing geometry to a verified ramp and deck. [Independent tests](../tests/integration/spatial/literal-approach.test.ts) exercise two grades, real supports, lost native contact, and a forbidden return. The new elevated approach is not yet a normal World publication.

**Native grade-to-upper-span attachment, 2026-12-13.** One [explicit retained edition](../apps/client/composition/transport/README.md#add-one-measured-grade-to-a-new-upper-crossing) can append an independently supported Routes approach to either exact upper cut in the same reviewed transaction. [Production tests](../tests/integration/spatial/native-approach-world.test.ts) reopen both roof/pavement levels, indexed soil and full grade seam after a cold fork, and decline lost native evidence or an excessive grade. The lower road remains separate. Returning to it requires a measured lower junction and an authorized grounded transition; the elevated outer end is not a connection or vehicle route.

**Grounded route from a retained lower stub, 2026-12-13.** A [new reviewed edition](../apps/client/composition/transport/README.md#connect-one-retained-lower-stub-to-an-upper-portal) publishes one straight, fully supported grade into the actual native Routes upper span, without creating a turnout in the retained lower road. [Cold World tests](../tests/integration/spatial/native-ground-link-world.test.ts) physically read the original and new pavement across both seams and reject a steeper requirement, a complete crossing stock obstruction, and missing native ground. This closes a real connected local grade, not the general intersection, terrain or traffic gate.

**Curved grade surface evidence, 2026-12-13.** [The curved strip reader](../packages/generation/spatial/routes/README.md#curved-grade-surface-and-mouths) checks both real indexed lane streams, full terminal cuts, between-station width, inner radius and maximum actual grade without mapping angled geometry onto the cardinal lattice. [Native held-outs](../tests/integration/spatial/native-curve-measurement.test.ts) measure two opposed and independently built curves and reject a blocked internal cut or an unmatched native mouth. This is detached: the straight signed reader's full rectangular bedding and cardinal bearing proof cannot certify the curved, non-coplanar slab. World publication needs bounded irregular ground/seat contact, enclosing solid occupancy, and a signed curved ownership/continuation scope.

**Whole-width curved retaining support, 2026-12-13.** The [detached signed-Site adapter](../apps/client/composition/transport/README.md#read-a-fully-supported-native-curve-over-an-original-dry-site) seals actual terrain, curved road shell, grade/full-width seat and original indexed flat bedding together. [Cold near/far tests](../tests/integration/spatial/native-swept-bearing.test.ts) cover mirror bends, native terrain and a thin unsupported strip between the spots. A complete arbitrary occupied or nonflat curved approach and its durable F11 delivery are still unproven.

**Retained native mouth for one curved approach, 2026-12-13.** A [read-only attachment](../apps/client/composition/transport/README.md#attach-one-live-retained-mouth-without-publishing-the-branch) authenticates an actual committed Routes deck, reads complete visible/native cuts and checks a separately supported curved branch without changing the old World. [Cold tests](../tests/integration/spatial/retained-native-curve.test.ts) verify only the authenticated end across tiers and decline an altered native collider or a copied owner token. No matching second retained native grade or durable corridor grant exists in this local edition; one explicitly reviewed same-catalog capability and exact F11 replay still need to admit them.

**Separately retained native portal owners, 2026-12-13.** The [optional exact Site contribution](../apps/client/composition/transport/retained-portals/README.md) permits two independently reviewed and measured native Routes deck appends with distinct births, input recipes and physical cuts. [Cold integration](../tests/integration/spatial/native-portal-staging.test.ts) reauthenticates both, refuses overlapping publication and rejects stale or replaced endpoint custody. The separate corridor grant and its full swept F11 remain open; this edition does not publish a curve.

**Read-only native sidewalk fixture support, 2026-12-13.** The [measured shoulder receiver](../apps/client/composition/transport/sidewalk-receiver/README.md) authenticates a cold ordinary signed oblique Site and fits independent native fence and civic stock while protecting the actual pedestrian prism in both tiers. [Tests](../tests/integration/spatial/signed-sidewalk-receiver.test.ts) refuse an oversized or unsupported full footprint. Signed attachment roles and their atomic page ownership/reservations remain open; a measured fixture does not publish itself.

**Joint durable road capability graph, 2026-12-13.** The [ordinary staged-free graph contribution](../apps/client/composition/transport/road-graph/README.md) projects role/port dependencies through the specialist DAG, checks joint capacity and physical occupation and publishes a small complete native composition (elevated throughways and graded curves) atomically. [Cold physical integration](../tests/integration/spatial/native-road-graph-world.test.ts) checks mirrored layouts and both travel directions. Broader non-cardinal, wet and multi-region compatibility remains an independent geometry/authority problem.

**Reviewed durable native quarter turn, 2026-12-13.** The [new exact World edition](../apps/client/composition/transport/curve-connector/README.md) derives an arc from two authenticated old deck cuts and independently verifies its grade, contact, clear whole-width retaining bed and scope before a third ordinary asset bind. [Two mirrored physical Worlds](../tests/integration/spatial/native-curve-connector-world.test.ts) check cold seams and unchanged lower roads. Unauthorized/occupied or incompatible curves refuse atomically; arbitrary curves, wet portals and marked/furnished or unattended road networks remain open.

**Durable literal road transitions, 2026-12-12.** An [optional exact installation](../asset-packs/settlement/transport/literal-world/README.md) records a measured connector and supported landing in one transaction without editing the old road. [Real World checks](../tests/integration/spatial/literal-world.test.ts) exercise two signed surveys, native-only damage and exact inherited replay. The ordinary editor and regional writer remain separate.

**Literal road transitions, 2026-12-12.** A [bounded transport adapter](../asset-packs/settlement/transport/README.md) joins an independently measured free terminal at its unchanged height to a supported stock-grid landing. [Tests](../tests/integration/spatial/literal-transition.test.ts) refuse an occupied through-seam, a one-stream gap and unsupported substrate. This is detached construction and verification, not a new World writer.

**Road outlet review in Composer, 2026-12-12.** A [restored exact survey](../apps/client/player/README.md) now measures signed road access and exposes the reviewed request in a read-only panel. The [Chromium case](../tests/browser/road-outlet-review.spec.ts) verifies the grade, changed input, no write, and the absence of the panel on a survey without an outlet. Committed crossing display and ordinary authoring remain separate.

**Reviewed upper road crossings, 2026-12-12.** One [exact host](../apps/client/composition/transport/README.md) can publish and recover an independently measured upper span from a signed outlet and a reviewed grade limit. [World tests](../tests/integration/spatial/reviewed-road-crossing.test.ts) exercise two restored surveys and refuse stale or unsupported writes. This scope does not connect the upper span to the original road or enable the ordinary editor writer.

**Measured crossing alternatives, 2026-12-12.** The [transport provider](../asset-packs/settlement/transport/README.md) derives straight or single-bend proposals from bounded surveyed endpoints rather than receiving a finished road graph. [Focused checks](../tests/integration/spatial/crossing-search.test.ts) exercise an obstructed preferred turn, exact recovery and an exhausted allowance. This is a bounded proposal provider, not an ordinary Composer writer.

**Measured road clearance, 2026-12-12.** The [signed outlet reader](../apps/client/rendering/site/transport/README.md) measures both visible and native surfaces to guard existing pavement, obstacle and terrain clearance, without trusting a supplied obstacle box alone. [World tests](../tests/integration/spatial/layered-road-publication.test.ts) exercise two signed bearings. The ordinary editor still has no layered-crossing writer.

**Connected districts, 2026-12-12.** An [opt-in Composer edition](../apps/client/player/site-editor/README.md#connected-districts) connects groups of unpinned roles without a director-authored edge list. [Physical World tests](../tests/integration/player/walk-network.test.ts) exercise a rural bridge, a moved urban corridor, exact replay and a fully blocked cut. This is a bounded pedestrian network, not an autonomous metropolitan interchange.

**Installed road outlet discovery, 2026-12-12.** The [composition host](../apps/client/composition/README.md) derives signed boundary road addresses from an exact retained survey and reopens its physical source. [Tests](../tests/integration/spatial/installed-road-outlets.test.ts) refuse stale or copied options without a write. This replaces injected source addresses, not clearance or regional publication.

**Directed road isolation, 2026-12-12.** The [common network verifier](../packages/generation/spatial/routes/README.md) checks explicitly forbidden trips on the same bounded installed graph as positive travel. [World replay](../tests/integration/spatial/layered-road-recovery.test.ts) preserves the policy and refuses altered evidence with unchanged geometry. Autonomous metropolitan layout and the ordinary editor writer remain open.

**Unsupported signed providers · 2026-12-13 · P20 IN_PROGRESS.** A [retained basin and distant river](../tests/integration/settlement/signed-basin.test.ts) exposed a false `BudgetExceeded`: the local cavern provider requires a replacement pad that dry signed frontage cannot supply. A [bounded capability check](../asset-packs/settlement/site/regions/README.md#local-stock-and-signed-substrate-authority) now reports `Unsupported` for this proven mismatch after grant validation. The separate signed house and river packets match the previous solver. Walks on the retained gallery and remote road share one cold checkpoint but not a common resident scene. Remote subtraction and physical portal admission still need a signed cut contract.

**Separated dry cut evidence · 2026-12-13 · P20 IN_PROGRESS.** The [detached reader](../asset-packs/settlement/builders/site/dry-pad-cut.ts) can identify exactly removable full panels and verify the incoming rim on one bare, level signed page. A [native rehearsal](../tests/integration/settlement/dry-pad-cut.test.ts) distinguishes a sealed mouth from an open ramp in both detail tiers. It cannot authorize subtraction, alter a live page, measure a sloped or occupied pad, or restore a signed replacement. The missing-provider refusal stays in force.

**Local Level to ridge · 2026-12-13 · T09/T11 IN_PROGRESS.** [One cold modular World](../tests/integration/settlement/level-to-ridge.test.ts) supports a continuous road, Level stair, return to street and separate two-mouth rock traverse without a new pose or lease. The Level's upper end is sealed. An elevated cross-owner exit would require a typed external Level socket with its own datum and full approach, headroom and terrain-joint checks at both tiers. A second street gate is not an alias for that requirement. The [fixed Hall terrace journey](../tests/integration/generation/circulation-rock-native.test.ts) does not grant that capability to modular Levels. The [detached raised socket](../tests/integration/settlement/README.md#raised-levels-port-vs-installed-terminal) passes both Levels tiers and a full owner-aware transfer to Nature on an exact datum. The cold Site terminal is off the half-mm grid, in addition to being sealed; no aperture, transfer or cut authorization was added.

**Ground-entered mountain cleft in Player · 2026-12-13 · P20 IN_PROGRESS.**
The [optional import](../apps/client/player/examples/README.md#import-a-mountain-cleft)
now admits a local 1.3 rift and a separately measured signed approach
in one cold World. [Ordinary movement](../tests/integration/player/metric-rift.test.ts)
crosses the rim, returns, descends under the upper gallery and exchanges
the lease off spawn. Standard and the raised Rock ledge are separate.
This does not authorize digging on remote pages or arbitrary edits to a
retained substrate; mobile and first-person browser evidence remain open.

**Editable thicket survey · 2026-12-13 · P20 IN_PROGRESS.** The [lake trail](../apps/client/player/examples/thicket-trail.json) now binds district and habitat 1.18 as an exact imported catalog, without migrating existing worlds. [Cold replay](../tests/integration/player/thicket-trail.test.ts) checks Worker geometry, the measured shrub blade and a continuous walk to the dry shore and back. This is a painted terrain path within one survey, not a Roads crossing or a new regional grant. Browser and mobile performance remain unmeasured.

**Shrubs buried in dry hillsides · 2026-12-13 · P20 IN_PROGRESS.** Older dry fans adjusted trees but left connected shrub blades up to 2.005 m below measured grade. [Optional habitat 1.18](../asset-packs/settlement/builders/site/README.md#connected-understory-on-dry-facets) adjusts growth and spread, not placements. [Two remote watersheds and one retained lake](../tests/integration/settlement/thicket.test.ts) verify both tiers, actual contacts and unchanged protected surfaces. Extreme relief, split half-lines and clipped banks retain the old response; no Standard or mobile claim.

**Dry rift support at aligned grades · 2026-12-13 · P20 IN_PROGRESS.**
A ramp intersecting exact lattice levels could lose support across its
full width. [Optional rift 1.4](../asset-packs/settlement/builders/site/descent/README.md#keeping-graded-strips-clear-of-lattice-ties)
chooses a single sampling translation before extracting the whole passage.
[Two cold Worlds](../tests/integration/settlement/phase-rift.test.ts) cross
the east and south survey edges on foot, descend and climb back. The 1.3
reader, existing Player import and native admission checks remain intact.
No grant for wet caves, frontier excavation or live far collision.

**Dry rift throat on coarse mountain surveys · 2026-12-13 · P20 IN_PROGRESS.**
A field bulge outside the nominal shoulder widened in proportion to the
entire dry parcel; independently, a raised crest midpoint could invert a
thin arch facet. An [optional metric 1.3 grant](../asset-packs/settlement/builders/site/descent/README.md#metric-interior-shoulders)
bounds the excess in metres and shares an incident-area lift cap. No
reader test or old installation changes. [West and north controls](../tests/integration/settlement/metric-rift.test.ts)
retain the earlier refusals, measure both new throats and check actual
two-way native support from the adjacent signed ground over an ordinary
retained cut. The detached far trial is not an authority to walk on a
coarse draw or excavate a signed page. An ungraded or submerged exterior,
arbitrary multi-page cuts and mobile qualification remain open.

**Detached signed excavation review · 2026-12-13 · P20 IN_PROGRESS.** The [opt-in read host](../apps/client/composition/site/excavation-review.ts) now binds a separately approved exact page and role to a reverified sole carrier, original mesh, retired face ordinals and complementary draws and solids in both detail tiers. [Cold recovery and native walks](../tests/integration/settlement/excavation-review.test.ts) reproduce the observation only. Ordinary F11 claims and asset bindings cannot revoke existing terrain support. A durable replacement still needs atomic substrate ownership, changed Worker/player admission and replay; this is neither a new writer nor a remote cavern grant.

**Cold graded approaches · 2026-12-13 · P20 IN_PROGRESS.** [Two independent riverside commissions](../tests/integration/settlement/oblique-bank.test.ts) on the exact urbanrims 1.9 edition connect a rotated native building apron through a measured oblique street and rounded turn to a transverse lane. Across both cold windows, 5,692 Havok steps return to the original owner, 77 exterior slope probes still contact the ungraded surface, and water material streams match the original survey. Both over-limit transplants fail. This is bounded cut/fill on natural slopes, not a variable longitudinal street grade, a new Standard grant or a mobile budget result.

**Mixed upland import · 2026-12-13 · P20 IN_PROGRESS.** [An exact opt-in edition](../apps/client/composition/site/bend-settlement.edition.ts) binds habitat 1.16 to resident Levels and existing settlement suppliers. [Cold Player checks](../tests/integration/player/upland-crossing.test.ts) verify one generated footbridge, real room and shop approaches, and the signed upstream corner in the same World. The retained 1.14 import and Standard are unchanged. This does not extend the road outside the authored settlement or grant a regional water crossing.

**Signed bend freeboard · 2026-12-13 · P20 IN_PROGRESS.** [Optional habitat 1.16](../asset-packs/settlement/site/README.md#freeboard-around-signed-bends) fixes below-stream corners of dry ground by measuring diagonal neighbours. [Cold indexed and native checks](../tests/integration/settlement/signed-bends.test.ts) found 20.28 and 31.52 m² of dry bank exactly level with the water in two prior signed windows, now zero without moving the water. Retains 1.15. No regrade of signed road or parcel fields, no secondary channel grant, no Standard or mobile qualification.

**Independent road and bank permissions · 2026-12-13 · P20 IN_PROGRESS.** An unrelated dry road used to suppress freeboard on every signed bend. [Optional habitat 1.17](../asset-packs/settlement/site/README.md#freeboard-beside-a-separate-road) proves disjoint full-page read and grade envelopes before reusing the 1.16 physical correction. [Two cold windows](../tests/integration/settlement/river-escrow.test.ts) keep all observed road pages and water sheets unchanged. Overlapping envelopes and commissioned or tributary surveys still need a joint grading contract. Not active in Standard.

**Riverbank mineral support · 2026-12-13 · P20 IN_PROGRESS.** A dry rock beside clipped water could change scale with distance, and a nearby chip could float over the slope. [Optional 1.15](../asset-packs/settlement/builders/site/README.md#rock-contact-beside-clipped-water) measures the two actual shell bearings on dry faces and keeps the primary fixed across detail tiers. [Cold and remote checks](../tests/integration/settlement/bank-mineral.test.ts) retain 1.14, water, roads and cave cuts. Ambiguous footprints retain the historical projection. No change to Standard or mobile qualification.

**Detached rock chips · 2026-12-13 · P20 IN_PROGRESS.** [Opt-in 1.13](../asset-packs/settlement/builders/site/README.md#measured-mineral-beds) seats dry, independent shells against their own measured terrain. [Paired native probes](../tests/integration/settlement/mineral-bed.test.ts) verified a former 2.425 m gap and no residual overhead body. Protected cuts, missing-neighbour collars and archived Worlds still use the old cluster frame. Not a Standard change, dynamic simulation or mobile gate.

**Broad dry facets · 2026-12-13 · P20 IN_PROGRESS.** [Opt-in 1.12](../asset-packs/settlement/builders/site/README.md#dry-cliff-runnels) recesses eligible steep faces, without moving station supports, signed rims, bridge or cave thresholds. [Physical controls](../tests/integration/settlement/runnel.test.ts) verify real grade refusals and an unchanged two-way crossing. Visual gain is modest at the inspected distance. Broad uncut faces and rounded isolated outcrops remain. Not enabled in Standard; no mobile gate.

**Slope projection cost · 2026-12-13 · P20 IN_PROGRESS.** [Paired signed pages](../asset-packs/settlement/builders/site/README.md#signed-canopy-cpu-audit) preserve the previous 1.10 and 1.11 bytes. The 1.11 near path used about 9% less CPU in both local paired samples, but was still 4–8% above 1.10. The [actual paired WebGL frame](../asset-packs/settlement/builders/site/README.md#directional-growth-on-dry-slopes) improves the low skirts, not all cliff silhouettes. No Standard activation or mobile gate.

**Downhill canopy · 2026-12-13 · P20 IN_PROGRESS.** [Optional habitat 1.11](../asset-packs/settlement/builders/site/README.md#directional-growth-on-dry-slopes) restores lower downhill branches on measured dry sectors while raising uphill tips. Cold optical picks, near native probes and two signed wet windows pass. One extreme planted sink now clears, one still fails. Split boundaries retain 1.10 geometry. Realistic cliff appearance and mobile cost are not established. No Standard activation.

**Hillside growth · 2026-12-13 · P20 IN_PROGRESS.** [Optional habitat 1.10](../asset-packs/settlement/builders/site/README.md#measured-uphill-crowns) addresses uphill leaf intrusion after a correct 1.9 root seat. The three retained surveys and two distant river windows show no measured tree leaf vertex deeper than 1 mm on either tier. The same-camera pair still shows long thin leaders on severe grades. The unsupported dry-pocket check does not qualify the whole surface or remote coverage. No change to Standard or previous locks.

**Signed canopy support · 2026-12-13 · P20 IN_PROGRESS.** In two [paired basins](../tests/integration/player/p20-basin.test.ts), 34 of 1,251 tree collars in the 1.8 signed window missed the actual cut grade by over 0.25 mm (peak 306.3 mm). The [versioned seat](../asset-packs/settlement/builders/site/README.md#two-lakes-and-signed-root-support) uses the incident half-quad rather than the unsplit diagonal. Original 1.8 streams remain exact; both corrected tiers meet their indexed supports and the native window rejects uncovered apron rays. This is a separate edition, not migration of existing Worlds or release evidence for unrestricted regional generation.

**Signed road prerequisites, 2026-12-12.** The [signed Composer regression](../tests/integration/player/signed-fields.test.ts) checks a reviewed command through the real worker and archive. An immutable blocked rim reports rejected assignment without spending the remaining trial allowance; mutable alternatives still backtrack. Signed outside re-zoning on an occupied survey remains unsupported.

**Compound Standard districts, 2026-12-12.** The [ordinary generation test](../tests/integration/settlement/site-compound-districts.test.ts) combines two independently sourced building purposes, two road vehicle services and a scoped wet crossing without a supplied feeder layout. The dry approach search gets a bounded footprint hint and advances each needed arm instead of exhausting one suffix. Existing capable owners, crossing geometry and river continuation are read back independently; a protected river envelope cannot shrink for the inferred road. This is a bounded neighborhood, not autonomous metropolitan topology or traversal.

**Partial signed frontage capacity, 2026-12-12.** The [capacity regression](../tests/integration/settlement/site-feeder-capacity.test.ts) keeps one original usable street and derives the missing approach only if a hard count cannot be supplied by the original geometry. It preserves the whole original port receipt and refuses a blocked alternative atomically. A second supported street needs no added pavement. One foundation owner per page remains the Standard limit. The [separately pinned authoring proof](../tests/integration/settlement/site-dense-page-owners.test.ts) permits two on one ordinary signed page after aggregate Worker, draw and native-input verification, with atomic refusal and a cheaper provider alternative under the same budget. It does not change Standard or establish a complete metropolis.

**Bounded optional urban infill, 2026-12-12.** The [ordinary mixed-street proof](../tests/integration/player/metro-mixed-infill.test.ts) keeps a fully verified layout when extra optional stock exhausts unchanged work limits. Two distinct authored street axes and independent road services still require hard placement and route evidence. A stricter unmet minimum leaves World unchanged. This is bounded district generation, not an optimized or unbounded metropolitan layout.

**Co-located mixed-use frontage, 2026-12-12.** [Mixed-use signed blocks](../asset-packs/settlement/site/regions/README.md#mixed-uses-in-one-signed-box) lets separately counted stock groups share an identical signed box on a retained dry street. The [Worker and cold recovery test](../tests/integration/player/mixed-frontage.test.ts) admits two dwellings and two shops without splitting their bounds, reuses the previous exact geometry as an independent control, and rejects duplicate occupied pads, partial scope overlaps and unmet hard counts. The original catalogs and shared page limits are unchanged. This opens one mixed-use district shape, not density-derived counts or a complete urban network.

**Shared trunks in ordinary generation, 2026-12-12.** The [branched World proof](../tests/integration/player/metro-branch-network.test.ts) derives two street axes from unpinned local road services and coarse district needs through one legal opening. Both mouths and the common indexed trunk are checked independently. A sealed map or an old disjoint-only grant gets no partial layout. No new route predicates, moving traffic, or autonomous metropolis are implied.

**Blocked common mouths, 2026-12-12.** The [reachability-driven test](../tests/integration/player/metro-mouth-refinement.test.ts) uses the existing surveyed road wave and independently verifies a four-exit result with all eight mandatory unpinned premises. A map prohibition can force two approaches for geometrically overlapping bands without shrinking either district. Reachable common mouths keep exact older bytes, and an individually blocked band or fifth exit never publishes. This leaves general layered metropolitan topology open.

**Measured shortfall on a reachable mouth, 2026-12-12.** The [ordinary city proof](../tests/integration/player/metro-measured-mouths.test.ts) reopens a shared outlet only after the actual parcel pass exhausts its primary choices with too few eligible pages for a member. Two independent footprints can then use separate lawful approaches from the original wave, within the same route and trial limits. An unrelated home does not move, previously sufficient shared mouths keep the same bytes, and a sealed alternative publishes no partial city. This is bounded dry frontage refinement, not a general multilayer network or proof of infeasibility.

**Mixed-bank World, delayed flight and cold fork, 2026-12-12.** The [ordinary Standard witness](../tests/integration/player/mixed-banks-flight.test.ts) asks for a river, a crossing-dependent freight/transit route and two purposeful exterior districts. Despite unpinned parts and nonflat terrain, the installed worker produces indexed Buildings and Vehicles stock, a checked bridge with native support at both wet hubs, and four measured premises. A delayed adjacent flight shift keeps the previous bodies and draws until independent replacement; cold replay with the saved camera restores the exact window from a new receipt stream. A protected cross-survey cut leaves the journal unchanged. The separate [normal Chromium replay](../tests/browser/site-mixed-banks.spec.ts) imports the same portable request, saves it to IndexedDB, closes the page and uses Continue. Both river views identify the bridge by an optical hit; the same native east window restores its logical camera, two measured housing owners, 25 pages and 27 physical bodies. No moving traffic, simultaneous visibility of both exterior districts, or general metro-scale topology is implied.

**2026-12-12 ? Signed frontage feeds back into local placement ? IN_PROGRESS.** [The Site operation](../asset-packs/settlement/specialists/site/operation.ts) asks the signed-land specialist to check each verified local candidate within a cumulative invocation bound. Its rejection can reopen orientation and terrain before the writer sees any proposal. [Worker tests](../tests/integration/settlement/site-connector-world.test.ts) cover two bearings, two local supplier combinations, different parcel counts, a blocked rim and cold readback. The region's recipes and replay checks keep their existing pins. This closes one feedback gap within Site and leaves cross-domain planning gates open.

**Qualified native material projection, 2026-12-13.** A provider with a
valid slot and a new substance previously needed a change in Site's
central alias table. [The optional stock projection](../asset-packs/settlement/builders/site/README.md#native-stock-projection)
now consumes the provider's exact qualified symbols. [Ordinary generation and
cold readback](../tests/integration/assets/site-native-material.test.ts)
check native sand, separate glass/contact policies and interchangeable
storage from Furniture and Indoor Props in the same installation. A
missing or mismatched policy is not evidence of a valid surface, and an
exact incompatible stock type is not substituted. Existing stock editions
and P20's release status remain unchanged.

**Measured fence opening on a signed dry verge, 2026-12-13.** [One
optional V3 stock edition](../asset-packs/streetscape/fence/README.md#optional-dry-verge-entry)
binds the original three-bay fence as a single owner with two solid
panels and a real static open leaf, instead of faking gaps between separate
blocked supports. [Ordinary publication and cold native checks](../tests/integration/spatial/signed-gated-fence.test.ts)
preserve both clear public walks, vary construction profile and refuse
closed geometry or inadequate dry bearing. Independent station seams and
cross-owner fence joins still need a verified shared interface; this is
not general yard enclosure or a P20 release approval.

**Dry access to native civic stock, 2026-12-13.** [Two ordinary
Standard Worlds](../tests/integration/player/p20-civic-shade.test.ts) cold-open
a pergola whose requested walkway reaches the parcel's road station, but
Havok refuses the last 45 mm drop into the yard. The dual-tier stock,
native roof and open interior are real; independent building aprons in
the same scenes cross a level seam. See the [provider inventory and
access boundary](tests/STANDARD_PACK_COVERAGE.md#public-shade-connected-graph-blocked-physical-rim)
for the boundary. A separate [authored dry-walk import](../apps/client/player/examples/shaded-walk.json)
links the bounded Worker before F11, preserves the exact revision-zero
precondition through sketch edits, and reopens a native two-way walk through
ordinary Continue in the [headless integration](../tests/integration/player/p20-walk-approach-worker.test.ts).
Standard stock and old recipes are unchanged; the fix is not an upgrade
to those saves. P20 remains IN_PROGRESS.

**2026-12-12 ? Registered exact Site readers ? IN_PROGRESS.** [Optional Site editions](../apps/client/composition/site/README.md) now supply lazy exact-lock declarations through the same player and worker resolver. A distinct terrain edition can register an independent reader. Unknown locks, duplicate declarations and mismatched reconstructed catalogs are refused. [Measured walks](../tests/integration/player/course-deployment.test.ts), [signed road pages](../tests/integration/spatial/road-worker.test.ts) and [district plus cave](../tests/integration/spatial/district-cave-worker.test.ts) retain their original pins and permissions. Reader discovery alone does not establish joint physical planning.

**2026-12-12 ? Declared physical prerequisites ? IN_PROGRESS.** [The joint specialist search](../packages/generation/specialists/negotiation.ts) resolves each selected method's declared reads before invoking it and can add conditional reads from measured evidence. Site grading and circulation joins now use that contract. [Independent survey packs](../tests/integration/generation/site-assessments.test.ts) link through the ordinary Site writer and cold verifier. A missing measurement provider blocks its dependent branch without running the consumer. Cross-installation composition remains open.

**2026-12-12 ? Feedback from the prospective World ? IN_PROGRESS.** [Common alternative search](../packages/generation/planning/resolution.ts) consumes a negative independent check of the joined candidate state and can choose another provider or logical branch. The [public coordinator tests](../tests/integration/generation/generation-coordinator.test.ts) distinguish exact rejection, exhausted work and stale evidence. The writer prepares the winner once and fences publication separately. The shared cross-domain installation and release witnesses remain open.

**2026-12-12 ? Sequential live revisions ? IN_PROGRESS.** The [Composer amendment path](../apps/client/player/README.md#adding-to-an-open-survey) can renew a review after verifying the committed replacement view of the same journal. An existing entrance or a newly committed one can anchor the next connection. [Integration](../tests/integration/generation/site-amendment.test.ts) and [Chromium](../tests/browser/site-amendment.spec.ts) cover fresh approval, unchanged prior batches, the same save slot, and a read-only fork with both connections. Survey-boundary and shared cross-domain generation gates remain open.

**2026-12-12 · Integration checks · IN_PROGRESS.** [Evidence by revision](STAGE_1_IMPLEMENTATION_STATUS.md#combined-local-checks) includes 1,512 passing tests on `820939e`, restored full lint on `a224f07`, strict builds and IndexedDB replay. The remaining common-installation and release evidence below still applies.

**2026-12-12 · Writer review through `820939e` · IN_PROGRESS.** [Recovery and negative controls](GOAL_DRIVEN_MIGRATION.md#current-recovery-boundary) supersede the earlier fresh-carrier limitation. The scope now rejects displaced obligations, preserves prior restrictions, distinguishes independent carrier metadata and round-trips cumulative ceilings through IndexedDB. Remaining evidence includes a common physical installation for the connected exterior, storey and underground release case, and the release audit mapping each production path to GD01–GD05. Current measured stock and retained terrain have documented geometry and history budgets. An unsupported operation or an exhausted reader must preserve the existing World.

**2026-12-12 · Retained obligations through `9a652e5` · IN_PROGRESS.** The [latest recovery changes](GOAL_DRIVEN_MIGRATION.md#reproducible-extensions-and-recovery) supersede the previous requirement for fresh stock to carry every new use or ceiling. Both the installed registry and player grant the root a dedicated constraint stream. An archive can also carry more than a page of terminal receipts. The [review](../reviews/2026-12-12-p20-recovery.md) identifies where independently pinned domains still lack a shared physical witness. Keep GD06 open pending the reproducible release audit. A green local suite alone cannot grant release verification.

**2026-12-12 · Mixed recovery through `37c322b`.** [One admitted addition](GOAL_DRIVEN_MIGRATION.md#a-retained-interior-and-a-new-crossing) now combines a retained enclosure, generated service pair, another bank and a new deck. Previously fixed terrain can acquire routes where every incident quad remains level. The first site no longer assumes revision one. A branch that cannot be read back within the current history page fails before commitment. The release preflight returned pending at `b915351`, including missing assertion profiles and manifest. This does not establish the separate Stage 1 release gate.

**2026-12-12 · Integrated audit through `7ddab89` · IN_PROGRESS.** [Gate-by-gate evidence](GOAL_DRIVEN_MIGRATION.md#integrated-recovery-audit) supersedes the earlier R5, R7 and R11 checkpoints. The production site path now links cross-pack conditional derivation, independent measurements, retained services, nested physical support, aisle clearance and exterior access. Two recovered worlds have [visual comparisons](images/README.md#p20-engine-captures). Outstanding work includes a durable representation for new site obligations without fresh stock and release-wide GD06 verification. Do not infer an unrestricted cross-catalog merge from composable operations within a lock.

**2026-12-12 · Occupied world checkpoint.** [Implementation and validation](GOAL_DRIVEN_MIGRATION.md#occupied-generation-and-policy-feedback) supersede the initial R7 and R11 inventory for floor, site, relief, portal and access commands. Additional domain verification and release evidence remain open. The historical checkpoints below record what was available at their respective commits.

**2026-12-12 · Joint search.** [The recovery inventory](GOAL_DRIVEN_MIGRATION.md#physical-feedback-and-installed-stock) covers the shared search, production terrain coupling, third-party site recipes and occupied portal handling. Remaining gates include independent operation feedback, mixed additions and production circulation. No status transition.

**2026-12-12 · Pack dependency checkpoint.** [Module linking and type declarations](GOAL_DRIVEN_MIGRATION.md#recovery-from-ec971b2--2026-12-12) now precede policy evaluation. Cross-domain physical feedback and occupied generation still require production evidence. P20 stays IN_PROGRESS.

**2026-12-12 implementation checkpoint.** [Rule and specialist refactor](GOAL_DRIVEN_MIGRATION.md#rule-and-specialist-refactor--2026-12-12) records the shared rule compiler, package boundaries, joint search, dependency scheduler, physical verification and nested context tests. The installation still needs explicit domain evidence and authority, and occupied-world support remains bounded. The broader Stage 1 gate stays open.

**Scenario-specific generation paths bypass general goal composition**

- **Subsystems:** Semantic / Solver / Generation / Asset SDK / Stage 1
- **Severity:** Critical for Stage 1 (proposed assessment)
- **Status:** `IN_PROGRESS`
- **Inspection evidence · 2026-12-12.** The [player inspector](../apps/client/player/inspector/README.md) exposes selected derivations and defaults without treating an available provider or a rejected alternative as an applied rule. Restored worlds retain only part of the explanation. P20 remains in progress.
- **2026-12-12 · IN_PROGRESS.** The [mixed-scale checkpoint](GOAL_DRIVEN_MIGRATION.md#mixed-scale-checkpoint) adds bounded populations, named terrain, service alternatives and physically checked contacts. At this checkpoint R7 prevented additive generation in an occupied site and R11 covered the floor installation. The later recovery entries above supersede the stock and occupied-scope restrictions.
- **Initial evidence.** The 2026-12-11 branch review identified finite request recognizers in `apps/client/hall/requirements.ts`, `apps/client/crossing/requirements.ts`, `asset-packs/settlement/compatibility/river-site/river-site-requirements.ts` and `asset-packs/interior/specialists/furnishing/demand.ts` on `stage-1/world-generator`. They are evidence of bounded slices, not proof that all generation paths have this defect.

**Problem:** A generic IR and rule kernel can coexist with scene-specific composition paths that reject novel combinations, demand predeclared roles, and use semantics primarily to check preselected geometry. This causes combinatorial growth and blocks arbitrary compatible compositions.

**Accepted design:** [Goal-driven generation](GOAL_DRIVEN_GENERATION_PLAN.md) and the [main-plan self-review](IMPLEMENTATION_PLAN.md#mandatory-anti-specialization-review--how-to-detect-architectural-drift). Reuse F03/F04/F05/F06 and related F01/F07/F08/F13 rather than replace them. Add bounded existential goal closure, indexed satisfier alternatives, common production coordinator and specialist feedback. Migrate or isolate finite reference adapters; do not count them as production coverage.

**Verification gate:** GD01–GD06, T05g and Stage 1 release checks; actual production tests, independent geometric evidence and agent self-review required.

**Implementation evidence.** The [migration inventory and review](GOAL_DRIVEN_MIGRATION.md) tracks the public entry points, limits and exit tests. [Typed alternatives](https://github.com/Fleynaro/Scenurgy/commit/dac73ac559adc9bf661c045614162272405aa005) and [scope goals](https://github.com/Fleynaro/Scenurgy/commit/59f863d050ecfd30a9d66540b03626bd930978ec) feed the [furnishing path](https://github.com/Fleynaro/Scenurgy/commit/346ae4c1003e26310fb72fcd91e1c16451caba54). A single scoped goal yields both physical roles. Tests verify the directed use, a measured failure followed by a successful alternative, an incompatible pin and no publication on exhaustion. [Access discovery](https://github.com/Fleynaro/Scenurgy/commit/d997bc85941c7d93c24734098cefd8e219e74363) and [recovery checks](https://github.com/Fleynaro/Scenurgy/commit/46198b5c197a6ee6e5a66302e1ead63811e9d1b6) cover a new passage provider and retired endpoints. [Shared planning](https://github.com/Fleynaro/Scenurgy/commit/e4038ad4059d37bfe23d225b21005fd764365431) also derives the area and passage from one connection goal, with different measured designs on dry terrain and water. Joint cross-family search, mixed occupied edits, nested contexts and migration of the finite readers still require evidence.

**Idle capabilities, 2026-12-11.** An exact physical implementation could activate every use of its type. [Requested activity guards](../packages/solver/rules/README.md) now distinguish active goals from available forms. The [editor](../apps/client/player/site-editor/README.md) keeps a hard use on a chosen owner through an admitted JSON round trip. Ambiguous activity selection across several idle alternatives still requires an explicit assignment. Arbitrary external site providers and independently selectable activity policies remain open.

**Duplicate scope coverage, 2026-12-11.** A declared implementation and a separate requirement for its interface could create a second object or reject a named terrain root. The [scope agenda](../packages/solver/rules/README.md) now reuses guaranteed declarations for certified interface predicates. [Gateway and replay checks](../tests/integration/generation/site-composition.test.ts) exercise distinct pins, reordered roles, competing witnesses and independent owner slots. Other P20 gates remain open.

**Site integration, 2026-12-11.** The [composer](../asset-packs/settlement/specialists/site/README.md) now joins scope and role goals, placement, routes, local rules and stock choices in one installed catalog. See [independent recombinations](tests/GENERATION_GENERALIZATION.md). A screenshot exposed a seated-use error at coarse scale. The correction couples the paired contact poses in metres and checks hard relations after the offset. The earlier named compatibility paths, complete GD acceptance and unbounded combinations remain open. P20 stays IN_PROGRESS.

A second audit exposed named uses missing the derived slot, false service edges and reuse of an old contact witness. [The catalog change](../asset-packs/settlement/specialists/site/README.md#service-truth-and-versioning) includes direct use interfaces in positive closure, verifies directed eligibility and versions the physical ports. Unpainted cover is bounded independently of any proposed worker sample. [Explicit regressions](../tests/integration/generation/site-composition.test.ts) include a missing prerequisite, wrong supplier, fabricated cover, the old catalog and receipt substitution. The physical light distribution, general provider registration in this installation and in-place migration of old site previews remain unimplemented.

[Live text review](../apps/world-host/director-translation/README.md#scoped-vocabulary-and-live-development-check) exposed a missed pedestrian capability and a scale mismatch between a function and a requested building. The installed pack now supplies operand definitions and derives implementation notes from its actual capability table. Both reviewer and model receive the information. A follow-up asked for clarification about the unavailable building. Explicit input review remains necessary. The UI and operator relay also share a bounded configurable deadline for slower interpretations.

A full-width survey exposed repeated whole-grid scans for relationships with no known second endpoint. [Placement](../asset-packs/settlement/site/solve.ts) now intersects known neighbour bounds before enumerating stations and retains the exact pose checks. [Capacity regressions](../tests/integration/generation/site-variants.test.ts) recover forty separate work or trade requests and their forty inferred service providers at 48 × 48 without raising the search allowance. A forty-first independent pair exceeds the host role budget and leaves the journal empty. This improves finite search and makes no completeness guarantee.

A [hard field audit](../tests/integration/settlement/site-spatial.test.ts) caught a missing negative condition. A zero on the clearing layer now requires a positive vegetation or rock density. Its effect participates in channel intersection, water synthesis, footprint and port reservation, route planning and independent readback. A zero on both channels or a mandatory wet station at the same address fails.

A one-metre grid admitted a [connected path](../tests/integration/settlement/site-exploration.test.ts) that blocked the upright capsule at the first railing. Larger rail separation also needed a full-length approach, space on the shore, grading at the entrance and a stable standing normal at road junctions. [Site 1.2](../asset-packs/settlement/builders/site/README.md) carries the shared pedestrian envelope. The cold native tests cover two axes, multiple spacings, relief and the refusal on open water. Proving traversability under all hard height combinations and movement profiles remains open.

A refused generation consumed the edited draft before displaying the planning fault. The [player](../apps/client/player/README.md) now restores admitted JSON for correction when the view never opens. Only the three fresh address tokens change. The [browser regression](../tests/browser/site-editor.spec.ts) verifies the exact remaining bytes, a contradiction, correction and successful generation under the new identity. This applies across ordinary player capabilities.

An independently authored cycle of directional requirements exhausted the geometry budget. [Coordinate propagation](../asset-packs/settlement/site/domains.ts) now checks necessary projected bounds across the entire role graph before trying any terrain. The [public regressions](../tests/integration/generation/site-composition.test.ts) include feasible reversed chains on both axes, mixed proximity conflicts and short work allowances. A contradicted assignment may still have an eligible alternative. An interrupted pass remains unresolved.

An independent mixed-use survey exposed numeric rejection of exact cell distances after subcell adjustment. The [physical metric](../asset-packs/settlement/site/contact.ts) bounds binary roundoff only for non-integral projections. The same audit exposed solid terrain piercing a mattress despite a valid centre height. Each land footprint now grades the adjacent terrain vertices too. [Triangle probes](../tests/integration/settlement/site-exploration.test.ts) inspect the actual surface and mattress after a cold restore. Forced height conflicts prevent publication.

**2026-12-11 · Adversarial review.** [R5–R7](../reviews/2026-12-11-goal-driven-generation.md#r5) identify fresh projection limits, a missed feasible binding and the occupied-world boundary under [F03](#f03) and [F13](#f13). [R8–R9](../reviews/2026-12-11-goal-driven-generation.md#r8) reproduce the pinned-height traversal gap on Havok and a lost bridge bearing under [F05](#f05). [R10–R11](../reviews/2026-12-11-goal-driven-generation.md#r10) trace an implicit entrance and the difference between pack discovery and executable linkage. Retain these cases for GD01–GD06. P20 remains IN_PROGRESS.

**History.** On 2026-12-11 the owner approved the goal-driven design and mandatory review. P20 advanced to IN_PROGRESS after the first measured production paths and regression tests landed. The Stage 1 gate remains open.

**Current physical composition evidence.** The [shared walk query and upper route](GOAL_DRIVEN_MIGRATION.md#separate-physical-providers-now-share-an-exact-joint-check) check distinct owners and both materializations. [Current editor and worker evidence](STAGE_1_IMPLEMENTATION_STATUS.md#integrated-editor-and-world-expansion-checkpoint--2026-12-12) does not replace a coherent cross-domain publication or an independent visual and physical-device release audit. P20 remains `IN_PROGRESS`.

**Measured supplier prerequisites, 2026-12-12.** Circulation previously scheduled an enclosure before its mounted part without exposing the measured input to an independent supplier. [Directed, version-pinned port reads](../asset-packs/settlement/specialists/circulation/README.md#supplying-measured-prerequisites) now deliver bounds from both indexed mesh streams to the chosen consumer. [Exact-lock regressions](../tests/integration/generation/circulation-measured-dependencies.test.ts) cover measured substitution, a committed destination, a missing edge, bounded refusal, and cold reconstruction. P20 remains in progress: this does not join unrelated catalog writers or establish a release/device pass.

**Resident access to named rooms, 2026-12-13.** A clear floor graph did not guarantee physical access: the real player stopped at the first unbound riser. The [opt-in named-flight edition](../asset-packs/levels/site/README.md#walk-a-named-graph-from-the-street) binds the original semantic surfaces and chooses a cookable pitch before construction. The [street round trip](../tests/integration/settlement/room-turns.test.ts) exercises both curved terminals and a raised cycle after cold recovery. Retained offers are not silently upgraded; arbitrary graph navigation and P20 remain open.

**Metropolitan transport follow-up.** The [Stage 1 road contract](STAGE_1_WORLD_GENERATOR_PLAN.md#roads-cities-and-parcels) now explicitly requires composed districts, bridges and complex interchanges, including grade-separated roads and actual ramp connections. The existing site road graph has a single road flag per cell. Its measured ground junctions and bridges are useful, but this representation cannot yet distinguish two separately owned roads above one XZ cell. The new acceptance case remains open.

**Signed detached-house frontage, 2026-12-13.** The [optional Buildings Site edition](../asset-packs/buildings/houses/README.md#fit-the-same-technical-shade-to-a-signed-site-parcel) sizes projecting native roof shade stock against the exact approved bearing before the same F11 verifier checks it. A previously refused high-era detached home fits at both distances with intact arms and approach, while a physically unattached span still fails and the historical recipe remains exact. This is not a general paving, source-selection or release acceptance change.

**Tall signed public buildings, 2026-12-13.** A native 12-storey Office already passes Standard's signed lot and road checks. For large public shells that exceed the unchanged page debit at street distance, an optional [native commercial representation](../asset-packs/buildings/commercial/README.md#tall-commercial-frontage-in-a-signed-world) keeps the full measured storefront, floor stack and far shell, reducing repetitive upper stock only. Signed 10- and 12-storey retail demands publish and reopen with exact style and entrances. Undersized legal scopes still refuse atomically; broader tall-building density and Stage 1 acceptance remain open.

**Native frontage footprint bands, 2026-12-13.** The [optional measured selector](../asset-packs/settlement/site/regions/README.md#native-footprint-bands-per-frontage-group-urbanrims1130-opt-in) distinguishes narrow and broad native bodies of one abstract housing type beside two storefronts, without changing a pinned lamp or the certified road. The original group limits and actual geometry survive cold recovery; incompatible fixed stock and an exceeded transposed page budget refuse atomically. Standard, shipped Turned and the existing physical limits remain unchanged. This is control over selection, not arbitrary native resizing or a metropolitan density guarantee. The [editable Player import](../apps/client/player/examples/README.md#import-a-street-with-two-building-widths) links only this exact revision-zero edition and preserves the structured group bounds through the ordinary sketch, file export and Continue.

**Unpainted sparse settlements, 2026-12-13.** The [reviewed regional preflight](../apps/client/composition/site/README.md#reviewed-unpainted-bearing-preflight) compares actual original signed soil and native route stock across only the incident pages. A held sloped region still has no atomic method to replace the affected terrain contacts and expose an authenticated new frontage. A reservation/route candidate is not a placed settlement or a reason to mark P20 complete.

**Owned edge on untouched far ground, 2026-12-13.** An explicit [held-frontage edition](../apps/client/composition/site/README.md#publish-one-verified-held-frontage) publishes a native dry road and measured lateral attachment on two unpainted field pages in the same World/F11 reservation-use transaction. Old land and unbuilt plots keep their previous ownership. Nonlevel terrain and real connected Buildings lot publication remain open; normal flight gains no write permission.

**One reachable held dwelling, 2026-12-13.** The [parcel recipient](../apps/client/composition/site/README.md#reach-an-existing-held-dwelling-from-the-owned-frontage) uses the installed building emitter and actual apron, checks the original bedding and the supported two-height seam and atomically binds one new SDK housing shell under the existing F11 writer. This positive test does not authorize general settlement placement, interior activity, ground changes or default player-triggered publication.

**Engine-selected far premises, 2026-12-13.** The opt-in [regional qualifier](../apps/client/composition/site/README.md#choose-a-regional-settlement-before-nominating-geometry) chooses a native supported road and one reachable lot at an unpainted region's canonical edge, given only a coarse address and abstract demand. Cold reversed regional visits agree. An actual competing hold rejects the preferred footprint; a separate review of the checked alternative goes through the original claim, road and dwelling transactions, preserving the independent hold and recovering the exact heights. This does not authorize generation on flight, create an inter-region road network, grade nonlevel land, or remove the current bounded complete census. P20 remains `IN_PROGRESS`.

**Shared through boundary, 2026-12-13.** The optional [regional seam](../apps/client/composition/site/README.md#one-owned-road-across-the-regional-line) admits two reciprocal native ports on one existing explicitly owned far dry road. The two untouched source pages independently certify closed support, visible pavement and collision up to the same physical millimetre line. Both neighbor reads recover the same event, origin and exact clearance under opposite order and one/two Worker capacities. An interior aperture is not evidence of dual ownership, autonomous settlement continuation, separate terminal attachments or atomic multi-region grade changes. The outstanding locally scoped occupancy and new-owner joint still block unbounded network growth.

**Two separately reviewed terminal owners, 2026-12-13.** The [split-frontage profile](../apps/client/composition/site/README.md#separate-approved-owners-on-the-same-terminal) extends one selected shared declaration into two exclusive physical half-uses, each with its own normal F11 adoption and actual terminal geometry. A retained sibling must exactly reopen before its complement can publish. Two cold orderings retain the same native seam, preserving original terrain and claims; an old continuous through owner cannot grant overlap. This does not join independently held arbitrary regions, release the occupied-source census, fix grades or add automatic write authorization. Stage 1 remains open.

**Separate sub-cell grants, 2026-12-13.** The [incident scope](../apps/client/composition/site/README.md#independently-issued-incident-road-grants) derives neighboring grants from the same scoped seed and original two-page native survey, while giving each side its own exclusive World reservation and event history. A conflicting old whole-cell assignment and changed sibling width are rejected; the common typed terminal remains identical in opposite cold order. Separate rights do not by themselves construct either road. The optional existing F11 adapter can spend them only after both independently active grants are verified and any retained mate exactly cold-reopens. The finite source census and absence of broader unbounded routing or Earthworks still keep P20 open.

**Joint raised road and lot, 2026-12-13.** The opt-in [paired operation](../apps/client/composition/site/README.md#atomically-release-one-already-held-raised-pair)
builds one supported road and dwelling together after an explicit prior hold,
preserving the signed soil. Real readback verifies both owners and refuses
a missing member. This advances the preflight-only checkpoint above; it
does not authorize unrestricted ground edits, arbitrary multi-region networks
or camera-triggered writes. The [next manual flight slice](GOAL_DRIVEN_MIGRATION.md#continuing-a-bounded-world-from-flight)
must recover the Director's existing intent instead of inventing it. P20
stays `IN_PROGRESS`.

### P20-deps

**Locked dependency audit findings**

- **Subsystems:** Dependencies / Observability / Testing
- **Severity:** High (proposed), with runtime applicability still to be assessed
- **Status:** `OPEN`
- **Evidence:** On 2026-12-11, `npm audit --json` reported 28 affected package entries for the current lock, including three high and three critical entries in development dependencies. `npm audit --omit=dev --json` reported ten moderate entries in the OpenTelemetry dependency chain. Counts include upstream dependencies affected by the same advisory.
- **Proposed fix:** Review direct dependency upgrades together with their compatible peer and transitive versions. Confirm applicability and preserve pinned browser, build and telemetry protocols during upgrades.
- **Verification gate:** Record both audit results against the updated lock and execute `npm run verify:foundation` with the reviewed versions and browser.
- **History:** First registered as P19 on the implementation branch. The merge preserves the canonical main-branch ID P19 for metric normalization and initially moved this entry to P20. The later goal-driven merge preserves that history under P20-deps.

### P21

**Explicit null can silently select chair defaults**

- **Subsystems:** Interior pack / Provider input contracts
- **Severity:** Medium
- **Status:** `VERIFIED`
- **Failure mode:** A malformed provider assignment could request a null width, structural family or finish and produce a default chair.
- **Implemented fix:** Apply a default only when the corresponding property is absent. Validate every supplied assignment with the normal domain checker.
- **Verification gate:** The [real registry integration test](../tests/integration/assets/chair.test.ts) checks unchanged omitted defaults and an explicit null for a scalar, construction family and finish. Each explicit null fails at its original path. The focused chair suite passed all five cases.
- **History:** Found and verified on 2026-12-11 during T05. Full public assignment and form parity remain under G01/GP02.

### P22

**Generated geometry exceeds verified site boundaries**

- **Status** IMPLEMENTED · **Severity** High (proposed) · **Subsystems** Settlement, Spatial, Asset SDK
- **Evidence** [R1](../reviews/2026-12-11-goal-driven-generation.md#r1) reproduces a lamp reaching 9.1396 m across a 9 m hard boundary after commitment and cold recovery. The 1 m grid also exposes house and hall overhangs.
- **Proposed repair** Verify transformed physical extents for each candidate before publication. Keep [F01](#f01) capability claims tied to achieved geometry.
- **Verification gate** Compare independent per-owner vertices with hard volumes and survey edges across supported scales, rotations, styles and both detail levels. A mandatory pin must survive or the candidate must be refused.
- **History** Opened 2026-12-11 from measured stock output. No fix verified at intake.
- **2026-12-12 · OPEN → IMPLEMENTED.** [Measured reservations](https://github.com/Fleynaro/Scenurgy/commit/b0555cdad67bc6852dd96c6451fc412441e1f46a) enforce the projected envelope of both mesh levels before commitment and on cold verification. [Tests](../tests/integration/settlement/site-reservations.test.ts) inspect per-owner vertices over scales and turns. The overhang of a pinned body also steers the applicable terrain patches. Conservative rectangular envelopes can reject a tight irregular silhouette.

### P23

**Equivalent hard goals can activate different mandatory checks**

- **Status** IMPLEMENTED · **Severity** High (proposed) · **Subsystems** Semantic, Solver
- **Evidence** [R2](../reviews/2026-12-11-goal-driven-generation.md#r2) reproduces a logical witness with a missing downstream measurement for a derived marker. Repeating that marker as a root correctly refutes the same candidate. A separate conjunction probe also loses activation.
- **Proposed repair** Propagate guaranteed interfaces to a bounded fixed point. Normalize only trusted positive entailments. Preserve all rule supports as required by [F04](#f04).
- **Verification gate** Compare direct, derived and conjunctive forms against false, unknown and true evidence, reordered triggers and independently removed supports. Assert the same mandatory checks on every equivalent input.
- **History** Opened 2026-12-11 with an independent catalog and actual logical sessions. No invalid World publication demonstrated for this issue.
- **2026-12-12 · OPEN → IMPLEMENTED.** [Positive closure](https://github.com/Fleynaro/Scenurgy/commit/da1d7bdc0740a4c5353958145abd622d76c27017) propagates guaranteed interfaces and records separate supports for both directed endpoints. [Regressions](../tests/unit/constructive-goals.test.ts) exercise true, false and missing evidence. Nontrivial constructive disjunctions remain unsupported.

### P24

**Multiple valid facing exceptions prevent read-only reuse**

- **Status** IMPLEMENTED · **Severity** High (proposed) · **Subsystems** Furnishing, Solver, World
- **Evidence** [R4](../reviews/2026-12-11-goal-driven-generation.md#r4) reproduces an existing-only request for one table returning IncompleteContext after two chairs were explicitly turned away. Live and recovered journals preserve the poses.
- **Proposed repair** Rebind authorized directed exceptions at the committed revision under [F03](#f03) and [F04](#f04). Keep unrelated defaults and access checks active.
- **Verification gate** Exercise one and two exceptions plus an ordinary third seat under renamed roles. Verify exact identities, unchanged poses and receipt-only revision stability on both live and recovered journals.
- **History** Opened 2026-12-11 on the stock furnishing path. No fix verified at intake.
- **2026-12-12 · OPEN → IMPLEMENTED.** [Scoped orientation evidence](https://github.com/Fleynaro/Scenurgy/commit/c9690d3936b79d8af53992baf1637091577449ab) preserves authorized reversals by pair and rule. [Cold read-only regressions](../tests/integration/generation/furnishing-evidence.test.ts) cover two reversed users plus a third ordinary seat, renamed roles and a contradictory direction. Legacy membership alone cannot establish the earlier authority.

### P25

**Motion Gallery module names collide under Windows resolution**

- **Status** OPEN ? **Subsystems** Player tooling, TypeScript, Vite
- **Evidence** On the case-insensitive Windows worktree, the [motion editor's](../apps/client/gallery/motion/Editor.tsx) extensionless import of `./Composition` resolves to the [composition transform](../apps/client/gallery/motion/composition.ts). Repository TypeScript reports TS1149/TS2305 and the dev optimize scan reports a missing `Composition` export. The targeted Composer production build used a local exact-file alias for this import.
- **Verification gate** Confirm both the motion panel and its transform resolve by distinct basenames. Run the affected TypeScript, Gallery composition test and unmodified Vite resolver on Windows.

## Cross-cutting risk coverage

The main plan's risk table is covered without duplicating issues: solver complexity → [F07](#f07), [F13](#f13); overrides → [F04](#f04); future feasibility → [F06](#f06); coupled builders → [F05](#f05); concurrency/continuity → [F11](#f11), [N02](#n02), [N06](#n06); save compatibility → [F12](#f12), [N05](#n05); bespoke actions → [P06](#p06); procedural humans → [P02](#p02); device budgets → [P03](#p03), [N07](#n07); remote code → [P04](#p04); telemetry → [P05](#p05); infeasible/duplicate LLM commands → [F13](#f13), [F11](#f11), [N08](#n08). Open library/API choices in the main plan are design tasks, not automatically defects; register a new issue if investigation exposes a concrete failure or risk.

The [basic spatial layout plan](SPATIAL_LAYOUT_PLAN.md#8-critical-issues-and-deliberately-deferred-complexity) refines existing F05/F06/F07/F11/F13 and N02/N06/N07 contracts with explicit shape semantics, bounded dependency scopes, shared boundary/ownership records, open/closed frontiers and schedule-independent chunk preparation. Its [SL01–SL10 gates](SPATIAL_LAYOUT_PLAN.md#7-implementation-scope-and-regression-gates) supplement the existing verification gates. No new independent issue or status transition is asserted: broader F07/F13 scalability/expressibility remain OPEN; accepted critical designs remain DESIGN_ACCEPTED until implementation and verification.


The [builder architecture plan](BUILDER_ARCHITECTURE_PLAN.md#12-risk-resolution-and-verification) defines the P09/P10 interoperability and cache-safety gates. B15 extends B01–B14 with the P12 authored-content fixture.

### December 2026 plan review

| Counterexample or conflict | Correction in the governing plan | Executable gate |
| --- | --- | --- |
| The semantic companion calls the generation coordinator the only commit path. Runtime commands also mutate World. | GenerationCoordinator validates proposals. The single World writer serializes every authoritative command. A duplicate uses the canonical intent hash independently of its internal attempt revision. [F11 contract](SEMANTIC_LAYER_PLAN.md#113-serial-commit-fencing-and-retry-f11) | Semantic case 14, G11, two browser tabs and crash-after-commit |
| A refuted branch and a timed-out sibling can be reduced to a false global proof. | Record uncovered domains and unknown branches through parent choices and independent checks. Refute only with an exhaustive proof or root contradiction. [F05/F13 result semantics](SEMANTIC_LAYER_PLAN.md#74-result-semantics) | Semantic cases 5/16, G04 |
| The generic Tavern example hard-creates staff, conflicting with abandoned venues and the catalog's guarded staffing rule. | Scope structure to the selected service family and population to an eligible staffing policy or explicit role. [F03/F04 rule example](SEMANTIC_LAYER_PLAN.md#51-rule-semantics) | G02/G03, empty venue versus explicitly staffed venue |
| Corners in a concave lot, three samples along a path, or graph adjacency through a sealed door can appear feasible. | Specify geometry target, coverage, contact and final swept profile. Check the changed artifact after smoothing, meshing and terrain composition. [Spatial evidence](SPATIAL_LAYOUT_PLAN.md#24-evidence-for-hard-spatial-predicates) | SL01/SL03/SL04, B03/B06, G06–G09 |
| A cached route survives a gate closure or a restore. | Expose witnessed revision/tick assumptions, retain protected reservations, require fresh evidence for current use. [P11](#p11) | E2E-001-H/O, G12, N06 actual crossing later |
| Two individually feasible promises can require the same exclusive parcel. A moving obstruction can also change between verification and commit at the same durable revision. | Jointly verify coexisting witnesses or certify their independence. Bind transient observations to their own time and authority at effect. [F06](SEMANTIC_LAYER_PLAN.md#111-commitment-scope-and-deferred-obligations-f06) · [F10/F11](SEMANTIC_LAYER_PLAN.md#311-variable-ownership-and-lifetime-f10) | G11/G12, closed parcel and moving-obstruction variants |
| Names and style weights can choose another setting or spawn a second individual. | Add the scoped catalog/design/subject contract to the semantic, builder, catalog and ECS plans. [P12](#p12) | B15, G05/G11/G15 |
| M3's small settlement and M5's first director gateway leave no deliverable milestone for a complete generator. | Establish a direct JSON entry point and dependency-ordered Stage 1 release spanning M0–M3. Preserve the accepted narrative ADR and distinguish static and action-level portions of its fixtures. [Roadmap](IMPLEMENTATION_PLAN.md#18-implementation-roadmap) · [Stage 1 release gate](STAGE_1_WORLD_GENERATOR_PLAN.md#9-implementation-order) | Five positive world fixtures, G01–G16 and browser acceptance |

These refinements use existing F/N/P records where the failure already has an owner. The original semantic, narrative and river-city counterexamples remain regression specifications.

**Documentation checks on 2026-12-10.** Parsed all Markdown link targets/anchors and fenced JSON in the 13 documents. Reconciled the index, entry statuses and inventory for all 33 issues. Checked the directed dependencies of T01–T11 and the G01–G16 test groups. Checked the director fixture's role/shape references, twelve distinct house footprints, bridge approach, stair rise range and dungeon cycle/cut-room arithmetic. Compared the three original stress specifications and the adopted F/N decision rows with the previous repository baseline. These checks validate the written fixtures. Engine tests, screenshots and device measurements await implementation.

### Stage 1 integration review after f514214

| Counterexample in the updated plans | Implementation decision and regression |
| --- | --- |
| Launcher randomizes a seed while the example command and checkpoint have no seed contract. A late translation can overwrite an edited scope. | Pin the seed at World creation, validate the optional assertion, preserve it in forks, fence translation by the current draft and lock. GP01/GP02 and G01/G11/G15. [Gateway](STAGE_1_WORLD_GENERATOR_PLAN.md#3-director-contract) · [F09](#f09) · [P15](#p15) |
| A retired intact mesh or optical result arrives after fracture or repaint. The actor sees through unready space or the old collider returns. | Version derived resources, invalidate only affected coverage when publishing the new facts and require a coherent activation barrier. G17–G23/MAT04 use one cross-chunk fixture with delayed workers, a cold restart and independent probes. [Window fixture](STAGE_1_WORLD_GENERATOR_PLAN.md#cross-system-window-fixture) · [P13](#p13) · [P14](#p14) · [P16](#p16) |
| The same bounds code can walk millions of absent cells, or a solver can occupy the last worker while waiting for a specialist. An installed pack can require a hand-edited form. | Pair the 1/100 km sparse fixtures, schedule a yielding one-worker solve, and install a new walkway pack composed with existing landings through public exports. G05/G13/G14/G16/G24, SL09 and GP02. [Chunk protocol](STAGE_1_WORLD_GENERATOR_PLAN.md#6-parallel-chunks-streaming-and-rendering) · [Extension test](STAGE_1_WORLD_GENERATOR_PLAN.md#independent-pack-installation-test) |
| Two suites reuse an ID, or release verification approves its own new image. | Require independent suite/ID/assertion evidence and make aggregate comparison read-only. Record the selective negative controls under [P17](#p17). |

### Stage 1 contract review

On 2026-12-11, targeted Node 24.22.3 probes against [0b40706](https://github.com/Fleynaro/Scenurgy/commit/0b4070679680c9fb253edf58a1ad199fe46305aa) and [ecf788b](https://github.com/Fleynaro/Scenurgy/commit/ecf788b8e5249eb6af19f45accae69aac164ff5a) reproduced the following gaps. These checks used the actual admission, logical solver and in-memory writer modules. They do not establish behavior of the future integrated coordinator, browser storage or mobile runtime. Port the [reproduction cases](STAGE_1_WORLD_GENERATOR_PLAN.md#before-integrating-the-first-builders) to pinned CI.

| Finding | Observation |
| --- | --- |
| [F03](#f03) | A shared fresh ID for two roles naming one subject raised a duplicate-ID error. Separate IDs produced `Refuted`. |
| [F11](#f11) | Two attempts for one command were admitted. Cancelling one returned true, yet the other could publish. Omitting `expectedRevision` failed admission. An existing-only logical witness with no events failed the writer's nonempty-batch check. |
| [P19](#p19) | At a ±0.35 m limit, ±35 cm and ±350 mm failed. With a wider grant both normalized to 0.35000000000000003 m and hashed differently from 0.35 m. |

Controls passed for completed-command redelivery, explicit stale revision and a genuinely excessive 351 mm bound. The remaining F06, P13 and P03 changes define required evidence for later tests.

**Stage 1 composition review (2026-12-11).** At branch baseline `5d22d00` the finite layout host shares admission, roles and transaction verification, but each recipe supplies a fixed role set, request reader and relation edges. The specialist graph planner receives already-resolved producer keys. [ADR 0003](adr/0003-demand-led-composition.md) identifies the missing connection between existing rule, producer and scheduler contracts, adds same-lock positive/negative controls and preserves cold compatibility. This refines the existing [F03](#f03)–[F05](#f05), [P09](#p09) and [P10](#p10) gates; it does not close them or change [F02](#f02), [F07](#f07) or [F08](#f08).

## Change log

- 2026-12-14 — [N06](#n06), local risk only: [Levels camera handoff](../tests/browser/levels-interactions.spec.ts) allowed closing a gate through the parked walk capsule. [Phased sliders](../tests/integration/physics/mechanism-contacts.test.ts) could report a terminal leaf position as safe at nonzero initial travel. Preserve occupied positions during inspection, recheck active sweeps on admission and share output phase evaluation across poses and contact checks. This same-frame repair does not confer general cross-frame traversal or change the issue status.

- 2026-12-12 — Added [industrial geometry and record counts](../asset-packs/buildings/industrial/verification.md#preset-inventory) to [P03](#p03). The physical phone gate remains open. No status or count changed.

- 2026-12-12 — F01 moved from OPEN to IN_PROGRESS. P22, P23 and P24 moved from OPEN to IMPLEMENTED with [production-path regressions](GOAL_DRIVEN_MIGRATION.md#mixed-scale-checkpoint). P20 remains IN_PROGRESS. OPEN 21, DESIGN_ACCEPTED 17, IN_PROGRESS 3, IMPLEMENTED 3, VERIFIED 2, total 46.
- 2026-12-11 — Registered [P22](#p22), [P23](#p23) and [P24](#p24) as OPEN following the [goal-driven review](../reviews/2026-12-11-goal-driven-generation.md). Added evidence to F01 and P20 without changing their statuses. OPEN 25, DESIGN_ACCEPTED 17, IN_PROGRESS 2, VERIFIED 2, total 46.
- 2026-12-11 — P20 advanced from DESIGN_ACCEPTED to IN_PROGRESS. [Recovery evidence](GOAL_DRIVEN_MIGRATION.md) includes the new empty-role request, independent provider substitutions, lifetime checks and outstanding migration gates. The count remains 43.

- 2026-12-11 — Merged both P20 records. The main-branch generation issue keeps P20. The independent Stage 1 dependency finding retains its historical identifier with the suffix P20-deps. Both histories and outstanding gates remain active.

- 2026-12-11 — Added P20 and adopted goal-driven generation / anti-specialization requirements; no implementation or verification status claimed.

| Date | Change | Evidence |
| --- | --- | --- |
| 2026-12-10 | Initial centralized inventory; preserve 13 F findings and 8 N findings, import P01–P06. Six previously approved design repairs retained as DESIGN_ACCEPTED; remaining 21 items OPEN. | [Original semantic review](SEMANTIC_LAYER_STRESS_TESTS.md#findings-and-proposed-decisions), [narrative review](NARRATIVE_DIRECTOR_STRESS_TESTS.md#5-new-findings-and-recommended-repairs), [main plan risks](IMPLEMENTATION_PLAN.md#20-risks-open-decisions-and-deferred-work), [accepted repair commit](https://github.com/Fleynaro/Scenurgy/commit/942634ca0fdab440670622d44daee24349ecdb2d) |
| 2026-12-10 | P01 corrected and verified for documentation scope; AGENTS.md aligned with current architecture and mandatory issue tracking. OPEN 20, DESIGN_ACCEPTED 6, VERIFIED 1. | [Updated AGENTS.md](../AGENTS.md), [P01](#p01) |
| 2026-12-10 | N01–N08 adopted as architectural contracts; OPEN → DESIGN_ACCEPTED. Existing F/P statuses unchanged. OPEN 12, DESIGN_ACCEPTED 14, VERIFIED 1. No runtime implementation or test evidence. | [Engine plan](IMPLEMENTATION_PLAN.md), [semantic plan](SEMANTIC_LAYER_PLAN.md), [adoption ADR](adr/0001-narrative-execution-and-continuity.md), [narrative regression gates](NARRATIVE_DIRECTOR_STRESS_TESTS.md) |
| 2026-12-10 | Basic declarative spatial layout and parallel-chunk contract documented; existing issue statuses/counts unchanged. No runtime verification. | [Spatial plan](SPATIAL_LAYOUT_PLAN.md), [engine §8](IMPLEMENTATION_PLAN.md#8-spatial-planning-semantic-fields-and-streaming) |
| 2026-12-10 | Added entity/ECS risks P07–P08 as OPEN. OPEN 14, DESIGN_ACCEPTED 14, VERIFIED 1. No runtime implementation or executed tests. | [Entity/ECS plan](WORLD_ENTITY_ECS_PLAN.md), [P07](#p07), [P08](#p08) |
| 2026-12-10 | Builder architecture integrated; P09–P10 added as DESIGN_ACCEPTED. OPEN 14, DESIGN_ACCEPTED 16, VERIFIED 1. No runtime implementation or tests. | [Builder architecture](BUILDER_ARCHITECTURE_PLAN.md), [P09](#p09), [P10](#p10) |
| 2026-12-10 | E2E-001 cross-subsystem thought experiment added; P11 registered as OPEN. OPEN 15, DESIGN_ACCEPTED 16, VERIFIED 1. No other status transitions; no executable tests run. | [E2E-001](tests/E2E_001_RIVER_CITY_COURIER.md), [P11](#p11) |
| 2026-12-10 | Reviewed the governing plan, subsystem plans, both stress suites, ADR 0001 and E2E-001. Added P12 as DESIGN_ACCEPTED. OPEN 15, DESIGN_ACCEPTED 17, VERIFIED 1. Existing issue statuses preserved. | [Review findings](#december-2026-plan-review) · [ADR 0002](adr/0002-setting-content-and-first-generator.md) · [Stage 1 handoff](STAGE_1_WORLD_GENERATOR_PLAN.md) |
| 2026-12-10 | Added P13 as OPEN; proposed prepared fracture, local damage and support-aware rigid groups. OPEN 16, DESIGN_ACCEPTED 17, VERIFIED 1. No runtime tests or other status transitions. | [Destruction plan](DESTRUCTION_PLAN.md) · [P13](#p13) |
| 2026-12-10 | Added P14 as OPEN; proposed semantic vision and V01–V13 gates. OPEN 17, total 35; previous statuses preserved. No runtime verification. | [Vision plan](SEMANTIC_VISION_PLAN.md) · [P14](#p14) |
| 2026-12-10 | Owner requires Stage 1 builder-owned optics, attachment/support, fracture preparation and LOD plus basic vision/damage execution. Added mandatory G20–G23 and aligned companion milestones. P13/P14 remain OPEN for full implementation/verification; no runtime evidence or count change. | [Stage 1](STAGE_1_WORLD_GENERATOR_PLAN.md#builder-owned-construction-optics-fracture-and-lod-mandatory) · [P13](#p13) · [P14](#p14) |
| 2026-12-10 | Owner requires mobile responsiveness as a fundamental design/release requirement. Added Stage 1 G24, explicit worker/main-thread split, bounded activation/transfer work and physical-device gates; expanded P03/P05 mitigations. Statuses/counts unchanged; no runtime measurements yet. | [Performance requirement](IMPLEMENTATION_PLAN.md#fundamental-requirement--performance-and-responsiveness-on-weak-devices) · [G24](STAGE_1_WORLD_GENERATOR_PLAN.md#mobile-performance-contract-mandatory) · [P03](#p03) · [P05](#p05) |
| 2026-12-10 | Added procedural GUI/Studio plan and Stage 1 UI01–UI07. Registered P15 as OPEN; OPEN 18, total 36; other statuses unchanged. No runtime verification. | [GUI plan](GUI_PLAN.md) · [P15](#p15) · [Stage 1](STAGE_1_WORLD_GENERATOR_PLAN.md) |
| 2026-12-10 | Material/appearance architecture added; P16 registered as OPEN, OPEN 19, total 37; prior statuses unchanged. Stage 1 MAT01–MAT08 extend existing gates; no runtime tests executed. | [Materials plan](MATERIALS_PLAN.md) · [P16](#p16) |
| 2026-12-10 | Reviewed all twelve changes after `a26430e` through `f514214`. Refined the Stage 1 handoff and added P17 as OPEN. OPEN 20, DESIGN_ACCEPTED 17, VERIFIED 1. Runtime and device evidence remain pending. | [Integration review](#stage-1-integration-review-after-f514214) · [P17](#p17) |
| 2026-12-10 | Clarified Stage 1 physics foundation and P13 preparation wording; registered P18 as OPEN. OPEN 21, DESIGN_ACCEPTED 17, VERIFIED 1. No runtime tests or other status changes. | [Physics plan](PHYSICS_PLAN.md) · [P18](#p18) · [Stage 1](STAGE_1_WORLD_GENERATOR_PLAN.md) |
| 2026-12-11 | Clarified F03, F06, F11, P03 and P13. Registered P19 as OPEN. OPEN 22, DESIGN_ACCEPTED 17, VERIFIED 1, total 40. No existing issue changed status. | [Contract review](#stage-1-contract-review) · [P19](#p19) |

### Stage 1 implementation start (2026-12-10)

The [T01 foundation commit](https://github.com/Fleynaro/Scenurgy/commit/ca017089a6be8a18e74dcc5ef5768c885f003f75) introduces workspace tooling, initial telemetry, independent fixture checks and a Babylon/Havok browser probe. The [first CI run](https://github.com/Fleynaro/Scenurgy/actions/runs/48597391586) installed dependencies and Chromium but stopped at TS2769 in the Playwright configuration; subsequent code corrects the option placement. This is preliminary implementation evidence relevant to P03, P05, P17 and P18, not a complete repair or verification of those issues. No inventory status changed. Track remaining T01 checks in [implementation status](STAGE_1_IMPLEMENTATION_STATUS.md).

The [second foundation CI run](https://github.com/Fleynaro/Scenurgy/actions/runs/48597757415) passed strict TypeScript and exposed 11 lint errors. The follow-up fixes them without changing the strict lint policy. No gate is verified yet.

[Foundation CI run 5](https://github.com/Fleynaro/Scenurgy/actions/runs/48598920114) passed typecheck, lint, documentation checks, 15 Vitest cases and production build. Browser trace identified invalid seed parsing and ambiguous status selection; corrected in the follow-up. The 5.19 MB minified initial bundle is evidence relevant to P03; switch to granular Babylon imports and lazy renderer loading and remeasure rather than suppressing the size warning. Dependency lock committed; no release gate is marked verified.

[Foundation CI run 6](https://github.com/Fleynaro/Scenurgy/actions/runs/48599551469) confirmed locked installation, static and Vitest suites, build, and a 42.07 kB minified shell with a 1201.52 kB deferred renderer. Browser trace showed correct worker correlation followed by Havok WASM delivery failure in Vite dev. Preserve Physics V2; exclude only Havok prebundling and exercise both dev and built delivery paths. P03/P18 remain unverified.

[Foundation CI run 7](https://github.com/Fleynaro/Scenurgy/actions/runs/48600166554) passed all then-current static, Vitest and dev/production browser checks. Actual capture inspection and physics contact heights are recorded in [implementation status](STAGE_1_IMPLEMENTATION_STATUS.md#first-passing-end-to-end-foundation-candidate). This is T01 evidence, not complete P03/P05/P17/P18 resolution. Run 8 exposed a directory-link false positive; corrected by normalizing trailing separators. Preserve issue inventory/statuses until full corresponding gates pass.

[Foundation CI run 13](https://github.com/Fleynaro/Scenurgy/actions/runs/48603007715) passed 16 Vitest and eight browser tests, including cold menu, keyboard focus, cosmetic preference persistence and standalone Studio on both delivery paths. Reviewed original captures found desktop density and contact-shadow issues; corrections await fresh review. Added opt-in official OTLP trace/log/metric export, local LGTM stack and exact dependency lock, plus HTTP receiver/failure tests and explicit fixture evidence replay. Relevant to P03/P05/P15/P17/P18; no complete release gate/status change claimed.

[Verified candidate 9f2f583](https://github.com/Fleynaro/Scenurgy/actions/runs/48605503430) passed 26 Vitest, eight dev/production Playwright cases, both positive and deliberately failing replay controls, and actual local OTLP HTTP signal/failure tests. The browser evidence and reviewed screenshot hashes are in [implementation status](STAGE_1_IMPLEMENTATION_STATUS.md#verified-code-candidate-9f2f583--gui-otlp-and-deterministic-contracts). Software-rendered timing samples increased after shadows and require controlled GPU/mobile profiling (P03); collector deployment and browser opt-in transport remain unverified (P05). One-shot Studio preview and initial deterministic codec do not close P15/P17 or the semantic-generation issues. Preserve issue inventory and statuses until required gates pass.

[T02 boundary candidate b6891e5](https://github.com/Fleynaro/Scenurgy/actions/runs/48609881421) passed 39 Vitest, eight browser cases and positive/negative replay. Strict JSON admission detects duplicate fields and exact paths, catalog metadata resolves exact pins/scoped aliases and rejects type cycles, and the shared gateway admits the full river-town c1–c12 request into typed IR without provider execution or mutation. This is partial evidence for F03/F10/P12/P17, not a complete solver, subject binding, durable generation, or release proof. Gateway branch coverage (69.48%) is below the critical-kernel target; full schema/rules/authority and pack byte verification remain pending. See [T02 evidence](STAGE_1_IMPLEMENTATION_STATUS.md#verified-t02-boundary-candidate-b6891e5). No inventory status transition is asserted.

[T02 boundary candidate cb18bc3](https://github.com/Fleynaro/Scenurgy/actions/runs/48615251326) passed 50 Vitest, eight browser cases and positive/negative replay. Scoped rule/quantifier/override admission retains effect and lexical binding identities (F03/F04/F10); sparse field/graph normalization preserves unknown cells and symbolic topology (F05/F06). Actual gateway OTLP phase spans and error classification were verified without raw input export (P05). Immutable admitted IR and actual byte-digest verification establish prerequisites for F11/P12/P17, not the complete fixes. Gateway branch coverage is 78.38%, below the critical-kernel floor. Authored design/subject compatibility is implemented separately and awaits its candidate verification. See [T02 evidence](STAGE_1_IMPLEMENTATION_STATUS.md#verified-t02-boundary-candidate-cb18bc3). Preserve unresolved issue statuses and inventory; no release or solver gate is closed.

[T03 candidate bc064b6](https://github.com/Fleynaro/Scenurgy/actions/runs/48619864155) passed 67 Vitest and eight browser cases. Pinned manifest and polygon admission strengthen boundary checks; persistent identity/subject and bidirectional relation indexes, exact revision/writer/cancellation checks, atomic in-memory dedup and pure replay are partial F03/F06/F11/P12 prerequisites. Same-revision subject competition, lost reply, stale writer, cancel during verification and tombstone replay are exercised. Scope closure evidence is a subsequent increment; physical/transient precondition verification, protected obligations and persistent recovery remain unimplemented. No full issue verification or inventory transition is asserted. [Evidence](STAGE_1_IMPLEMENTATION_STATUS.md#verified-t03-identity-and-transaction-candidate-bc064b6).

[T04 candidate 5d2d301](https://github.com/Fleynaro/Scenurgy/actions/runs/48621953705) passed 79 Vitest, eight browser cases and full foundation verification. Read-only scoped queries and observation-epoch fencing strengthen F06/F11/N03 prerequisites. Finite search and typed quantification distinguish witnessed, refuted and unresolved evidence, including incomplete membership; partial F03/F04/F06/F10 evidence only. The subsequent worklist propagation candidate awaits verification. Actual role/domain/provider integration, guarded derivations, numeric intervals, specialist and worker execution, durable persistence and real physical barriers remain open. Search branch coverage 88.88% and evaluator 85.18% are below the critical-kernel target. [Evidence](STAGE_1_IMPLEMENTATION_STATUS.md#verified-t04-finite-feasibility-candidate-5d2d301). No inventory status transition is asserted.

[T04 candidate 90198ce](https://github.com/Fleynaro/Scenurgy/actions/runs/48624083939) passed 90 Vitest and eight browser cases with full foundation verification. Branch-local rebuild, dynamic MRV, finite narrowing and conservative unit-aware interval propagation strengthen F03/F04/F10. Tier scoring counts logical preference IDs once and preserves unmeasured evidence. Subsequent local-rule grounding and policy comparison fencing await verification. This is partial evidence only: actual World role bindings, recursive rule closure, default defeat, unified objective search, worker/specialist integration and joint physical witnesses remain open. Interval branch coverage is 87.67%; the final critical kernel floor is not met throughout. [Evidence](STAGE_1_IMPLEMENTATION_STATUS.md#verified-t04-branch-propagation-and-numeric-candidate-90198ce). No issue status transition is asserted.

[T04 candidate 538c03f](https://github.com/Fleynaro/Scenurgy/actions/runs/48626492450) passed 100 Vitest and eight browser cases. Scoped role enumeration and admitted hard-expression evaluation over finite candidate bindings strengthen F03/F04; scalar defaults retain precedence and support provenance, and objective search distinguishes complete ranking from best-found evidence (F04/F10). Automatic provider/spatial discovery, recursive closure/default defeat, catalog overrides, actual physical verification and worker integration remain open. Session coverage is 83.09% lines/80% branches, below final critical-kernel targets. The subsequent committed-World rule fixture awaits verification. [Evidence](STAGE_1_IMPLEMENTATION_STATUS.md#verified-t04-role-and-objective-search-candidate-538c03f). No issue status transition is asserted.

### Local verification on 2026-12-11

Identity narrowing, cumulative rule work and keyed soft ties strengthen F03, F04, F07 and F09. The Windows foundation run passed 106 Vitest cases and eight Playwright cases. Loopback OTLP evidence supports P05 and the replay controls support P17. Release gates and physical-device evidence remain open. Recorded [P20-deps](#p20-deps) from separate full and production-only npm audit results. [Implementation evidence](STAGE_1_IMPLEMENTATION_STATUS.md#local-t04-identity-cuts-rule-budgets-and-seeded-ties).

Logical attempt cancellation now discards provisional rankings and has a distinct trace outcome. The regression suite checks cancellation before work, across yields and during trusted callbacks. This covers the solver's contribution to cancellation under F11. The coordinator and World gates remain open. [Cancellation evidence](STAGE_1_IMPLEMENTATION_STATUS.md#local-t04-cooperative-cancellation).

Added the bounded dependency projection and strongly connected component plan under F05. Independent reachability and edge checks passed. Geometry feedback, execution and final verification remain open. [Specialist planning evidence](STAGE_1_IMPLEMENTATION_STATUS.md#local-specialist-dependency-planning).

The browser foundation probe now uses one persistent compute worker with bounded reservations, cancellation and watchdog recovery. Both Chromium profiles verified actual worker lifetime. F11 still requires World-aware fencing, and P03 still requires the physical-device workload. [Compute transport evidence](STAGE_1_IMPLEMENTATION_STATUS.md#persistent-browser-compute-transport).

Merged the updated main-branch register with the implementation evidence. Both original issue entries survive under P19 and P20. OPEN 23, DESIGN_ACCEPTED 17, VERIFIED 1, total 41. No resolution status changed during the merge.

Moved [P19](#p19) to IN_PROGRESS after verifying exact decimal bounds on the public gateway. OPEN 22, DESIGN_ACCEPTED 17, IN_PROGRESS 1, VERIFIED 1, total 41. Form parity and historical normalization policies remain pending.

Verified shared fresh reservations for F03 using the public gateway, logical solver and in-memory journal. The first-named-subject regression now publishes one genesis with two bindings. The broader capacity and integrated provider gates retain their existing status.

Verified the omitted-revision F11 regression through public admission and the in-memory writer. An unchanged omitted-revision command binds anew at R1 under the same hash after its R0 proposal is rejected. Explicit zero stays a precondition, and neither stale certificate can publish. Receipt-only writes, command-wide cancellation and historical lock matching remain open.

Added F06 commitment-group admission. The shared JSON and TS path rejects bad root membership and only considers partial delivery with an exact optional group grant. Required-route closure and durable reservations retain their existing status.

Added the F11 in-memory command claim barrier. Matching active redelivery now reports progress without receiving another dispatch handle. The suspended-verifier test checks active and completed conflicts and reopened terminal deduplication. Attempt retirement retains the hash for retry. Command-wide terminal cancellation and the independent command cursor remain pending.

The in-memory journal now stores successful receipt-only results independently of event batches. The paired checkpoint regression preserves receipt prefixes at the same World revision and returns historical bindings after destruction. Command-wide cancellation, read-only fork prefixes and IndexedDB recovery retain their existing status. [Receipt evidence](STAGE_1_IMPLEMENTATION_STATUS.md#pre-t05-receipt-only-success).

Both F11 cancellation race orders now serialize in the in-memory writer and reopen with one terminal receipt per command. A cancelled command fences a previously checked attempt and its suspended replacement. Public historical redelivery reports the recorded winner. Read-only fork prefixes, changed catalog policy and IndexedDB crash recovery remain open.

The in-memory fork fixture now checks separate parent receipt prefixes at a shared revision. Child replay rejects the wrong saved cursor and the mutable child rejects inherited identities and parent attempts. Historical catalog eligibility and browser recovery remain open.

The in-memory writer now fences earlier work at an authorized catalog change and preserves the admission lock in history. Redelivery after a lost reply reuses the prior metadata and canonical hash while new generation needs the active lock. Paired replay restores the new lock, the old outcome and the late cancellation under its original lock. Browser recovery and durable retention of historical catalog artifacts remain open.

The F06 coverage check now promotes required prerequisites in an admitted request and distinguishes actual route evidence from a future witnessed crossing. The independent cave stays pending under the scoped grant. This validates timing policy over a checked projection. Constructive geometry and protected reservations retain their open status.

The [planar witness check](STAGE_1_IMPLEMENTATION_STATUS.md#pre-t05-exclusive-planar-witness) verifies a constructive 42 m² allocation and proves the 40 m² capacity contradiction. This covers the geometry of exclusive planar footprints. Durable protection and wider spatial and route evidence remain open.

The [cottage in the compound river site](STAGE_1_IMPLEMENTATION_STATUS.md#cottage-in-the-compound-river-site) adds independent static evidence for a single real shell, parcel, and entrance route. The city-scale and multi-storey fixture, broader deferred obligations, and post-activation readiness stay open.

The [two-storey hall](STAGE_1_IMPLEMENTATION_STATUS.md#two-storey-hall-a-real-aperture-and-a-joined-route) adds an exact static vertical-route witness backed by both render and native collision geometry. The full river-town, mobility, linked residency and furniture commitments retain their separate acceptance gates.

The [two-bank crossing](STAGE_1_IMPLEMENTATION_STATUS.md#two-bank-bridge-crossing-and-a-shared-finite-composition-host) measures actual deck and landing joins and exercises two installed fixture recipes through a shared transaction host. It does not close broad ambient occupancy, mixed-provider search or runtime crossing readiness.

Exclusive planar claims now persist through the in-memory World writer and paired recovery. The feasible floor layout retains its original revision, catalog and witness address, and a conflicting claim cannot consume the reserved area. The general deferred-obligation lifetime and bridge-closure gates remain open.

F04 now has an executable binding-scoped catalog effect replacement with immutable original rules. Hard aliases intersect, and a cold solve reproduces the result of rebuilding after a failed binding. Recursive closure and default defeat retain their open status.

The [role snapshot evidence](STAGE_1_IMPLEMENTATION_STATUS.md#t04-detached-role-facts) demonstrates exact scoped identity reads across serialization, including fresh-ID misses, tombstones and writer fencing. This is an input dependency for F03, F07 and G24. Worker-side semantic execution and measured mobile limits remain open.

The [browser logical workload](STAGE_1_IMPLEMENTATION_STATUS.md#t04-real-browser-logical-worker) executes real finite search in the existing persistent worker. The same realm handles valid and contradictory requests and rejects a forged request hash. This supports F07 and G24 transport verification. Full worker coordination, real-device measurements and the provider workload remain open.

The [public SDK contract](STAGE_1_IMPLEMENTATION_STATUS.md#t05-public-construction-and-geometry-boundary) now validates construction identities, material ranges, contact and fracture references, LOD declarations and measured CPU geometry. This supports F12, G20 and G23 structurally. Concrete pack behavior, optical and physical evidence and renderer obligations remain open.

The [pinned registry](STAGE_1_IMPLEMENTATION_STATUS.md#t05-pinned-provider-registry) checks scoped metadata independently of installed code and rejects a modified prepared recipe before rebuilding it. This covers linked operation identity for F12 and G05/G16. Retention and independent loading of distributed pack artifacts remain open.

The [joinery chair fixture](STAGE_1_IMPLEMENTATION_STATUS.md#t05-joinery-chair-construction) measures actual stock joins, floor contacts and stable part mappings at its CPU boundary. This supports F12 and the G20/G23 construction prerequisites. Browser rendering, physical activation, optical queries and local damage still need their own evidence.

The [Studio chair review](STAGE_1_IMPLEMENTATION_STATUS.md#t05-real-chair-preview-and-visual-review) adds real PBR output and isolated near/far evidence for the first interior builder. Both Chromium profiles retain the same recipe and part count between levels. Runtime World picking, physical activation, optical queries and fracture remain open.

### Integrated player and scoped assignments (2026-12-11)

**Resolved · delayed physical contacts in dense surveys.** A placed endpoint fixes its mate’s location and facing. Using the mate’s original parcel size as its remaining search domain allowed unrelated branches to consume the entire placement allowance before discovering a blocked contact. [Placement](../asset-packs/settlement/site/solve.ts) now checks forced mates first. The [spatial regression](../tests/integration/settlement/site-spatial.test.ts) covers this ordering under a fixed budget. On a separate 34 × 34 survey with 66 declared roles and 13 inferred supports, two of six seeds completed before the change and all six completed afterwards. Each success passed the public gateway, checkpoint readback and both detail builds. Exhausting a search budget remains an unresolved outcome.

**Resolved · launch during preset admission.** Opening a file with the current seed and immediately submitting could create the previous world while its replacement was loading. The [player](../apps/client/player/entry.ts) now fences launches for the active file or example read. Later edits supersede that read, and an older completion cannot enable a newer draft. The [browser regression](../tests/browser/player-presets.spec.ts) holds the file read across a submit and a subsequent edit.

The [current evidence](STAGE_1_IMPLEMENTATION_STATUS.md#playable-checkpoint--2026-12-12) extends F03, F04, F05 and F11. A registered program can bind by type to roles named differently in each request and chain direct obligations. The construction projection uses the same local rule grounder for known assigned members. Independent reference checks still control publication. Existing-only requests remeasure stock with no placement, mutation or new revision. Competing or incompletely searched default losses stay unresolved. Wider creation, mixed reuse and occupied edits remain open.

For P16, one scoped hard construction rule now covers all assigned members of one station. The two-station fixture changes the selected group without moving the obligation to the spare. The renderer groups native geometry by finish and resolves picks by retained triangle identity. Slot-specific repaint, deliberate leg-level contrast and independent visual approval remain open.

A [portrait browser regression](https://github.com/Fleynaro/Scenurgy/actions/runs/48785013913) exposed delayed release of a held input during the passage check. Sampling on animation frames bounds the saved centre to 6–7 m. The [updated check](../tests/browser/player-world.spec.ts) compares recovered direction and position and keeps the same image threshold. The [corrected run](https://github.com/Fleynaro/Scenurgy/actions/runs/48786961620) passed. The [input fixture](../tests/browser/walking-input.spec.ts) separately checks modifiers, capture loss and cancelled gestures. Physical phone performance remains unmeasured.

The initial player inspection always requested reference geometry. The [adaptive display path](STAGE_1_IMPLEMENTATION_STATUS.md#camera-driven-provider-detail) now measures the viewport, replaces one owner at a time, gates picks until paint and respects writer and demand changes. A change of demand for an earlier owner cannot be stranded by a later cancellation in the same camera update. The [browser proof](../tests/browser/player-detail.spec.ts) checks active resource reduction and identity. G23 remains open for integrated live damage and streamed boundaries.

## Related documents

- [Physics foundation](PHYSICS_PLAN.md) — collider/body contracts, Physics V2/Havok adapter and PHY01–PHY05.

- [Materials and surface appearance plan](MATERIALS_PLAN.md) — surface slots, material providers, palettes, overrides, Babylon graphs and MAT01–MAT08.
- [Engine implementation plan](IMPLEMENTATION_PLAN.md) — normative architecture, milestones and cross-system contracts.
- [Procedural GUI and Studio plan](GUI_PLAN.md) — presentation asset contracts, preview and authority isolation, player/Studio UX and UI01–UI10.
- [Semantic vision plan](SEMANTIC_VISION_PLAN.md) — optical perception, recognition, streaming, workers and director projection.
- [Stage 1 world generator](STAGE_1_WORLD_GENERATOR_PLAN.md) — implementation tasks, provider algorithms, public director fixture and release gates.
- [Semantic catalog](SEMANTIC_CATALOG_PLAN.md) — seed vocabulary, provider mappings, scoped exports and verification gates.
- [Semantic layer plan](SEMANTIC_LAYER_PLAN.md) — detailed semantic and generation design.
- [Damage, fracture and structural destruction](DESTRUCTION_PLAN.md) — proposed local damage, connection graph, physics and persistence gates.
- [Builder architecture plan](BUILDER_ARCHITECTURE_PLAN.md) — provider composition, cross-pack contracts, scheduling, context, batching and cache safety.
- [World entity/ECS plan](WORLD_ENTITY_ECS_PLAN.md) — entity identity, component composition and mechanic architecture.
- [Basic spatial layout plan](SPATIAL_LAYOUT_PLAN.md) — spatial requirements, planning, shared boundaries and chunk regression gates.
- [Semantic stress tests](SEMANTIC_LAYER_STRESS_TESTS.md) — original F findings, counterexamples and regression specifications.
- [Narrative director stress tests](NARRATIVE_DIRECTOR_STRESS_TESTS.md) — original N findings, narrative scenarios and adopted repair regression gates.
- [Cross-subsystem E2E thought experiments](tests/) — numbered end-to-end specifications and integrated counterexamples.
- [Repository engineering instructions](../AGENTS.md) — contributor requirements.
