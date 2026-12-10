# ADR 0001 — Narrative execution, forward progress and continuity

- Status: Accepted (design), 2026-12-10; implementation and verification pending.
- Decision authority: owner instruction to repair all eight narrative findings.
- Baseline: [9135ddee](https://github.com/Fleynaro/Scenurgy/commit/9135ddee9c82ba467ad338de418ba6213ba7c393).
- Evidence: [narrative stress tests](../NARRATIVE_DIRECTOR_STRESS_TESTS.md); status: [project issues](../PROJECT_ISSUES.md).
- Normative behavior: [engine plan](../IMPLEMENTATION_PLAN.md), [semantic plan](../SEMANTIC_LAYER_PLAN.md).

## Context

The second adversarial review found that the static rule/constraint model can describe diverse openings, but cannot alone guarantee activation, uninterrupted forward progress, historical consistency, authority handoff or recovery. The engine must support arbitrary bounded opening contexts and adaptive stories without pre-generating the universe or adding story-specific core code. The prior six semantic repairs remain binding.

## Decisions and alternatives

| ID | Adopted direction | Rejected or deferred alternative and reason |
| --- | --- | --- |
| N01 | Runtime activation lifecycle, bounded dependency closure, actual World-clock setup/preroll and entry barrier. | Static Satisfied as scene ready: geometry does not establish action lifecycle or physics; mandatory planet: excludes space openings. |
| N02 | Keep F11, bounded retries and authorized safe planning windows; safe traversal frontier. | Unlimited optimistic retry can starve; stale merge loses serializability; fine-grained predicate validation deferred until proven. |
| N03 | Time-scoped genesis/refinement, completeness and causal provenance; distinct truth, belief, disclosure and plan; authorized abstract mechanics. | Retroactive fill of contradictory history and automatic plot rules violate committed facts and director control. A second semantic engine is unnecessary. |
| N04 | Choice epoch in V1; scoped exclusive leases and safe handoff before direct control; explicit ordering and disconnect policy. | Last packet wins or concurrent controllers are nondeterministic and can publish stale effects. |
| N05 | Durable director decision/outbox before dispatch, stable command identity, cursor reconciliation and matched safe checkpoint. | Client dedup alone cannot dedup newly generated decisions; distributed transaction across LLM call is unnecessary. |
| N06 | Typed graph transition descriptors and atomic mechanic effects across frames. | Generic teleport or simple connectedPath loses physical/temporal constraints; genre-specific core transport is not reusable. |
| N07 | Multi-source residency demands, explicit activity policy, finite resource arbitration. | Single camera/player radius or unloading-driven simulation changes lose action dependencies; simulate all entities is unbounded. |
| N08 | Bounded director negotiation with discoverable capabilities and classified failure. | Silent hard-constraint relaxation, infinite regeneration/re-prompting, and general dramatic-quality guarantees are unsound. |

## Consequences and sequencing

Preserve the three semantic concepts, single authoritative client, existing event pipeline, trusted pack SDK and F11. These records extend existing orchestration and storage contracts; avoid independent systems per genre. V1 choices require N04 context fencing, not full vehicle/player controller support. V1 save uses quiescence/reconciliation rather than arbitrary mid-action restoration. Offscreen abstract outcomes require registered implementations; unsupported cases defer. No unconditional seamless traversal under unbounded latency or memory demand.

M1 establishes causal metadata; M3 establishes bounded progress, frames and residency; M4 proves transitions and authority; M5 proves activation, negotiation and recovery with scripted director. Later packs and direct gameplay expand coverage. Exact APIs, device budgets, scheduler timing, storage implementation and performance targets require spikes and validation. These are implementation choices within the adopted contracts.

## Verification

- N01: NS02, NS03, NS04 — Static commitment is not runtime readiness. Bounded dependency closure, actual entry barriers and ordinary World-clock preroll; failure never rewrites committed facts.
- N02: NS03, NS11 — Keep F11; prioritize reachable frontier, reuse only revalidated artifacts, bounded retries and authorized safe planning windows; safe traversal fallback.
- N03: NS01, NS07, NS08, NS09 — Time-scoped genesis/refinement authority, completeness, separate truth/belief/disclosure and director-authorized offscreen effects.
- N04: NS08, NS09, NS15 — Exclusive channel leases, effect-time fencing, safe handoff, deterministic World tick ordering and disconnect policy; choice epochs in V1.
- N05: NS12, NS13 — Durable decision/outbox and input cursor; reconcile client outcomes and match save checkpoints; fence obsolete continuations.
- N06: NS03, NS04, NS05, NS06 — Typed graph edges with frames, mechanics, evidence, readiness, motion and atomic crossing; no implicit Euclidean connectivity.
- N07: NS10, NS11 — Multi-source bounded demand/lease arbitration; simulation activity independent of visual residency; explicit degradation or failure.
- N08: NS14 — Bounded capability discovery and repair loop; separate dramatic goals and hard requests; explicit blocked outcome.

Do not mark issues VERIFIED until the actual corresponding gates pass; no code or runtime tests are introduced by this ADR. The seven non-adopted F findings and other open risks retain their independent status.
