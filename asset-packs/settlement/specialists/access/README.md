# Demand-led access

[Settlement specialists](../README.md) · [Goal-driven generation](../../../../docs/GOAL_DRIVEN_GENERATION_PLAN.md) · [Shared generation coordinator](../../../../packages/generation/README.md)

[Access composition](world.ts) keeps the same catalog for level paving and a spanning
deck. The [semantic read adapter](observations.ts) binds scoped observations and the
[settlement policy](../../semantics/README.md) derives obligations
before the [spatial specialists](geometry/README.md) propose measured alternatives.
[Evidence preparation](evidence.ts) checks the exact installed implementation, measured surface and passage envelope against the captured survey. The coordinator runs the logical session, reconstructs the selected evidence independently at
F11, and admits exactly one publication. Cold readback reconstructs the owned claim against the
same catalog and root context without writing.

[Access installations](catalog.ts) load independently pinned manifest bytes with the shared catalog loader. An implementation links its provider symbol, design, version, advertised predicates and independently checked materializer. The design artifact pins the registration. The requested subtype, explicit design and inferred hard effects restrict eligible providers. The shared offer registry enumerates their alternatives and the normal logical solver checks the bindings. At most eight providers participate in a single access installation. F11 and cold restore rebuild only the chosen provider. The original access lock and witness bytes remain readable.

The [extension regression](../../../../tests/integration/generation/access-extension.test.ts) installs a variable-length stone beam beside the 28 m deck in one World catalog. The public dispatcher finds the beam for a 32 m crossing. An explicit rigid-deck pin, damaged collision indices and a changed implementation edition each yield a refusal in their respective scope. An added installation enters the same public handler through `installedWorldGeneration(options, [accessLayoutCapability(installation)])`.

If an exact provider cannot repeat its measured evidence at the writer check, the
same regression keeps `IncompleteContext`, a known `RejectedAssignment`, and
`BudgetExceeded` distinct. The existing area, original bridge and its reservation
remain unchanged; an ordinary retry can add the independently pinned new passage
after the proof becomes available. Cold recovery reconstructs both reservations
under their own bounds and never retries the failed trial.

Each command selects an area and a straight passage within the complete reference survey. [Occupied placement](occupancy.ts) can bind existing owners, create a disjoint passage for a retained area or let a second area share an independently verified passage. Each member's support and water crossing is remeasured in its own captured envelope. The requested projection has a complete bounded inventory of at most 100 live constructions and claims. Up to 16 members per area and 16 sharing areas per passage are reconstructed. When a compatible area has an unusable member, the [branch search](world.ts) can try another compatible area or a permitted new area. [Historical reconstruction](materialization.ts) checks newly bound foreign bodies before reusing a deck. The exact old planar claim, creation revision and owner survive receipt-only reuse. A partly overlapping footprint cannot borrow authority from a neighboring deck. Pass `restoreAccess(journal, signal, installation, owner)` to reconstruct a particular later passage. The [occupied-reach test](../../../../tests/integration/generation/access-occupied.test.ts) compares both meshes after saving and recovering three publications and a receipt-only fourth command.

The logical search accepts up to 62 authored hard constraints alongside its identity and catalog checks. Larger hard requests return `BudgetExceeded` before spatial work. Cold projection requires a live area and passage. The World retains the earlier receipt, edge and reservation after a deletion so history remains queryable. [Lifecycle regressions](../../../../tests/integration/crossing/access-lifecycle.test.ts) exercise these boundaries through the installed dispatcher and a recovered journal.

## Read scope and installation

Use `@scenurgy/settlement-pack/specialists/access/world` for draft, installation,
generation capability and restore. The sibling `catalog` export links independently
pinned provider bytes and implementation registrations. The `geometry` export gives
additional implementers the typed passage, survey, surface bounds and support helpers.
The `observations` and `evidence` exports expose scoped read adapters for integration tests.
Only the application selects installed editions. No module here imports an application.

[Observation binding](observations.ts) passes the trusted owner, captured World and timeline,
catalog, revision, admitted role bindings and measured context to the
[rule evaluator](../../../../packages/solver/rules/README.md). An unrelated owner receives
no facts. Missing water observations remain unknown. A mandatory subtype or exact design
constrains eligibility before preparation, and F03 checks the selected identity.
[Access policy tests](../../../../tests/integration/generation/access-policy.test.ts)
exercise reversed membership, stale context and incomplete reads.
Run `npm exec vitest run tests/integration/generation/access-goals.test.ts tests/integration/generation/access-extension.test.ts tests/integration/generation/access-policy.test.ts`.

## Request a connection without enumerating roles

Use the catalog from `installedGoalAccess()` when opening a new World. Create the normal envelope for the surveyed extent, then submit it with no declared roles.

```ts
const request = {
  ...accessDraft(journal.head(), min, max),
  entities: [],
  constraints: [author.require("connectSite", "ingress:connect")],
};
const entry = await installedWorldGeneration();
const result = await entry.handle(journal, request, signal);
```

[Shared goal planning](../../../../packages/generation/planning/README.md) derives a served area, a passage and the ordered membership. The same program accepts a named `ingress:serve(area)` and can reuse a declared directed membership. The scope survey selects the applicable predicates. A provider must supply measurements for every active predicate, including crossing support where observed water requires it. The F11 check repeats the proof with only the selected provider. Neither role IDs nor a connection goal specify a bridge.

The original `installedAccess()` still returns the historical lock for callers that supply both roles. The dispatcher links both versions. Use `installAccessProviders(packs, true)` to link the scope policy alongside independently pinned providers. The [public tests](../../../../tests/integration/generation/access-goals.test.ts) exercise both land and water. A single command declares one area and one straight passage. Subsequent commands can add disjoint connections or share a proven passage under explicit reuse rules.
