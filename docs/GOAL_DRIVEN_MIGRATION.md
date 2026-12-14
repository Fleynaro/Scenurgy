# Stage 1 goal-driven migration

[Goal contract](GOAL_DRIVEN_GENERATION_PLAN.md) · [Blocking checkpoint](STAGE_1_WORLD_GENERATOR_PLAN.md#architecture-recovery-checkpoint--mandatory-before-more-content-integration) · [P20](PROJECT_ISSUES.md#p20) · [Player evidence](STAGE_1_IMPLEMENTATION_STATUS.md)

**Fundamental director freedom requirement (MANDATORY): The director may specify any characteristics of the future world at any level of abstraction, from global distributions to precise details of individual objects. Everything left unspecified is chosen autonomously by the engine within the given context, rules and constraints.**

**P20 remains in progress.** The site installation now combines bounded population, terrain, service and individual detail under one command. Occupied and nested composition now have production witnesses. The [acceptance gates](GOAL_DRIVEN_GENERATION_PLAN.md#acceptance-gates) also require an independent release audit.

## Architecture convergence gates

Remove production composition bypasses before adding builders or new scene paths.
Keep existing pinned worlds and portable input behavior readable. A compatibility
adapter can translate old intent or read old receipts. It cannot select a
separate production solver by example name. The current priority is static world
generation that can be inspected; character and vehicle movement are deferred.

| Gate | Acceptance evidence, not just an interface |
| --- | --- |
| **P20 — one generation path** | Real player generation opens a trusted capability for the exact installation, and the [coordinator](../packages/generation/execution/coordinator.ts) owns the attempt and publication. The planner builds a dependency graph from declared inputs and outputs. Link an independent pack and complete an existing composition without editing core dispatch, adding a preset-specific path or weakening placement requirements. Unknown catalogues refuse. |
| **T05g — one provider lifecycle** | Exercise discovery, planning, preparation, construction, verification and publication through the real host. Verify indexed geometry, part IDs, appearance slots, colliders and ports against the [SDK](../packages/asset-sdk/README.md), including near/far and cold recovery. Include a second independent provider and reject a changed surface binding under identical geometry. |
| **F05/F07 — shared search** | Two packs derive chained roles and offer alternatives. A failed physical prerequisite changes the choice without publishing partial facts. Bound retry, closure and measurement work together. Missing evidence or exhaustion is unresolved, not a success or proof of impossibility. |
| **Spatial model** | Independently check cross-frame 3D overlap, support and accessibility for distinct owners at different heights, including a non-connecting crossing and a real multi-page connection. Reject optical-only and contact-only seam errors. The 2D editor can project this model but cannot define its authority. |
| **Streaming** | Multiple consumers request the same region through one residency policy. Opposite load orders agree at signed seams and cold replay, and cancelled or evicted replies cannot publish. LOD, neighbour coverage and retained input ownership are explicit. |
| **Workers** | One host-budgeted pool owns planning and physical preparation jobs. Prove progress with one worker, cancellation during transfer, and bounded retry under memory/queue pressure. A suspended worker must not own a slot while waiting for a downstream task. |
| **Physical and visual contracts** | Independent packs declare material, optical and collision participation, attachments, LOD and fracture capability through shared contracts. A label or shader opacity alone cannot authorize native or optical coverage. Deferred features remain explicitly unsupported. |
| **Verification and release** | Check real World output with independent oracles, atomic failure/replay, historical pack locks, property cases and visuals. Keep desktop diagnostics distinct from a sustained run on the physical reference phone and the reviewed release manifest. |

Using the coordinator at the end of two different domain flows does not establish
that their planning and specialist discovery are shared. Likewise, a
cross-section verifier proves geometry, not ownership or autonomous network
layout. Keep the gates open until their actual combined witnesses are verified.

### Installed static stock prerequisite

The ordinary furnishing Worker checks the chosen provider's optional SDK
planning phase before preparing fresh stock. An independently enrolled
supplier may now request the already-measured room plane using the exact
[versioned read contract](../packages/asset-sdk/README.md#a-bounded-static-support-read).
The provider manifest and the room host must both authorize it. One bounded
continuation reuses the current Worker lease; no slot waits on another task.
The dependency fingerprint pins the room, support plane, world, catalog,
provider/output and durable owner, without changing earlier recipe bytes.

[Two ordinary World.Generate proofs](../tests/integration/generation/furnishing-provider-plan.test.ts)
accept a real settle and desk only after reference geometry and solid contact
checks. Wrong scope, fabricated input reads or exhausting the allowance writes
no event or receipt. Cold recovery rederives the proof and builds only the saved
recipes; even a valid recipe built for a different owner is refused. The old
payload-free witness still produces byte-identical evidence and checkpoint
data. Arbitrary dependency producers and nonempty plan envelopes are not
handled on this static path, and this does not close the Stage 1 release gate.

## Integrated recovery audit

State through [9a652e5](https://github.com/Fleynaro/Scenurgy/commit/9a652e5e31e201b6f6f62b7bc75fa56769dd027a). The [architecture review](../reviews/2026-12-12-p20-recovery.md) records the earlier physical and registry checks at `2646d78`. The recovery additions below supersede its receipt and retained-obligation limits. Reproduce each case with `npx vitest run <linked test path>` on Node 22.16. The [rendered comparisons](images/README.md#p20-engine-captures) show actual changes to two recovered worlds and the measured interior. These are incremental witnesses for the [acceptance gates](GOAL_DRIVEN_GENERATION_PLAN.md#acceptance-gates).

| Gate | Production path and independent checks |
| --- | --- |
| GD01 | [Kit integration](../tests/integration/assets/site-stock-kit.test.ts) activates two independently linked rule programs. A request for water triggers observation, a new station, recording, a work surface and seating. [Local guards](../packages/solver/rules/constructive-goals.ts) only propagate established positive memberships. |
| GD02 | [Site installation](../apps/client/composition/site-installation.ts) links named uses, builder methods, checks, rules and survey specialists under one pin. [Independent circulation](../tests/integration/generation/circulation-supplier.test.ts) varies a second domain. Unsupported, colliding and incomplete registrations must fail before publication. |
| GD03 | [Interiors](../tests/integration/settlement/interior-services.test.ts) couple a measured support, aisle, obstacle faces, service contact and exterior road. [Occupied additions](../tests/integration/settlement/site-additions.test.ts) mix existing owners with fresh ones or add a single independently checked relation. [Floor](../tests/integration/generation/furnishing-occupied.test.ts) and [access](../tests/integration/generation/access-occupied.test.ts) also reserve previously committed space. |
| GD04 | [Survey policies](../tests/integration/generation/site-assessments.test.ts) can invalidate an earlier placement or lack a conditional measurement. The search can revisit that choice. Invalid external measurements and constructor exceptions return failures without publishing unchecked geometry. |
| GD05 | [Worker search](../tests/unit/specialist-negotiation.test.ts) compares the selected result with exhaustive small-domain feasibility. The cumulative node and operation budgets survive retries. [Portal intake](../tests/integration/generation/terrain-portals.test.ts) exercises the last two free physical records and a one-record shortage. |
| GD06 | The [circulation installation](../asset-packs/settlement/specialists/circulation/README.md) accepts a storey and stairs, parcel frontage and wet or dry transport through registered operations. [Recovered browser case](../tests/browser/circulation-review.spec.ts) exercises picking. Historical hall, crossing and river-site fixtures stay isolated for regression and old data. |

**What if a pack changes the topology?** A measuring specialist can move stock by rejecting an earlier column. Another supplier can install an indoor service on an independently measured floor. A folded floor, a divider across the aisle or a footprint outside its allowed mask invalidates the proposal even when the abstract roles match. Verification inspects both detail levels. A successful opening in one room supplies no evidence for its neighbor.

**Boundary of the proof.** A journal selects a pinned installation. A shared installation composes many specialists. The registry cannot infer shared coordinate frames and publication authority between arbitrary independently pinned catalogs. Bundled trusted modules must supply projections and verifiers. Current indoor support assumes a flat rectangular surface with a clear longitudinal aisle. Retained circulation uses bounded axial surveys. A receipt without a new site record can confirm observed facts or add checked binary services. The installed writer can append new restrictions, uses or measured routes to the retained scope with a dedicated constraint grant. Stage 1 target-device and complete release evidence remain separate.

### A retained interior and a new crossing

The [combined integration case](../tests/integration/settlement/interior-services.test.ts) recovers an occupied shell and a bank-to-bank water barrier before the second command. A local alias refers to that same shelter. Its work obligation derives a compatible station and seat. A separate connection needs a route to a water source across the channel. All bodies, service edges and the route share one F11 publication. Seeds 131, 397 and 859 then recover the joined state. Barring the entire wet cut refuses both the exterior and interior work. [Seed 397](images/p20-crossing.webp) shows the unchanged shell, extension and inspection cutaway.

- `8fa2f8c` allows new routes over free level aprons and existing water while preserving prior roads. [Transport checks](../tests/integration/settlement/site-additions.test.ts) forbid an attached but unauthorized spur. A detour around a foreign obstruction succeeds, a full cut fails, and a third publication can retain a measured deck.
- `b915351` [locates the survey's actual origin](../tests/integration/settlement/site-foundation.test.ts). Its first surface can follow unrelated work. A conflicting column anywhere under the ground mesh blocks an unwitnessed overlay.
- `37c322b` [reserves recovery capacity](../tests/integration/settlement/site-history-budget.test.ts) before a proposal can win. Both unrelated records and fresh bindings count. The current site reader admits 100 frame entries and 100 event batches. Receipt-only success has a separate command cursor. The small root save defaults to a separate budget of 100 terminal receipts.

### Reproducible extensions and recovery

- [Pack-owned presentations](../packages/player-sdk/README.md) use `asset-packs/<pack>/player/<name>.player.ts`. The [isolated installation test](../tests/integration/player/pack-presentation.test.ts) builds a real host, requests a proposal using the pack vocabulary, authorizes it, then restores the physical result without regenerating. A plug-in that adds a provider to an existing vocabulary needs no extra presentation.
- [Production build checks](../tests/unit/production-boundary.test.ts) inspect resolved lazy imports and separately bundled workers. The three fixed request readers and coordinators stay outside these graphs. The CI probe now resolves its simulated river-site path under the checkout so Vite can read ancestor configuration as an unprivileged user.
- [Complete archives](../tests/integration/world/root-checkpoint.test.ts) accept an explicit host receipt budget in `captureRootCheckpoint` and the [browser store](../apps/client/world/root-checkpoint-store.ts). A short budget, fork or unfinished command still refuses the archive. The browser [worker case](../tests/browser/checkpoint-slot.spec.ts) persists a prefix longer than a query page with zero event revisions.
- [Constraint authority](../packages/world/state/README.md) gives a retained owner a versioned, additive evidence stream. Each append requires the exact installed language, subject, command hash, catalog and next revision. The [retained obligations cases](../tests/integration/settlement/retained-obligations.test.ts) verify a new use and an edge together, a persistent ceiling, an unchanged read receipt and an altered digest. Raw site hosts require `recordConstraints` for this additional authority. The installed gateway and player supply it. The writer preserves previous decisions, restrictions and bindings. New observations alone need no asset or event.

### Current recovery boundary

The [combined local checks](STAGE_1_IMPLEMENTATION_STATUS.md#combined-local-checks) cover all 234 Vitest files on `820939e` and repeat the real archive schedules on `a224f07`. The review and browser checks are reproducible independently of the Stage 1 release manifest.

[Writer and recovery review](../reviews/2026-12-12-p20-recovery.md#follow-up-review-of-the-writer-and-recovered-scopes) covers `c995733`, `6c445c4` and the browser tests in `820939e`. Stock that belongs to another producer can have overlapping private field names. The [foreign owner tests](../tests/integration/settlement/site-continuation-owner.test.ts) check that a real survey carrier still requires its own intact proof. An appendix received under the wrong subject or language fails. Unchanged terrain is inherited, and changed cells are individually indexed. The [browser worker](../tests/browser/site-appendix.worker.ts) saves and restores a 48 by 48 field with five cumulative ceilings on the same retained stock.

For a new installation, test roles and grants together on a common pin. A separately pinned reader cannot establish support, capacity or collision freedom in a different coordinate frame. The next cross-domain release discriminator is the [T09/T11 composite](STAGE_1_WORLD_GENERATOR_PLAN.md#mandatory-goal-driven-production-discriminators). Require one independently measured path across an exterior approach, an interior change of level and an underground opening. Preserve all earlier commitments and include a missing or obstructed port. The existing indoor and cross-bank example covers no underground volume.

### Separate physical providers now share an exact joint check

The [walk-joint query](../packages/generation/spatial/routes/joint.ts) rechecks a
facing pair against independently indexed visible and contact streams. The source and
destination each prove their own supporting half. Either can block the joint's complete
air envelope; another frame or an offset cannot borrow a receipt. The [upper-passage
fixture](../tests/integration/settlement/upper-passage.test.ts) connects a measured
stair, upper floor and physical doorway to a separate verified rock approach. A capped
or misaligned interface fails. The new hall is a separate edition; existing hall stock
and recipe bytes do not gain a door on replay. The [retained circulation case](../tests/integration/generation/circulation-native.test.ts)
separately measures the native exterior and stair collision path after cold restoration.

These are composable physical prerequisites, not a cross-catalog write grant. A
single production command must still negotiate versioned owners, obtain a common
survey and access grants, compose the physically usable sections, and recover the
same commitment. P20 and the T09/T11 release discriminator remain open.

## Recovery from ec971b2 · 2026-12-12

Audited the restored branch through `73f3751`. The [pack registry](../packages/generation/planning/installation.ts) linked lazy handles but did not resolve module prerequisites. It now checks the graph before callbacks, exposes predecessor pins per setting and accepts abstract type declarations. [Integration](../tests/integration/generation/furnishing-semantics.test.ts) combines an annotation policy with the installed service and seat rules, varies discovery order and refuses invalid dependencies. A missing provider remains a separate capability gap. This change alone does not couple spatial searches, lift occupied-world restrictions or retire the compatibility readers.

### Occupied generation and policy feedback

The branch now carries revision-bound occupancy queries, mixed floor owners in `9f5a08c`, remeasured ground in `2b16f84`, live access in `3e01a26` and [site additions](../asset-packs/settlement/specialists/site/additions.ts) in `fce799e`. The [circulation host](../asset-packs/settlement/specialists/circulation/README.md) exposes independently composable measured providers in `6a5efcc`. The old hall, crossing and river-site readers remain compatibility oracles. Test their absence from production dispatch separately from their historical geometry.

[Local membership](../packages/solver/rules/constructive-goals.ts) can now trigger further positive requirements under lexical guards. Check the [survey extension tests](../tests/integration/generation/site-assessments.test.ts) for two independent specialist modules, missing evidence and downstream rejection driving a different placement. [Prompt discovery](../apps/world-host/director-translation/README.md) offers optional, scoped descriptions with one follow-up and an immutable host lock.

The next checkpoint supersedes the earlier gaps in SDK linking, retained circulation and relation-only publication. Lower sections record historical snapshots.

### Physical feedback and installed stock

[Worker negotiation](../packages/generation/specialists/negotiation.ts) in `72096e6` takes independent keyed producers, dynamic reads, alternative costs, remaining resource units and a joint checker. The [site worker](../asset-packs/settlement/site/negotiation.ts) couples terrain, water, frontage and stock placement to actual route acceptance. Earlier choices can change on downstream failure. [Spatial probes](../tests/integration/settlement/site-spatial.test.ts) include a positive bridge and an independently blocked road. No catalog name enters the common search. This still requires a compatible projection and independent verifier for each additional domain.

[Cumulative delivery](../packages/generation/planning/resolution.ts) selects semantic branches outside the worker. `cabf0e8` and `0492384` add independently registered site stock, rejection and recovery. `d6b41a8` records the occupied frame index. `d1f26ae` handles later revision portal placement and readback, and `c31ee6a` adds immutable floor anchors. Historical circulation geometry now has [composable providers](../asset-packs/settlement/specialists/circulation/stock.ts) in `f0bca4a` and `b9aed38`. Check the actual production entry before counting these as migration evidence.

## Rule and specialist refactor · 2026-12-12

A goal is an outstanding requirement in the current proposal. The same authoring API can demand a new role, restrict an existing one and define a preference. Expansion works from positive typed requirements. Measured predicates are checked against an actual candidate. A successful match alone gives no authority to create an entity.

| Work item | Implementation and verification |
| --- | --- |
| 1. Readable declaration | [Rule SDK](../packages/rule-sdk/README.md) compiles typed match, guard, references and effects. [Passage rules](../asset-packs/settlement/semantics/rules/passage.rules.ts) show the public style. |
| 2. One rule interface | [Compiler](../packages/rule-sdk/compiler/rule.ts) emits registration, descriptions and bounded executable data. [Mixed obligations](../tests/unit/rule-sdk.test.ts) exercise linked slots, reuse, hard, default, ranked and quantified demands. |
| 3. Pack structure | [Interior](../asset-packs/interior/README.md), [settlement](../asset-packs/settlement/README.md) and [nature](../asset-packs/nature/README.md) distinguish vocabularies, domain rules, specialists and construction. A direct measurement needs no fabricated rule. |
| 4. Host boundary | [World host](../apps/world-host/README.md) owns editing and reviewed model proposals. [Import restrictions](../eslint.config.mjs) fence engine and host from concrete packs. Historical surveying and compatibility live with the owning packs. |
| 5. Shared control flow | [Resolution](../packages/generation/planning/resolution.ts) handles competing closures, cost-ordered or spread assignment search and branch evidence. [Dependency execution](../packages/generation/specialists/execution.ts) runs bounded job groups and discovers new reads. The [coordinator](../packages/generation/execution/coordinator.ts) is the single admission, retry and publication boundary. |
| 6. Reusable geometry | [Spatial solver](../packages/spatial-solver/README.md) defines units, frames, distances, overlap, containment, orientation, support separations, connectivity, coverage and bounded search. [Independent oracles](../tests/property/spatial-solver.test.ts) vary transformations and degenerate cases. |
| 7. Builders and verification | [Site geometry](../asset-packs/settlement/builders/site/README.md) consumes checked plans. [Floor measurement](../asset-packs/interior/specialists/furnishing/placement.ts) requests stock evidence, proposes poses and checks the resulting transformed bodies before commit. |
| 8. Discovery | [Manifest installation](../apps/client/composition/installed-packs.ts) links lazy pack contributions and worker assets. [Extension tests](../tests/integration/generation/furnishing-semantics.test.ts) supply policy and measured predicates outside the base pack. A new presentation can contribute a view in the [player registry](../apps/client/player/capabilities/registry.ts). |
| 9. Director specificity | [Nested parameter contexts](../packages/contracts/admission/README.md#nested-parameter-contexts) compose with explicit roles, typed exceptions, group programs, population bounds and sparse fields. [One seat turned away](../apps/client/player/examples/joinery.json) exercises inheritance plus a local exception. |
| 10. Transparency | [Inspector](../apps/client/player/inspector/README.md) and [translation](../apps/world-host/director-translation/README.md) share the installed declarations. Search history distinguishes proposed offers, unresolved trials, verification and receipt. Restored views do not fabricate attempts. |
| 11. Generalization | [Public composition tests](../tests/integration/generation/pack-composition.test.ts), [supplier substitution](../tests/integration/generation/furnishing-evidence.test.ts), [pin comparison](../tests/unit/pack-rule-pins.test.ts) and all 25 examples through both [registry delivery](../tests/integration/player/example-delivery.test.ts) and [browser launches](../tests/browser/player-examples.spec.ts) exercise independent inputs. |

### Import migration

The former domain entry points under `@scenurgy/world-host` moved with their implementations.
The request editor, preset codec and translation session keep their existing names.
Applications can use the [installation API](../packages/generation/planning/installation.ts)
for discovery. A host or a test that needs a specific implementation can use the new exports directly.

| Former world-host subpath | Current module |
| --- | --- |
| `planning` | `@scenurgy/generation/planning` |
| `site`, `site/input` | `@scenurgy/settlement-pack/specialists`, `@scenurgy/settlement-pack/specialists/input` |
| `legacy-river-site`, `reference-terrace` | `@scenurgy/settlement-pack/legacy-river-site`, `@scenurgy/settlement-pack/reference-terrace` |
| `terrain-portals`, `terrain-portals/input` | `@scenurgy/nature-pack/portals`, `@scenurgy/nature-pack/portals/input` |
| `furnishing` | `@scenurgy/interior-pack/specialists` |

### What if the room or supplier changes?

A room requests a seated work surface but leaves its seat unnamed. A second room can name precise timber and override a single facing. Both use the same solver and measured stock. A third-party provider may implement a compatible interface and have entirely different dimensions. If its height invalidates reach, that trial is rejected and another legal offer can be tested. A hard pin removes that freedom. If every authorized branch fails or runs out of budget, the writer retains its previous revision.

A survey instead asks for shelter, an exact footprint and proximity to an independently named feature. The same trial lifecycle selects providers while the site pack interprets the metric and supplies feature cells and allowed foundations. A contradictory mandatory paint mark cannot be dropped to make the survey fit. The planner neither reads preset IDs nor infers a capability from English display labels.

Composition still depends on the active catalog and independently installed evidence. An arbitrary pair of unrelated catalogs cannot be merged into a single journal by adding JSON. New physical operations need a compatible provider and a verifier. Existing stage limits, per-domain capacities and retained-world mutation restrictions still apply. These boundaries keep [P20](PROJECT_ISSUES.md#p20) open for the broader Stage 1 coverage gate.


### Local verification of the refactor

The Node 22.16.0 coverage run passed 1,233 tests in 199 files. Configured coverage reached 98.27% of lines, 98.71% of functions and 89.12% of branches. The local run used two reusable workers and longer command-line timeouts after a concurrent run exceeded the machine's scheduling budget. The repository test timeouts and coverage thresholds are unchanged.

```sh
npx vitest run --coverage --maxWorkers=2 --minWorkers=1 --no-isolate --testTimeout=30000 --hookTimeout=30000
```

The [publication race test](../tests/integration/generation/generation-coordinator.test.ts) saturates diagnostic capacity with 180 offers, advances the World during verification and checks the last three records. An exact revision must show the rejection. A retryable request must show the winning verification and publication. The [schedule tests](../tests/integration/generation/furnishing-schedule.test.ts) vary worker completion order and compare the actual saved World.

## Continuing a bounded world from flight

The footprint and source are separate from approval. [Ranked selection](../apps/client/composition/site/regional-selection.ts)
can choose a road and reachable lot from an eligible coarse region without
scanning the intervening world. [Joint publication](../apps/client/composition/site/README.md#atomically-release-one-already-held-raised-pair)
takes an already approved hold, checks both native outputs independently and
publishes both or neither through the ordinary world writer. A missing or
changed survey is not evidence that the region is empty. The proof covers one
road and one dwelling, not a complete new city.

The optional **Reviewed regional expansion** tool now provides an explicit
[Review next region](../apps/client/player/README.md#review-the-next-region-during-free-flight)
action. It reads a hard continuation declaration from the authenticated
original Director request; the viewed location only selects a bounded window.
The ordinary flight G key still requests projected terrain. In a separate
native test the same declared role and verified dwelling are observed after
reopen. The browser test checks cancellation and out-of-scope review without
a World write. Old worlds without that declaration gain no authority.

An eligible live root can separately approve the hold and apply the pair
through the flight controls. Cancelling during verification or leaving the
reviewed region creates neither body; an already approved hold is retained.
An ordinary saved checkpoint now reopens both verified native owners at the
authored far window with the same Player tool: use **Continue → Free flight → G**.
The [cold window test](../tests/integration/settlement/site-flight-region.test.ts)
checks 25 terrain pages, distinct owners, the pitched threshold, and the
original terrain alone if either member cannot be verified. Continue remains
read-only and the initial live viewport is not a new edit authority. These
are steps toward, not proof of, continuous city-scale placement.

## Mixed-scale checkpoint

On 2026-12-12 the branch advanced from [the prompt integration](https://github.com/Fleynaro/Scenurgy/commit/555b82a54ada20ae89d7fe04a1a709b401559405) through [exclusive grants](https://github.com/Fleynaro/Scenurgy/commit/f2cad669bf096010fe31d16aa1a4475d511a476a), [bounded role and owner alternatives](https://github.com/Fleynaro/Scenurgy/commit/da1d7bdc0740a4c5353958145abd622d76c27017), [physical floor evidence](https://github.com/Fleynaro/Scenurgy/commit/c9690d3936b79d8af53992baf1637091577449ab) and [site 1.4](https://github.com/Fleynaro/Scenurgy/commit/b0555cdad67bc6852dd96c6451fc412441e1f46a). The [new menu inputs](../apps/client/player/examples/mixed-intent.md) share the same code path as prompt proposals and manually authored requests.

The goal is the set of conditions that must be true in the accepted world. Rules add necessary obligations under the current choice of activity. For example, two active work surfaces each need a reachable place to sit. Pins, quantities and the selected supports are jointly tested. A failed contact can change a seat, provider, position, count within the requested interval or provisional terrain. The [host](../asset-packs/settlement/specialists/site/generation.ts) retains the original constraints and authorizes complete alternatives separately. Only the verified result enters the journal.

| [Review finding](../reviews/2026-12-11-goal-driven-generation.md) | Implemented check | Remaining boundary |
| --- | --- | --- |
| R1 · Site boundary | [Physical projection](../asset-packs/settlement/site/footprint.ts) covers both detail levels and shared entrance cells. [Reservation tests](../tests/integration/settlement/site-reservations.test.ts) independently compare emitted vertices. | An enclosing rectangle can be conservative. |
| R2 · Derived markers | [Positive entailment](../packages/solver/rules/positive-terms.ts) reads registered logical connectives. [Closure tests](../tests/unit/constructive-goals.test.ts) compare direct and inferred checks and their evidence. | Opaque constructive alternatives cannot safely imply both branches. |
| R3 · Seated reach | [Functional ports](../asset-packs/interior/layout/seated-use.ts) check relative rise, reach, usable patch and actual triangles. A 2.20 m worktop cannot serve an ordinary chair. | One static seated profile, no articulated motion proof. |
| R4 · Reused exceptions | [Station evidence](../asset-packs/interior/specialists/furnishing/membership.ts) preserves each authorized pair and default version. Rebinding does not infer permission from orientation. | Older membership-only evidence cannot prove multiple exceptions. |
| R5 · Equivalent explicit predicates | [Local guards](../asset-packs/settlement/specialists/site/local-rules.ts) evaluate the actual directed assignment. Explicit access and usability demands run on the floor path too. | Unobserved predicates report incomplete context. Positive local uses can now trigger further construction. Unknown predicates cannot authorize a new role. |
| R6 · Missing candidates | [Symbolic choices](../packages/solver/rules/constructive-alternatives.ts) retain different eligible owners and peers. [Floor controls](../tests/integration/generation/furnishing-evidence.test.ts) cover seven available seats and an existing reservation. | Larger products may consume the budget. |
| R7 · Occupied world | Revision-bound occupancy and retained capacities feed mixed fresh and retained plans. See [current evidence](#integrated-recovery-audit). | Existing assets retain identity and physical pose. Unknown or insufficient occupancy evidence fails closed. |
| R8 · Pedestrian crossing | [Slope](../asset-packs/settlement/site/road-profile.ts) uses the actual run between bearing edges. [Native traversal](../tests/integration/settlement/site-exploration.test.ts) checks both directions, including recovery. | A rise of 0.32 m at 1 m pitch is refused. A larger pitch can support a greater rise. |
| R9 · Alternate bridge | [Transport](../asset-packs/settlement/site/roads.ts) preserves both eligible bearings for a painted crossing until route checks finish. | Unpainted route search remains bounded. |
| R10 · Passive stock | [Access policy](../asset-packs/settlement/semantics/site-stock.ts) follows actual entrances, required uses and connections. A passive rock may be surrounded. | A requested path still needs a physical approach. |
| R11 · Pack installation | [Trusted registrations](../apps/client/assets/committed/installed-packs.ts) feed the player and workers with pinned dependencies. A separate floor supplier survives a cold rebuild. | Trusted, bundled providers only. Site kits can contribute their own named stock and rules under a new lock. |

### What if the request changes in 1.4?

The [public site tests](../tests/integration/generation/site-populations.test.ts) send one variable for exactly two houses, a group containing a named work surface and an area-based density. Other cases exchange the two river records or remove a clearing from a worker reply. Verification rejects those changes. A smaller admissible count can rescue a tight parcel. A hard minimum or a zero type cap survives every attempt. The [editor tests](../tests/unit/site-prompt.test.ts) read the same canonical command back after editing a named group. [Translation notes](../apps/world-host/director-translation/README.md#mixed-scale-site-prompts) separate blind model samples from the scripted browser check.

The site budget covers 80 stock roles, up to 16 named features, a 5–48 cell square at 1–10 m pitch and 32 complete provider trials per delivery. It includes helpers and work spent on rejected candidates. These are installation limits. Neither the kernel nor the UI dispatches on the number of examples, the prompt text or a menu name. See [what changed in the four existing inputs](../apps/client/player/examples/README.md#ten-mixed-scale-inputs) and the [measured results](STAGE_1_IMPLEMENTATION_STATUS.md#mixed-scale-composition). Historical evidence below reflects the versions at the time.

## Reproduction and scope

On 2026-12-11 the implementation branch was at [879e963](https://github.com/Fleynaro/Scenurgy/commit/879e9636fc332e261b2100915cd3bb927932b3f3). [Merge e97b2b0](https://github.com/Fleynaro/Scenurgy/commit/e97b2b0b652784d93239bb85276535ff8254f352) incorporates main at `5eb5408`. The following inventory describes the recovery through [e4038ad](https://github.com/Fleynaro/Scenurgy/commit/e4038ad4059d37bfe23d225b21005fd764365431). P20, T04 and T05g remain in progress.

Open **New world → Ready-made examples → A seated workspace → Generate world**. The [entire portable request](../apps/client/player/examples/seated-workspace.json) has an empty entity array, one hard `layout:seatedWork()` constraint and a metric extent. The client supplies the normal World address, catalog and seed. The only inputs describing furniture are in the installed rules and provider contracts.

1. A scope rule requests a work surface with `layout:seatedUse(surface)`. A matching explicit use already covers this slot.
2. A second rule requires seating for that use through `layout:assigned(surface, seat)`. An existing directed hard assignment can cover that slot. An idle surface gets no such obligation.
3. The service rule requires access and a replaceable orientation. Its access goal activates the spacing rule. A contrary mandatory orientation affects just the specified pair. It leaves access mandatory.
4. The host searches concrete provider assignments. For each trial, reference geometry supplies dimensions, the placement worker proposes poses and independent probes recheck transformed bodies, support, approach space and height. The semantic solver evaluates every hard root and applicable rule. F11 checks the joined identities, bindings and directed scopes before one atomic publication. A rule activation alone supplies no physical evidence.
5. An occupied root can rebind compatible identities without movement, including under different local names. A receipt-only success keeps the same revision. Recovery rebuilds the exact pinned recipes without searching again. The older two furniture examples retain their 1.1 lock.

## The same goal planner on another domain

The [access installation](../asset-packs/settlement/specialists/access/README.md#request-a-connection-without-enumerating-roles) accepts one hard `ingress:connect()` constraint and no entities. Both access and furnishing call [the same host planner](../packages/generation/planning/goals.ts). Each delivery has a bounded allowance. The registered settlement rules derive an area, a served-area requirement, a passage and a directed membership. The survey and existing guard decide which physical obligations apply.

With the same catalog and the same root goal, [the public tests](../tests/integration/generation/access-goals.test.ts) produce paving on dry terrain and a supported span over water. The tests restore collision and visible geometry from the journal. An explicit area or a full directed assignment can already cover the corresponding slot. A pinned dry-only design over water leaves the journal empty. [An independent provider](../tests/integration/generation/access-extension.test.ts) satisfies a 32 m crossing without authored child roles. The original access catalog remains available under its exact digest. This feature is available through the generation API. The player passage example continues to exercise the separate terrain portal.

## Composed surveys

The [site host](../asset-packs/settlement/specialists/site/README.md) applies the same positive goal closure to several domain interfaces under one digest-checked catalog. Providers are ranked only after hard bounds have been intersected. A mixed-radix traversal spreads early trials across the product, including when the product exceeds the integer range. [Independent tests](../tests/unit/provider-alternatives.test.ts) enumerate an unequal 60-tuple product and exercise 100 binary decisions under a two-trial cap. An untried combination stays unknown.

The [held-out probes](tests/GENERATION_GENERALIZATION.md) change role identities, styles, placements, graphs, samples and provider eligibility. A generic contact port ties the two participating service interfaces to physical reach. Fixed roles and shared ports cannot acquire a weaker obligation by skipping that check. The [older specialist inventory](#inventory-of-generation-paths) remains relevant to historical locks. For current interior support and the remaining cross-catalog boundary see the [integrated audit](#integrated-recovery-audit).

## Inventory of generation paths

The shared [gateway](../packages/contracts/admission/gateway.ts) admits the original IR. The [coordinator](../packages/generation/execution/coordinator.ts) acquires fresh grants per attempt, runs the selected execution policy and sends joined verification to the [journal](../packages/world/history/journal.ts). The [installation registry](../packages/generation/execution/installed-layouts.ts) resolves the recipient's trusted catalog lock. Access and furnishing share the goal expansion stage. Each lock still selects one spatial execution policy. Different capabilities in the registry do not yet share a single cross-domain search.

| Owner and classification | What reaches verification | Bounded assumption and exit test |
| --- | --- | --- |
| T04 reusable semantic kernel | [Constructive program](../packages/solver/rules/constructive-program.ts) → [goal agenda](../packages/solver/rules/constructive-goals.ts) → [catalog overlay](../packages/solver/rules/catalog-overlay.ts), [role solving](../packages/solver/roles/roles.ts) and [logical sessions](../packages/solver/solving/session.ts). [Direct positive triggers](../packages/solver/rules/relation-program.ts) and [grounded matching](../packages/solver/rules/relation-matches.ts) retain separate supports. | Scope, typed role, unary and ordered direct binary matches. One existential per activation. No general negative recursion or arbitrary endpoint choice. [Closure oracle](../tests/unit/constructive-goals.test.ts) checks disjoint scopes, cycles, aliases, cancellation and collisions. Extend it to selection-dependent guards and ambiguous covered slots. |
| T04/T05 reusable offer search and trusted operation linkage | [Eligible outputs](../packages/contracts/catalogue/catalog.ts) → [finite alternative domains](../packages/solver/solving/provider-alternatives.ts) → [registry](../packages/asset-runtime/registry.ts). [Capability offers](../packages/generation/specialists/capability-offers.ts) and [specialist graph](../packages/generation/specialists/specialist-graph.ts) support bounded operations. | Concrete output pins and recipe checks are compulsory for multiple outputs. [Registry tests](../tests/integration/assets/asset-registry.test.ts) and [finite enumeration](../tests/unit/provider-alternatives.test.ts) check substitutes and refusals. Still need one shared planner for dynamically returned prerequisites and coupled jobs across families. |
| T05g furnishing domain rules and geometric specialist | [Pack policy](../asset-packs/interior/semantics/layout-vocabulary.ts) → [goal planning](../asset-packs/interior/specialists/furnishing/planning.ts) → [offer and assignment projection](../asset-packs/interior/specialists/furnishing/demand.ts) → [measurement](../asset-packs/interior/specialists/furnishing/placement.ts) → [semantics](../asset-packs/interior/specialists/furnishing/semantics.ts) and [joined verification](../asset-packs/interior/specialists/furnishing/generation.ts). | Replaced concrete stock counts and room equality with functional types and enclosed subvolumes of one flat 8 × 8 m survey. One station per member, no mixed occupied edits. [Public tests](../tests/integration/generation/furnishing-goals.test.ts) and [independent extension](../tests/integration/generation/furnishing-extension.test.ts). Next prove capacity-aware sharing and adding to a surveyed occupied World. |
| T05g access domain and geometric specialists | [Settlement policy](../asset-packs/settlement/semantics/access-vocabulary.ts) → [typed obligations](../asset-packs/settlement/specialists/access/observations.ts) → [installed offers](../asset-packs/settlement/specialists/access/catalog.ts) → [access execution](../asset-packs/settlement/specialists/access/world.ts) and [independent proof](../asset-packs/settlement/specialists/access/geometry/proof.ts). | One fresh area and straight horizontal passage on the surveyed frame, up to eight linked providers. [Extension](../tests/integration/generation/access-extension.test.ts) and [lifecycle](../tests/integration/crossing/access-lifecycle.test.ts) cover hard pins, invalid geometry and destroyed endpoints. Next join multiple access and furnishing demands under one planner and lock. |
| T06/T09 terrain and portal specialists | [Relief generation](../asset-packs/nature/specialists/elevation/terrain-generation.ts) checks its bounded field. [Portal request](../asset-packs/nature/specialists/portals/request.ts) → [generation](../asset-packs/nature/specialists/portals/generation.ts) → [materialization](../asset-packs/nature/specialists/portals/materialization.ts) checks the aperture and retained geometry. | Single relief role and single directed pilot portal remain distinct installations. Preserve [terrain](../tests/integration/generation/semantic-terrain.test.ts) and [portal](../tests/integration/generation/terrain-portals.test.ts) evidence while moving field and aperture demands into joint search. Require several connected features and a negative blocked opening. |
| T06/T08 reference-only readers | [Hall](../apps/client/hall/requirements.ts) and [crossing](../apps/client/crossing/requirements.ts) feed [finite layout](../apps/client/composition/finite-layout.ts) with enumerated roles, bounds and topology. Explicit test links preserve their old measured witnesses. | The [default installation](../apps/client/composition/installed.ts) refuses their locks. Keep the [hall integrity](../tests/integration/hall/hall-semantic-integrity.test.ts) and [crossing regressions](../tests/integration/crossing/crossing-generation.test.ts) until shell, stair, support, route and crossing jobs compose on changed bounds with one feature omitted or replaced. |
| T06/T08 reference-only river site | [Fixed requirements](../asset-packs/settlement/compatibility/river-site/river-site-requirements.ts) → [survey and siting specialists](../asset-packs/settlement/compatibility/river-site/river-site-specialists.ts) → [joint check](../asset-packs/settlement/compatibility/river-site/river-site-generation.ts). | A four-role site or its five-role house variant remains an explicit compatibility fixture. Keep [site](../tests/integration/settlement/semantic-river-site.test.ts) and [house](../tests/integration/settlement/semantic-river-house.test.ts) tests. Require composable parcel, approach, setback and optional frontage goals before retirement. |
| T05/T10 trusted player wiring and diagnostics | [Player capabilities](../apps/client/player/capabilities/registry.ts) connect the form, reviewed text, Director JSON and [portable inputs](../apps/client/player/examples/README.md) to installed hosts. The [diagnostic probe](../apps/client/diagnostics/static-generation-probe.ts) exercises one static worker path. | The browser links reviewed versions only. Test packs install through real registries in the integration process. The [browser examples](../tests/browser/player-examples.spec.ts) check launch and disposal. A diagnostic or fixture never counts as a release composition. |

## What if the request changes?

- **GD01 and GD03.** The same furnishing catalog covers an empty role list, several named surfaces, an idle sibling, scoped finishes, explicit multiple seats, duplicate support and a translated volume. The public test compares the derived role IDs and rule sources with the published bindings. Moving the query to a neighboring volume cannot borrow the original use group. The scope includes the full approach space. General nested contexts and shared seat capacity remain open.
- **GD02 and GD04.** A test installation supplies a separately pinned high-backed seat. The area goal succeeds with a shorter alternative after the first measured object exceeds a one-metre ceiling. A mandatory tall seat cannot be replaced. A provider of the same chair type with opaque recipe data survives cold reconstruction. A hard finish still needs a provider accepting that parameter. A different test installs a 32 m crossing after a 28 m provider fails. Extensions require a manifest, trusted executable and corresponding evidence contracts. They require no new case in the semantic kernel.
- **GD05.** The floor budget covers eight roles, 4,096 closure visits per delivery, up to 256 discovered offer rows per plan and 16 joint trials by default, configurable up to 64. These are host work limits. The survey bounds describe actual available observations. [Retry tests](../tests/integration/generation/generation-coordinator.test.ts) check delivery identity. [Finite search](../tests/unit/finite-search.test.ts) returns an unresolved input budget before evaluating an oversized model. A refused candidate cannot publish facts, and exhausted alternatives cannot prove global impossibility.
- **GD06.** [ESLint](../eslint.config.mjs) checks import boundaries for the kernel and packs. The two scoped constructive rules belong to the interior pack. The kernel knows the arity, type guard, slot and evidence contract. It contains no workstation or example dispatch. The release audit still requires all ten production compositions, cross-family prerequisite feedback, browser and device evidence on the final release candidate.

### Declared uses and independent geometry checks

An independent exercise on the 1.2 installation found implicit furnishing on an idle object, duplicate scope supplies, a subcell rounding error and a bed beneath interpolated terrain. The [scope agenda](../packages/solver/rules/README.md) now distinguishes a guaranteed declaration, a demanded use and a merely possible implementation. The [site checks](../tests/integration/generation/site-composition.test.ts) vary four implementation and activity pairs. The [editor](../tests/browser/site-editor.spec.ts) binds a use to one of two identical tables. Explicit incompatible demands stay visible. Multiple ambiguous idle bindings require a directed choice. [Physical tests](../tests/integration/settlement/site-exploration.test.ts) intersect actual triangles at four off-centre points and check a forced conflict against an unchanged journal. A second translated work area on a 1.3 m survey must simultaneously meet exact upper and lower distance bounds across a river. The solver still requires a pinned stock installation, and this audit does not certify an independent pack, full content integration or the physical device.

## Verification by revision

The [1.2 Foundation run](https://github.com/Fleynaro/Scenurgy/actions/runs/48821217366) on [5352da7](https://github.com/Fleynaro/Scenurgy/commit/5352da72e1f09ff5a4b7eb9b44d8785dcc2d1631) passed 918 Vitest and 120 Chromium tests before the changes above.

The [1.1 Foundation run](https://github.com/Fleynaro/Scenurgy/actions/runs/48816559535) on [0030c14](https://github.com/Fleynaro/Scenurgy/commit/0030c144535ad320f9ac1594b662368a35e15df3) passed 903 Vitest and 118 Chromium checks. A subsequent [physical probe](../tests/integration/settlement/site-exploration.test.ts) exposed undersized rail spacing at one metre per cell. The 1.2 candidate adds the [measured walkway](../apps/client/rendering/site/README.md#walking-and-sight), negative clearing constraints, full-domain placement checks and coverage of the site host, survey, construction and editable sketch data. The catalog change requires the original checkout to view earlier site saves.

At [4000fd7](https://github.com/Fleynaro/Scenurgy/commit/4000fd7ef900b038c06b359dd74efb10bc40ef93), 901 Vitest checks passed in 170 files on Node 22.16.0, including the [125 new combinations and ten negative controls](../tests/integration/generation/site-variants.test.ts). Aggregate configured coverage reached 97.23% lines and 86.81% branches. The [ten labelled captures](https://github.com/Fleynaro/Scenurgy/blob/0030c144535ad320f9ac1594b662368a35e15df3/apps/client/player/examples/sites.jpg) came from the 1.1 production player after the [service validation change](https://github.com/Fleynaro/Scenurgy/commit/358ceb62ae5495db36decf3a7027f89deb5290d6), before adding the expandable explanation. The [grid](../apps/client/player/site-editor/composer.png) is the initial editor in development. Both used the local gamepad workaround described below. These captures have no standing as device or approved baseline evidence.

At [5712287](https://github.com/Fleynaro/Scenurgy/commit/571228787e277993220a23318663103cf41ed149), the [unmodified Foundation job](https://github.com/Fleynaro/Scenurgy/actions/runs/48809466105) passed 747 Vitest and 116 Playwright checks. That job predates service coupling, the construction edition change and the extra challenge cohort.

At [e4038ad](https://github.com/Fleynaro/Scenurgy/commit/e4038ad4059d37bfe23d225b21005fd764365431), all 701 Vitest tests in 161 files passed locally, with 97.21% line and 86.71% branch coverage. The build, ESLint and documentation checks passed. After sharing the planner, both browser profiles repeated the scoped furnishing and workspace launch checks successfully with the local gamepad workaround described below.

At [5f20d9a](https://github.com/Fleynaro/Scenurgy/commit/5f20d9a6623f2de49d3301e016ae922ae9f32dc0), the unmodified [Foundation workflow](https://github.com/Fleynaro/Scenurgy/actions/runs/48798046929) passed all 90 Playwright checks and replayed positive and negative evidence. This run predates the shared access planner.


The build with TypeScript checks, ESLint, documentation links and seven fixture-tool tests passed. Vitest passed 695 tests in 160 files with 97.16% line and 86.71% branch coverage. Vite warned about the roughly 619 kB minified scene chunk. This remains a performance review item.

The local player, furnishing and foundation suites passed 25 checks in each of the development and production Chromium profiles. Both profiles replayed the positive and negative reports. The local headless environment crashed on gamepad discovery. An uncommitted browser initialization script disabled gamepad polling and gamepad event subscriptions for these runs. It left the application code, rendering and assertions unchanged. Reviewed four orthographic views and a perspective of the earlier layout, plus the new scoped request's perspective. Gamepad support, physical device performance and the complete release suite are outside this local evidence.

## Reproduce

Run `npm run build`, `npm run lint`, `npm run test:docs`, `npm run test:fixture-tools` and `npm run test:coverage` at the repository root. With the pinned Chromium installed, run `npm run test:browser -- furnishing.spec.ts player-examples.spec.ts` for the focused visual checks. The release checklist and replay evidence remain separate.
