# Assigned objects on one supported floor

[World host](../../../../apps/world-host/README.md) · [Interior pack](../../layout/README.md) · [General role grounding](../../../../packages/solver/rules/README.md)

The [entry point](generation.ts) accepts ordinary World.Generate data against an independently surveyed 8 × 8 m floor in the layout:floor frame. A request can select a smaller translated volume inside this observation. The limit of eight roles belongs to this host. The [catalog](catalog.ts) pins the rules, setting, survey and budgets alongside the interior 1.2 manifest. The retained 1.1 installation reopens older saved worlds and portable inputs by their exact catalog digest. A cold fork can display commitments but cannot reuse root creation authority.

## Input and execution

Start from `emptyFloorDraft(head)`. Request a place to work in the current scope using a single hard goal. The [playable input](../../../../apps/client/player/examples/seated-workspace.json) contains no declared items or provider names.

```ts
const request = {
  ...emptyFloorDraft(head),
  constraints: [author.require("equip", "layout:seatedWork")],
}
```

[Planning](planning.ts) expands the registered obligation into a work surface with a seated use. The same rule can start at a named surface with `layout:seatedUse(surface)`. The second slot needs compatible seating assigned to that exact surface. Existing explicit hard uses and directed assignments can cover these slots. When the owner or seat is unspecified, the closure tries eligible declared roles before allocating another. Each candidate keeps its own exact F11 grant. A geometric rejection can move the same goal to a different owner while preserving every explicit object. Extra supports do not require extra pieces. See [goal tests](../../../../tests/integration/generation/furnishing-goals.test.ts) for provenance, grants, duplicate supports, reuse and neighboring scopes.

For direct requests add typed roles in any order. The abstract interfaces are `interior:WorkSurface` and `interior:Seating`. A narrower type such as `interior:Chair` excludes sibling implementations. Use `layout:assigned(station, member)` for each functional pair, optionally `layout:wood(role, "oak")` or `layout:style(role, "upholstered")`. The [pack](../../semantics/layout-vocabulary.ts) supplies allowed values per type. An unassigned member uses a free floor pose. A scoped replacement of the orientation effect can use `layout:facesAway(station, member)` for the same pair while preserving every clearance. See the [two-station test](../../../../tests/integration/generation/furnishing.test.ts) for a complete command, a spare, a contrasting piece, a deliberate exception and negative cases.

1. [Demand](demand.ts) validates the supported subset, resolves exact functional owners, and discovers a finite domain of eligible concrete outputs and their pinned providers per role. Unsupported modes, foreign constraints, ambiguous ownership, inapplicable exceptions and occupied surveys cannot silently lose a requirement.
2. [Measurement](placement.ts) first requests isolated reference stock through the host's trusted measurement port. A detached spatial trial uses its conservative bounds. Each selected placement then needs fresh independently measured triangles and all required support ports. The search port cannot certify support. No preview mesh or dynamic body is a source of logical evidence.
3. [Semantics](semantics.ts) uses formal program roles. Each direct assignment entails a use interface and an ordinary default orientation. A second rule demands measured access. The station is selected by explicit identity, never a sibling or nearest neighbour. Authored replacement targets the matched member only. Recipe properties and transformed forward vectors supply independent predicate evidence. Both directly requested and rule-derived access and usability predicates run against the same joined witness.
4. The writer checks final edges, identities, bindings, pins and joined geometry before publishing one F11 transaction. Recovery reads retained identities, assignments and poses, recomputes the reference geometry against the same dependency digest and never asks the planner for another arrangement.

Use `npm exec vitest run tests/integration/generation/furnishing.test.ts`. A bounded worker adapter must implement FloorOperations and respect the attempt signal. The scheduler submits at most two independent probes at a time. A single worker can complete each probe without waiting on another worker. The first view reuses the verified publication only while the root writer, revision, retained event batch and exact in-memory receipt agree. Each successful fresh assignment uses two reference builds per owner. Discarded alternatives can consume additional builds. Cold recovery performs one independent check per retained pose. The player reports both paths via `scenurgy.floor.reference_builds`. These counts exclude the separate render-buffer demands. The complete occupancy inventory includes live constructions and still-exclusive reservations. The eight-item capacity includes retained stock.

