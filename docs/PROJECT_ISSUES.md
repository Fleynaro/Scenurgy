# Scenurgy — Project issues and resolution log

[Documentation](README.md) · [Engine](IMPLEMENTATION_PLAN.md) · [Generation](VECTOR_WORLD_GENERATION_PLAN.md)

Keep stable issue IDs. Separate identified risk (OPEN), accepted design
(DESIGN_ACCEPTED), code under way (IN_PROGRESS), implementation with verification
remaining (IMPLEMENTED), and specifically checked evidence (VERIFIED).
A test pays only for the scope it exercises. Record exact quick assertions,
tests, observed results and remaining caveats; a render or a proposal never
proves a runtime capability. Retain independent issue IDs across architectural
changes without reusing retired identifiers.

## Current inventory

| Area | Tracked independent issues |
| --- | --- |
| Native provider and runtime authority | [F01](#f01), [F02](#f02), [F10](#f10), [F11](#f11), [F12](#f12), [P07](#p07), [P08](#p08), [P09](#p09), [P11](#p11), [P12](#p12), [P15](#p15), [P18](#p18) |
| Runtime continuation design | [N01](#n01)–[N08](#n08) |
| Assets, perception and presentation | [P02](#p02), [P06](#p06), [P13](#p13), [P14](#p14), [P16](#p16), [P21](#p21), [P25](#p25), [P27](#p27) |
| Engineering and resources | [P01](#p01), [P03](#p03), [P04](#p04), [P05](#p05), [P10](#p10), [P17](#p17), [P19](#p19), [P26](#p26) |

## Native providers and runtime authority

### F01

**Native realization and capability truth · IN_PROGRESS.** The generator
measures native stock, road ports, and geometry at documented scopes.
Do not turn a class, target role, or advertised capacity into evidence of
collision, support, player clearance, or an executable runtime action. See
[building and interior oracles](VECTOR_WORLD_GENERATION_PLAN.md#fixed-acceptance-matrix-independent-of-implementation-presets).

The Russian street-contact slice addresses the conservative apartment box
blocking real Stalinka and Brezhnevka entrances. The
[walking replay](../tests/integration/vector/russian-walk-up-contact.test.ts)
checks both native building classes at each LOD, ownership handoff, the
surviving closed-shell proxy, exact ground support, and safe fallback for
unqualified Far or malformed stair stock. This does not establish access to
unmodeled interiors or close the project-wide runtime authority issue.


2026-12-19, F01 remains IN_PROGRESS. The [section planner](../asset-packs/russia/interiors/README.md)
(d907e0889) and the [walk-up survey](../asset-packs/russia/khrushchyovka/README.md#physical-interiors)
replace the single occupied volume on opt-in. The Models presets had omitted two
required defaults, preventing the gallery matrix from starting. Complete form
values now coexist with compact native defaults. The [tests](../tests/integration/assets/russia-khrushchyovka.test.ts)
check entrance clearance and SDK stair contacts. The [contact replay](../tests/integration/vector/building-walk.test.ts)
now walks a regional packet up and down two storeys with the pedestrian solver.
The original room survey is in 45c23ebf7. City placement, dynamic support loss
and damage updates require independent evidence. The physical replay in
bcc1fb703 now also exercises [local stock subtraction](../packages/asset-runtime/damage/structural.ts)
(a321da916) and a newly passable hole through an apartment partition. This is
direct solver evidence (ca68bec54), separate from a live projectile or collapsing span.
The [lease transaction](../apps/client/games/drive/stream.ts) now prepares
the replacement in the existing worker pool and stages only changed contacts.
Cancellation and matching full vs incremental grid counts pass the walk replay.
Remnants are session-only (d3fa4d3cb). The [sandbox map](../apps/client/games/city/district.ts)
now passes the [street approach replay](../tests/integration/vector/city-district.test.ts)
on both sides at all three tiers (f67ceec5e). The [projectile](../apps/client/games/city/projectile.ts)
(cbd7432df) strikes panes before backing walls. The [browser replay](../tests/browser/city-rpg.spec.ts)
has exercised two live publications and two lost panes. A development SwiftShader
run at 920 by 566 took 2532 and 1784 ms from impact to publication with warm workers.
This is a responsiveness risk. Measure hardware frame time, peak worker memory
and physical mobile latency before closing it. No device performance claim.
The launcher checkpoint is 754f0d900. The room replay now removes a floor
under stationary feet and checks the next surviving storey under gravity
(6552aa5be). [Bearing loss](../packages/asset-runtime/damage/span.ts) now removes
front deck stock on loss of two adjacent piers and retains the rear landing.
This remains a bounded, orthogonal gameplay model. The [motion ring](../apps/client/games/city/collapse.ts) now consumes
the clipped pieces from 5459061e6. Three browser shots released two spans.
The [inspected capture](../apps/client/games/city/collapse.png) shows delayed
upper-storey release. Temporary rubble has floor response only and does not
block actors or collide with other debris. Device resource gates remain open.

The [occupied projections](../asset-packs/buildings/README.md#occupied-neighbourhoods)
use closed deck cells from ebf790da2 for all four ordinary Buildings
providers. The [walk probes](../tests/integration/vector/occupied-stock.test.ts)
exercise street entry and stair ascent separately. The largest inspected
twisted office at Near uses 15,519,888 source bytes even before wire metadata.
It can exceed a page budget. Larger occupied stock needs further subdivision
or residential streaming before any claim of universal size coverage.

The Buildings projections are in 9e78732ea. [Occupied lift blocks](../asset-packs/russia/brezhnevka/README.md#occupied-sections)
now pass stepped retail frontage and upper flat probes at all three tiers.
SDK record limits still apply and no lift travel is implemented.

The lift-block checkpoint is 9a6b4c911. The [masonry apartment](../asset-packs/russia/stalinka/README.md#occupied-masonry-blocks)
replay now checks a tall lobby, two handed returns and a raised corner.

The masonry checkpoint is c164fc5c4. On the [mixed street](../apps/client/games/city/README.md#mixed-street)
Near projecting stock exceeded the Far reservation at Shops. The resolver
now measures the three-tier union on explicit occupied recipes. All six
grade approaches and a live office impact have been exercised. The combined
16 MiB reservation cap can still reject large stock.

The mixed street checkpoint is 266848aa7. [Public galleries](../asset-packs/russia/interiors/public.ts)
now connect offset street entrances to a shared well through podium and
wing changes. The pedestrian probes exercise these paths at three tiers.
Large glazed office stock remains subject to packet and SDK budgets.

The gallery checkpoint is 7d10f2b41. At the smallest [timber door](../asset-packs/russia/izba/README.md#timber-rooms)
the partly rotated leaf obstructed the central walking line. The balcony
also had a gap across the 240 mm reveal. The full opening angle and a
physical threshold are exercised by the three porch replays.

Timber rooms are in 1a73cd06f. The [garage row](../asset-packs/russia/garages/README.md#walkable-bays)
also shares the live structural contact path. The garage replay enters from
grade, verifies the intact party wall and crosses the cut into another bay
at each distance tier. Gate swing is included in the occupied envelope.

The garages checkpoint is 3dec56437. [Church hall surveys](../asset-packs/russia/church/README.md#occupied-sanctuary)
now remove the nave and chapel cores and open suitable polygonal apses.
The three-tier pedestrian test enters through a belfry, visits the curved
sanctuary and crosses the link into the side chapel. Bell stages remain
overhead machinery.

The church checkpoint is 88a8ecded. [Old town](../apps/client/games/city/README.md#old-town)
combines all five older occupied families in one playable street. Near
uses 16,273,486 bytes on the centre page. Keep the entire packet under
16 MiB as these facades evolve. The browser replay targets MerchantRow.

Old town is in e9fa904ba. The [shopping centre](../asset-packs/russia/shopping-centre/README.md#occupied-arcade)
now has an occupied pin with stepped wings. Its central and secondary
stairs have a common rear approach. Keep the 5.68 m wing and 7.2 m ground
pitch together in the SDK boundary case. Curved lobby contacts use narrow
rectangular bands, leaving at most 120 mm of reveal.

The retail checkpoint is 260c56fd3. The [theatre](../asset-packs/russia/theatre/README.md#occupied-theatre)
now joins the stage, upper circle and dressing rooms through surveyed doorways.
The threshold includes the full wall thickness at every wing entry.
Upper fly machinery remains enclosed.

The theatre is in 7b800916e and shared timber flights are in cc9d39f76.
The [hill house](../asset-packs/buildings/masonry-town/README.md#occupied-house)
now keeps its 80 mm threshold at the rear of the arch, even with 2.4 m
of foundation drop. The default remains closed. A three-storey probe
enters from grade on both door hands and visits the top chamber.

The hill house checkpoint is 9e104f446. [Timber merchants and inns](../asset-packs/buildings/merchant/README.md)
now admit occupied floors, a stair, guest chambers and a separately entered court store.
The three-tier pedestrian probes and timber and masonry suites passed 49 tests. Both
HD pin sheets were inspected after fixing the projecting upper-floor rim.

The timber checkpoint is 17fb32ef0. [Sheet contact](../packages/asset-runtime/damage/glazing.ts)
now tests actual pane triangles. The 43 passing projectile, damage and walking checks
include a twisted corner miss, direct edge release, and a second ray after publication.
Only independently addressed quads receive this treatment. Grouped sheets remain coarse.

The inclined pane checkpoint is 20a44a2c8. The [high-rise fitter](../asset-packs/russia/skyscrapers/fit.ts)
passed eight checks including all seven authored tower groups, discontinuous
setbacks and a negative clearance case. This is planning evidence only.

The high-rise fitter is cdec33036. The [occupied tower](../asset-packs/russia/skyscrapers/README.md#occupied-high-rise)
uses shared retail circulation, continuous stairs through transfers and separate room
and weather glazing. The 71 passing fit, provider, walking and damage probes include
the top hotel room and a near mullion strike. Two further checks passed for an SDK
port and over-budget rejection. Two complete HD sheets were inspected after
adding the arcade and reducing finish cost. The twin example fell from 30.82 to
26.73 MB of Near geometry, still over a vector page even at Far. Full large-group
gameplay needs a staged floor representation. Physical device timings remain open.

The occupied tower checkpoint is 61b2eacf1. [Theatre square](../apps/client/games/city/README.md#theatre-square)
adds three real leases. All twelve district checks passed across three tiers.
Playwright selected the new map and hit the theatre. Inspection showed a curved
column sleeve surviving a pedestal hit. Verify positive removal of the rounded
stock and its obstruction before considering that case covered.

The theatre square checkpoint is e8ffaaf3a. The [upright replay](../apps/client/games/city/README.md#severed-uprights)
now recovers the round core at every tier. All 47 targeted probes passed including
a shallow impact, low severance, surviving adjacent support and crossing the cleared
footprint. Playwright observed one release and waited for the toppling transition.
The detached proxy uses the inscribed square. Its curved profile, collisions with
other rubble and a multi-column progressive frame analysis remain outside this check.

The upright checkpoint is 51e4f2e6f. The [circus](../asset-packs/buildings/circus/README.md)
now admits the player through the marquee. A join on the tread centreline
left a crack on the second riser at every tier. Merging the middle pair
resolved all three failures. All 52 focused probes passed, including crossing
a cut through the dressing-room wall. Two HD sets were inspected again
after separating the ceiling lining from the exterior roof.

The arena and interval checkpoints are 000a352e8 and b7a51e55e.
All 57 targeted probes passed for the [cathedral](../asset-packs/russia/saint-basil/README.md#occupied-gallery)
and shared walking. The test passes between open leaves, goes through the
central room, descends the dogleg stair and enters the bell vestibule at
all three tiers. Reviewed two sets of HD views before and after the
ceramic detail pass. The upper ornament and bell loft stay inaccessible.

The cathedral checkpoint is 2b9b34240. [Sparse building replies](../apps/client/generation/breach-packet.ts)
reduced returned buffers from 344260 to 115344 bytes on the three-storey
apartment partition probe. The host still accounts for the complete remnant.
All 87 targeted tests passed. The first Chromium attempt timed out at startup.
The repeated three-shot Playwright test passed. A separate SwiftShader run
at 920 by 566 measured 5210.8 and 3723.8 ms from contact to publication
at 2.9 and 2.8 fps. This is slower than the earlier sample. Worker upload,
host scheduling, shader waits and resident hardware still need profiling.
The reduction in returned bytes alone makes no claim about frame rate.

The sparse transport checkpoint is 51bd0b840. Interactive staging now
overlaps the contact reader and the hidden renderer. The [delayed failure
probe](../tests/integration/physics/drive-residency.test.ts) kept the original
ground and graphics after a ready upload. All 28 handoff and drive tests
passed serially, including the foliage test that exceeded five seconds
under concurrent load. Chromium published three shots and two spans at
920 by 566 in 6278.4 / 2562 / 1587.8 ms. The graphics interval accounted for
5466 / 2178.8 / 1274.3 ms over 15 / 8 / 6 slices. Upload CPU work alone was
98.9 / 26.6 / 18.8 ms. First-hit and software-renderer latency remain open.

The [older city replay](../tests/integration/vector/russian-walk-up-contact.test.ts)
also expects a specific inward-block parcel at seed 162, page (0, -2).
Its four spurs and 5.6 m lane were absent on both 5797c28cf and the new
branch. Preserve those two failing assertions pending a review of lot selection.
The standalone rotated walkthrough does not verify that parcel.

### F02

**Context does not rewrite intrinsic facts · OPEN.** Building or room
defaults belong to the preparation of a source/job. A finished asset does
not become a different design when moved to another room. Retain typed
overrides and stable asset parameters when only rendering or runtime
context changes; test adjacent scopes and explicit zero values.

### F10

**Static geometry is not successful behavior · DESIGN_ACCEPTED.** A preview
does not assert motion, operation, action readiness or an authoritative
event. Verify registered mechanics, actor control, time, contact and
conditions independently before claiming behavior.

### F11

**Concurrent authority, fencing and recoverable outcomes · DESIGN_ACCEPTED.**
An authorized durable runtime needs matching revision/session and exactly-once
outcomes. Cannot infer authority or saved World restoration from a valid
generation response. Test real failed commit, stale revision and duplicate
outcome across reopen and restart before asserting durable behavior.

### F12

**Versioned assets and stable part identity · OPEN.** Exercise pin
exactness, actual part mappings, historical retention, and unsupported
upgrade boundaries. See [builder identity](BUILDER_ARCHITECTURE_PLAN.md#43-authored-designs-and-permitted-variation)
and [perception](SEMANTIC_VISION_PLAN.md#3-builder-output-and-semantic-surface-attribution).

## Narrative and director findings

The [runtime ADR](adr/0001-narrative-execution-and-continuity.md) specifies N01–N08. These design decisions are not evidence of implemented runtime behavior.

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

**History:** Imported as OPEN on 2026-12-10; owner approved the repair on 2026-12-10. OPEN → DESIGN_ACCEPTED in the commit containing this update. Normative contract: [engine plan §11](IMPLEMENTATION_PLAN.md#11-director-protocol-and-runtime-continuation), [adoption ADR](adr/0001-narrative-execution-and-continuity.md). No implementation or runtime verification recorded.

### N02

**Generation liveness under active simulation**

- **Subsystems:** World / Streaming / Generation
- **Severity:** Critical
- **Status:** `DESIGN_ACCEPTED`
- **Implementation / verification evidence:** None recorded.

**Problem:** Exact global revision checking (exact revision validation) can reject every generation attempt when authoritative commits arrive faster than solving.

**Accepted fix:** Adopted: retain exact revision validation; prioritize reachable frontier and revalidate reusable artifacts; bounded retries and authorized safe planning windows with fresh snapshot, wall-clock expiry, urgent-command abort and bounded queue. Safe traversal fallback and measured latency/margin; no stale merges.

**Verification gate:** 300 ms solve vs 50 ms commit fixture either makes bounded progress or returns declared safe failure; no infinite retry or crossing unloaded frontier.

**References:** [engine boundary](IMPLEMENTATION_PLAN.md).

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

**History:** Imported as OPEN on 2026-12-10; owner approved the repair on 2026-12-10. OPEN → DESIGN_ACCEPTED in the commit containing this update. Normative contract: [engine plan §4.1 / 10.3](IMPLEMENTATION_PLAN.md#41-time-scoped-facts-genesis-and-refinement-n03), [adoption ADR](adr/0001-narrative-execution-and-continuity.md). No implementation or runtime verification recorded.

### N04

**Control ownership and temporal races**

- **Subsystems:** Simulation / Director / Protocol
- **Severity:** Critical for direct control; High for choice-only V1
- **Status:** `DESIGN_ACCEPTED`
- **Implementation / verification evidence:** None recorded.

**Problem:** Action reservations do not fully specify control handoff, stale callbacks, ordering and disconnect behavior.

**Accepted fix:** Adopted: V1 choice context epochs; exclusive scoped control-channel leases before direct gameplay, effect-time fencing and safe handoff. Ordered World tick boundary, cancellation/revocation precedence for uncommitted effects, explicit disconnect/clock policy.

**Verification gate:** NS08/NS09/NS15: exhaustive small race interleavings; no stale controller, duplicate choice or post-revocation effect.

**References:** [NARRATIVE_DIRECTOR_STRESS_TESTS — n04  authority and time are explicit resources](NARRATIVE_DIRECTOR_STRESS_TESTS.md#n04--authority-and-time-are-explicit-resources); [IMPLEMENTATION_PLAN — 92 director controlled policy](IMPLEMENTATION_PLAN.md#9-commands-actions-events-and-simulation).

**History:** Imported as OPEN on 2026-12-10; owner approved the repair on 2026-12-10. OPEN → DESIGN_ACCEPTED in the commit containing this update. Normative contract: [engine plan §9](IMPLEMENTATION_PLAN.md#9-commands-actions-events-and-simulation), [adoption ADR](adr/0001-narrative-execution-and-continuity.md). No implementation or runtime verification recorded.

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

**History:** Imported as OPEN on 2026-12-10; owner approved the repair on 2026-12-10. OPEN → DESIGN_ACCEPTED in the commit containing this update. Normative contract: [engine plan §12](IMPLEMENTATION_PLAN.md#12-persistence-and-save-games), [adoption ADR](adr/0001-narrative-execution-and-continuity.md). No implementation or runtime verification recorded.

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

**History:** Imported as OPEN on 2026-12-10; owner approved the repair on 2026-12-10. OPEN → DESIGN_ACCEPTED in the commit containing this update. Normative contract: [engine plan §13](IMPLEMENTATION_PLAN.md#13-rendering-concurrency-and-performance), [adoption ADR](adr/0001-narrative-execution-and-continuity.md). No implementation or runtime verification recorded.

### N08

**Bounded narrative negotiation**

- **Subsystems:** Director / Protocol / Semantic
- **Severity:** High
- **Status:** `DESIGN_ACCEPTED`
- **Implementation / verification evidence:** None recorded.

**Problem:** The director may repeatedly propose impossible scenes or confuse dramatic intent with hard implementation requirements.

**Accepted fix:** Adopted: distinguish dramatic goals from hard static/action requests; discover catalog and bounded repair using normalized failure fingerprints, typed result classes, explicit authorization and terminal blocked beat.

**Verification gate:** NS14: unknown operator, no provider, proof, timeout, stale revision and readiness failure classified separately; finite retries.

**References:** [NARRATIVE_DIRECTOR_STRESS_TESTS — n08  bounded narrative negotiation](NARRATIVE_DIRECTOR_STRESS_TESTS.md#n08--bounded-narrative-negotiation); [IMPLEMENTATION_PLAN — 11 director protocol and player interaction](IMPLEMENTATION_PLAN.md#11-director-protocol-and-runtime-continuation).

**History:** Imported as OPEN on 2026-12-10; owner approved the repair on 2026-12-10. OPEN → DESIGN_ACCEPTED in the commit containing this update. Normative contract: [engine plan §11](IMPLEMENTATION_PLAN.md#11-director-protocol-and-runtime-continuation), [adoption ADR](adr/0001-narrative-execution-and-continuity.md). No implementation or runtime verification recorded.

## Additional project-wide issues and risks

### P01

**Stale architecture and documentation guidance · IN_PROGRESS.** Verify
that the current reader-facing documentation, package map, test commands and
application entry agree. Do not use complete status solely to assert
behavior. Run Markdown link/anchor validation against the final tree.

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

**Mobile resource and thermal limits · OPEN.** The desktop
[metropolis measurements](../apps/client/generation/README.md#streaming-measurement)
and [industrial asset measurements](../asset-packs/buildings/industrial/verification.md#resource-measurements)
name specific workloads. Phone frame and input tails, thermal behavior,
actual peak process memory across a handoff, and physical GPU behavior
remain unmeasured. Record a cold and sustained physical-device route with
produced viewport sizes, queueing, bounded transfers, allocation, and
rendering and input costs.

### P04

**Untrusted extension execution**

- **Subsystems:** Asset SDK / Security
- **Severity:** Unrated risk
- **Status:** `OPEN`
- **Implementation / verification evidence:** None recorded.

**Problem:** Remote executable asset/mechanic packs can compromise client state, credentials or availability; worker isolation is insufficient.

**Proposed fix / existing mitigation:** Existing mitigation: trusted curated packs initially, validated contracts and resource limits; design separate-origin restricted execution, permissions and watchdogs before unrestricted community packs. No verified sandbox.

**Verification gate:** Threat model and hostile-pack tests; no unauthorized network/storage/World access or unbounded resource consumption.

**References:** [trusted asset boundary](IMPLEMENTATION_PLAN.md#7-asset-sdk-packages-and-delivery); [IMPLEMENTATION_PLAN — 20 risks open decisions and deferred work](IMPLEMENTATION_PLAN.md#20-risks-open-decisions-and-deferred-work).

**History:** Imported as OPEN on 2026-12-10; no complete approved fix recorded.

### P05

**Telemetry overhead and sensitive data**

- **Subsystems:** Observability / Security / Performance
- **Severity:** Unrated risk
- **Status:** `OPEN`
- **Implementation / verification evidence:** None recorded.

**Problem:** Detailed traces/logs may affect performance or expose player data.

**Proposed fix / existing mitigation:** Bounded metric labels, early level/sampling checks before costly payload construction, hot-loop counter aggregation, bounded buffering/batching, redaction and exporter failure isolation; measure impact under physical device profiling. Detailed geometry tracing is opt-in in diagnostic runs, not unrestricted production hot-loop logging. No verified fix.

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

**Proposed fix / existing mitigation:** Existing mitigation: general scheduler, semantic contact frames, shared mechanics, interrupted-action tests and extension SDK. Related static/runtime separation, N04 and N06.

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

**Proposed fix:** One canonical representation and mutation owner per logical fact; derive revision-consistent indexes and runtime views from authoritative World transactions/events. Separate transient observations, provisional planning and persistent facts; rebuild and validate projections after restore. Preserve separate runtime authority; no second authoritative store.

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

**Proposed fix:** Track actual source/dependency bindings; validate coupled composition changes atomically, fence invalid effects, apply declared interruption, handoff, replan and cleanup policies. Preserve committed effects. Integrate native evidence, asset identity and N04 rather than introducing another action lifecycle.

**Verification gate:** Equip two compatible flight sources; remove each during flight, inject stale callbacks and save/reload. Verify remaining support, actual interruption and cleanup. Also test part replacement and incompatible component dependencies. E03/E09 in the companion plan.

**References:** [World entity/ECS plan §7](WORLD_ENTITY_ECS_PLAN.md#7-dynamic-composition), [§12](WORLD_ENTITY_ECS_PLAN.md#12-systems-and-action-scheduling); [F01](#f01), [F12](#f12), [N04](#n04).

**History:** Added as OPEN on 2026-12-10; proposed contract, implementation and verification pending.

### P09

**Cross-pack spatial interface interoperability**

- **Subsystems:** Asset SDK / Spatial / Generation
- **Severity:** High (proposed)
- **Status:** `DESIGN_ACCEPTED`
- **Implementation / verification evidence:** None recorded.

**Problem:** Two independently authored providers may advertise compatible semantic types yet produce incompatible geometry, port orientation, profiles, clearance, units or contract versions. A road/bridge or door/wall may appear connected while failing physical access. Versioned asset identity alone does not establish interoperability.

**Accepted fix:** Shared namespaced versioned typed interface contracts, canonical port/variable ownership, declared compatibility and explicit validated adapters. Reject unsupported bindings, verify actual joint geometry, clearance and executable traversal before the promised readiness level. See B04/B05/B12; use F12 and N06 independently.

**Verification gate:** Independently authored road/bridge and wall/door fixtures; reject mismatches and invalid adapters, prove valid actual connections, exercise version pins and runtime transitions.

**References:** [Builder architecture §4.2](BUILDER_ARCHITECTURE_PLAN.md#42-prepared-descriptors-and-cross-pack-interoperability), [§12](BUILDER_ARCHITECTURE_PLAN.md#121-builder-regression-gates); independent runtime verification, [F12](#f12), [N06](#n06).

**History:** Added as DESIGN_ACCEPTED on 2026-12-10 following owner request to document and address builder risks. Implementation and verification pending.

### P10

**Incomplete asset/geometry cache identity · DESIGN_ACCEPTED.** Cache by
parameters, provider identity, revision, LOD and all declared inputs that
can affect stock. Invalidate shadowed dependencies and consolidate only
equivalent requests. Compare fresh, warm, evicted and transferred builds
and assert stable poses, data and diagnostics; part identity is independent
of geometry buffer ownership. The [vector registry](../asset-packs/generation/resolver/README.md)
and viewer have distinct resource lifetimes.

### P11

**Runtime invalidation of deferred feasibility witnesses**

- **Subsystems:** World / Actions / Generation / Director / Persistence
- **Severity:** High (proposed); critical before live guarantees in mutable worlds.
- **Status:** `OPEN`
- **Implementation / verification evidence:** None; architectural thought experiment only.

**Problem:** The operational contract across a checked preparation fact, durable obligation, dependent action readiness, runtime effects and director feedback needs independent proof. Closing a bridge gate can invalidate a previously published route witness; if invalidation is separate from effect commit, a crash can leave an obsolete live guarantee. Blocking all legitimate effects that change conditional goals is also incorrect.

**Proposed fix:** Require explicit evidence lifetime/authority, dependency-based invalidation, atomic effect plus invalidation or durable dirty marker under F11, conservative unknown when impact cannot be determined, actual execution-time revalidation and correlated director feedback/reconciliation. Preserve historical facts and independent reservations; protect hard guarantees from unauthorized breach. No new semantic subsystem. Owner approval and detailed implementation contract pending.

**Prospective runtime contract.** Serve static evidence at its verified revision and scope. On a current query, recheck changed assumptions or return unknown. Check transient inputs at use even if the World revision matches. Durable protected reservations are checked against the proposed joint post-state and survive restore. A physical closure must invalidate a stale route observation before crossing. The choice of a maintained live obligation protocol and correlated runtime notifications remains open. [engine boundary](IMPLEMENTATION_PLAN.md) · [engine boundary](IMPLEMENTATION_PLAN.md)

**Verification gate:** E2E-001-H/O — close a crossing before/during/after traversal, race generation, crash at durable boundaries, restore and query; no stale positive live witness, unsafe crossing, lost invalidation or silent release of independent obligations.

**References:** [runtime stress cases](NARRATIVE_DIRECTOR_STRESS_TESTS.md), [F10](#f10), [F11](#f11), [N02](#n02), [N05](#n05), [N06](#n06), [P08](#p08).

**History:** Added as OPEN on 2026-12-10 after cross-subsystem thought experiment; no adopted repair or runtime verification claimed.

### P12

**Wrong design, universe or individual can satisfy a named request · DESIGN_ACCEPTED.**
[Arclight catalog checks](../tests/integration/assets/arclight-catalog.test.ts)
show pack-level exact model/edition selection and retained output in an
independent setting. A repeatable model is
not a uniquely instantiated subject. Future durable uniqueness, grants,
missing pins and two simultaneous claims need a separate runtime fixture.
See [authored asset identity](adr/0002-setting-content-and-first-generator.md).

### P13

**Fracture, support and durable state can diverge · OPEN.** The
[asset runtime](../packages/asset-runtime/README.md) has a bounded fracture
implementation and a Models-only native damage preview. The viewer can
exercise loss of support and actual pick geometry. These do not establish
coherent collision, actor readiness or durable pending/settled recovery.
Keep separate [damage tests and gates](DESTRUCTION_PLAN.md#10-implementation-sequence-and-verification-gates).

### P14

**Visibility, coverage and recognition · OPEN.** Renderer disposal,
optical queries through actual surfaces, and observer-relative confidence
are distinct. A collider or uncovered drawing does not establish that an
actor can see through an obscured, transmissive or unloaded region.
Gate recognition, actual bounded coverage and post-effect update using
[Vision](SEMANTIC_VISION_PLAN.md#10-implementation-order-and-regression-gates).

### P15

**Presentation isolation and stale projections · OPEN.** A visual preview
cannot reparent a live character or consume a durable capability. Validate
controls and browser response identity, fence and cancel stale work, and
release resources. The [Models viewer](../apps/client/gallery/README.md)
and [Vector World](../apps/client/generation/README.md) are independent
presentation surfaces. Future privileged actor control and disclosures need
separate authority checks.

### P16

**Surface material, design cohesion and resource isolation · OPEN.**
Distinguish substrate, coating, appearance and effective Babylon output.
Check actual per-part mappings, material responses and quality/LOD boundaries;
a repaint should affect only admitted targets. [Materials](MATERIALS_PLAN.md)
defines MAT01–MAT08. The apartment construction descriptor and
[viewer measurements](../asset-packs/buildings/apartments/README.md#representation-cost)
establish finite provider limits, not arbitrary support for fully detailed
large occupied towers or mobile performance.

### P17

**Acceptance can use missing or stale evidence · OPEN.** Match reported
scope, commit, input digest, actual geometry and environment. Keep native
Babylon browser checks, unit oracles, appearance review and real mobile
claims separately verifiable. A declared manifest or a zero-case invocation
cannot satisfy a gate. See [testing](TESTING_PLAN.md).

### P18

**Collider/body recipes and physical readiness · OPEN.** A visible model
or navigation edge alone proves neither shape nor support. Verify colliders
and readiness with actual native shapes, queries and lifetime handling in
[Physics](PHYSICS_PLAN.md#5-delivery-and-verification). Keep tests for
wrong colliders independent of visual picking.

### P19

**Equivalent coordinates and representation changes · IN_PROGRESS.** Use
declared metres and +Z yaw conventions at the editor and provider boundary.
Large signed coordinates and point-on-boundary classification stay
deterministic through admission, rendering rebase and LOD. Keep
[canonical input units](SPATIAL_LAYOUT_PLAN.md#canonical-input-units)
and any future durable identity policies separate. Do not silently approximate
a hard boundary during frontend conversion.

### P21

**Explicit null can silently select chair defaults**

- **Subsystems:** Furniture / Provider input contracts
- **Severity:** Medium
- **Status:** `VERIFIED`
- **Failure mode:** A malformed provider assignment could request a null width, structural family or finish and produce a default chair.
- **Implemented fix:** Apply a default only when the corresponding property is absent. Validate every supplied assignment with the normal domain checker.
- **Verification gate:** The [Spindle dining chair registry test](../tests/integration/assets/chair.test.ts) checks ordinary sparse defaults, cold replay and rejection of explicit null dimensions, stock colour and spindle count.
- **History:** Verified on 2026-12-11 on the original provider. The maintained test uses native Furniture instead; it applies to this provider contract, not every form.

### P25

**Motion Gallery module names collide under case-insensitive resolution · OPEN.**
Check that a React panel and a transformation helper are imported by
distinct filenames. Validate both TypeScript and development/production asset
resolution on Windows; a passing Linux build does not establish this.

### P26

**Dense viewport cost and redundant demand · IN_PROGRESS.** On the measured
production Metropolis 3×3 Far route, warm handoffs reused four foreground
page packets and 640 templates but still took 7–8 s in software Chromium
before scene update. A dense Mid page measured about 9.2 MiB, above the
4 MiB target and below the 16 MiB packet cap. Frame-geometry charges do not
include process/GPU peak during swap. Measure separate worker stages and
peak staging, compare actual warm/cold routes and prove that owner
optimization retains exact visible geometry. See the
[editor measurements](../apps/client/generation/README.md#streaming-measurement).

**2026-12-14, vector preview.** The observer light is independent of native
page ownership. A lateral 3×3 slide now reuses six pages; an hour-only
edit reuses all nine. Cropped owners reject out-of-reach stock before
construction and still run the exact native triangle acceptance gate.
[Gateway tests](../tests/unit/vector-gateway.test.ts) exercise both changes of
view and worker cancellation; the [owner test](../tests/integration/vector/owner-crop.test.ts)
compares every visible position and index buffer on a city edge and a signed
remote landscape. The [distant survey](../apps/client/generation/README.md#distant-survey)
extends default populated coverage from 384 m to 1,408 m with coarser
ground out to 4,992 m across. No survey object is published as native. The sector cache is charged to the same
resident frame; peak process and GPU memory during swap and physical
phone timings remain open.

### P27

**Models selected a shared render batch instead of the clicked part · VERIFIED.**
A native draw can combine several physical owners of the same material.
Resolve the picked face against the displayed semantic ranges, and highlight
only the owner's ranges. An action requires that exact part to be an
admitted output or emitter of the installed Gallery controller; labels do
not establish actuation. The [unit](../tests/unit/gallery-semantic-parts.test.ts)
and [installed car](../tests/integration/assets/gallery-semantic-car.test.ts)
regressions cover unrelated faces, shared GPU geometry and all three car LODs.
On production Chromium, the [Models test](../tests/browser/gallery-semantic-parts.spec.ts)
picked the tyre, mirror shell and indicator separately, checked the localized
tint and operated the selected door from both quick buttons without rebuilding.
This verifies local gallery inspection, not an actor's perception or durable
World interaction.