[Direct membership](membership.ts) certifies each station's outgoing assignment list and each member's incoming list at publication. The F11 check compares the actual joined indexes with the committed certificate. The same host can now answer Catalog.Discover, World.Generate and World.Query in sequence. Visibility expands only for the occupied floor's bound entities and the permitted direction. An unassigned member has a closed empty list. A different assignment, the reverse of an unauthorized selector, an absent owner or a stale revision cannot stand in for that evidence. Earlier event prefixes without closure records remain readable with unknown completeness. No inferred logical relation grants an actor optical recognition.

An occupied root with certified direct scopes accepts mixed `new`, `existing-only` and `bind-compatible` roles, including pinned World references and inferred requirements. [Identity planning](retained.ts) distinguishes caller-local names from durable owners and constructs separately authorized alternatives. The [solver](semantics.ts) can rebind a walnut seat and its table under unrelated names on a receipt-only path. A new seat may instead attach to that same fixed table. Joined placement keeps all old poses, recipes, neighboring solids and approach strips fixed; only newly authorized bodies occupy the smaller requested volume. The transaction publishes genesis, new directed edges, initial bindings and changed membership certificates together. Readback rebuilds the surviving inventory across revisions. The [occupied-floor regressions](../../../../tests/integration/generation/furnishing-occupied.test.ts) cover name collisions, tight and disjoint bounds, stable old bindings, replay and stale submissions.

A director may directly require `layout:faces(station, member)` or `layout:facesAway(station, member)` for an explicitly assigned pair. The two signed alignment tests are mutually exclusive on that exact pair. A mandatory away root therefore excludes the customary toward effect for that member before placement; the resulting scoped overlay still evaluates the mandatory root and all service/clearance invariants. At publication the incoming membership certificate binds the authorized replacement to the exact installed rule, effect, directed durable endpoints and floor. Readback recovers this certificate before the ordinary solver checks the replacement against the physical pose. A later query can name only the station, rename the roles, or assert a conflicting direction. Earlier journals containing only an unsigned membership hash can provide geometric observations but lack this evidence of a prior exception. The [facing integration](../../../../tests/integration/generation/furnishing-facing.test.ts) measures actual committed forward vectors, preserves a sibling's customary orientation, refuses conflicting or misdirected roots and repeats the check after cold recovery.

## Construction choices for a functional group

A fresh request can require one or more construction parameters for **all** declared or inferred members assigned to a specific station. The [parameter projection](parameters.ts) passes the complete provisional direct assignment graph to the shared [local rule grounder](../../../../packages/solver/rules/rules.ts). The lexical binding can have any admitted name. For example, include this object in the request's `rules` array when `east` is a declared table.

```json
{
  "id": "local:matching",
  "match": { "within": { "ref": "east" }, "via": "layout:assigned", "type": "interior:Chair", "as": "user" },
  "derive": [
    { "id": "finish", "op": "layout:wood", "args": [{ "var": "user" }, "walnut"] }
  ]
}
```

Construction projection accepts `layout:wood` and `layout:style` on the bound member. A guard may read the exact directed `layout:assigned` relation before construction. The reverse direction is false on a complete known pair. Geometry-dependent guards on construction choices require evidence unavailable at this stage. Additional verification-only effects stay in the admitted IR for the final solver. A second owner in the same room may have a different rule. Exact requirements intersect with each other and with direct material choices. An explicit oak requirement on a member of this walnut set produces `RejectedAssignment` before a probe runs. Every active guard and effect still requires its own evidence at verification. A group with no users produces no stock. Work exhaustion remains distinct from rejection. The original rule stays in the admitted IR and is independently checked against the prepared recipes during the trial and F11 verification. Telemetry counts local rules without storing their text. Generation never executes user code. The [integration cases](../../../../tests/integration/generation/furnishing.test.ts) swap the owner, reverse declarations, reload stock and check rejection without World writes. This fresh-only subset leaves defaults, slot-specific exceptions and occupied-floor edits open.

## Extension and feedback

Use `extendFurnishing` with trusted manifests and link executable implementations in the matching asset registry. A new catalog cannot mutate a retained World. A compatible provider with a different parameter schema remains eligible for an unconstrained role. A hard stock choice requires a matching parameter projection. Cold reconstruction sends the exact saved recipe through validation and a reference build. It never infers provider inputs from display labels.

The [extension test](../../../../tests/integration/generation/furnishing-extension.test.ts) exercises an independently pinned seating type under a one-metre ceiling and an independent provider of the same chair type with an opaque recipe. The first measured rejection permits the next assignment. A mandatory pin rules out incompatible substitutes. A trial limit of one leaves the outcome unresolved and no journal batch. The default is 16 trials, with a host maximum of 64. Across stale attempts the delivery retains the remaining trial and 4,096 logical visit allowances. Offer discovery admits up to 256 rows per plan. Aggregate spans record trials, logical work and derived roles without director text.

## Evidence and limits

The optional `inspect` observer receives the selected constructive expansion, grounded rule effects and committed role bindings after the writer stores a live receipt. For each affected seat it can distinguish an ordinary orientation from the exact director override or mandatory root that replaced it. Each clearance check links to the grounded access effect that activated it. On cold readback the observer receives independently verified owners, provider choices, poses and assignments with `partial: true`. See the [projection](inspection.ts) and [public generation regression](../../../../tests/integration/generation/furnishing-inspection.test.ts).

| Input | Evidence consumed |
| --- | --- |
| Hard `layout:assigned`, `layout:seatedUse` or `layout:seatedWork` | Directed bindings, complete membership, independently checked seated contacts and usable space |
| Explicit or derived `layout:needsAccess` and `layout:usable` | Same directed pair and verified placement, including approach, relative height and horizontal reach |
| Hard `layout:faces` or `layout:facesAway` | Signed dot product of the actual posed member and its assigned station |
| `layout:assigned` guard on a local construction rule | Exact provisional identities and directed membership in the candidate, then the published relation at verification |
| Direct material choices and local member effects | Intersection against the selected operation's schema and final retained recipe |

The [seated-use profile](../../layout/seated-use.ts) uses compatible v1 attachment and support ports. A place may expose several alternatives. The floor checks their common-frame height and reach before rebuilding; final confirmation requires an upward triangle belonging to each named part at the selected contact. Missing ports or measurements leave the request unresolved. These limits describe this installed activity. They establish static fit, without certifying a character animation or full-body reach around intervening objects.

The [regressions](../../../../tests/integration/generation/furnishing-evidence.test.ts) exercise a 2.20 m display surface, a false contact below the slab, a far-edge work patch, multiple authorized exceptions in a recovered world and seven named seats under the eight-role limit. The host supports up to 32 complete logical alternatives within its shared work budget and the independently configured physical-trial ceiling.

See the [parent module](../README.md) for the installation and responsibility boundaries.

## Independent policy packs

The [player installation](../../../../apps/client/player/capabilities/floor-installation.ts) links optional [semantic contributions](../../../../packages/generation/planning/semantic-contributions.ts) together with provider manifests. Use the exact layout dependency from the host and a separate policy namespace. A contribution supplies SDK declarations and versioned measured predicates. The host keeps the original layout pin, adds the policy manifest to the catalog lock, and admits observation rules over declared formal types. Reusing a formal name with conflicting types in one projection is rejected.

[Binding](semantics.ts) supplies a predicate with detached known arguments and the in-scope reference measurement, provider, type and pose at each entity operand. A missing observation remains unknown. The final publication check evaluates the predicate again against the independently measured evidence. A predicate can check a candidate but cannot extend the placement grant, mutate a plan or supply a membership relation. The [independent policy test](../../../../tests/integration/generation/furnishing-semantics.test.ts) requires seated use on an ordinary surface. The stock rules provide the seat and the independent rule limits its measured height. Reducing that height to 9 cm rejects the same branch without publication.

## Bounded measurement dependencies

[measureFloor](placement.ts) runs through the [common specialist executor](../../../../packages/generation/specialists/README.md#attempt-execution). A fresh trial first measures each authorized stock item at the origin. The layout consumes those exact recipes and produces poses and cross-owner contact alternatives. The installation check then requests one independent probe per returned pose, using those alternatives. Only the scoped provider for an admitted role may satisfy its probe. The resumed check joins sampled surfaces, reference fingerprints, transformed bounds and support contacts before the independent floor verification.

For N roles the fresh graph permits 2N + 2 jobs, 3N + 1 declared reads, a single replan and 2N + 3 invocations. Cold readback reuses saved recipes and poses, removing N origin jobs and reads and skipping proposal work. Each dispatch is fenced by the original writer and immutable World view. The successful attempt's job keys and aggregate counters are transient diagnostics. Recipes, receipts and saved checkpoints carry no scheduling details. The [worker ordering test](../../../../tests/integration/generation/furnishing-schedule.test.ts) compares canonical checkpoints, cold rebuilds and failure before proposal on cancellation or writer expiry.
