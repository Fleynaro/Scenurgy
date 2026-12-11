# Search and sessions

[Parent module and public entry](../README.md)

Owns finite search, objectives, propagation, tie breaking and instrumentation over a bounded problem. Native geometry, worker lifetime and immutable publication are owned elsewhere.

**Start here:** [session.ts](session.ts). The parent guide links the public contracts and the relevant tests; external callers should use the package’s existing exports.

[Candidate ranking](candidate-ranking.ts) retains an incumbent and its measurement gaps for one policy class. Finite search separately holds hard-feasible assignments that keep a registered [predicate default](../rules/README.md#scoped-predicate-defaults) and verified counterexamples. Both use the same soft objective and seeded tie policy. Only complete mandatory evidence and model exhaustion release a defeated default. [Finite search tests](../../../tests/unit/finite-search.test.ts) compare 128 closed/open models against an independent enumeration and exercise budget and cancellation boundaries.

The same finite-search suite exhaustively checks 512 three-offer models with three grounded instances, including alternative exceptions, multiple simultaneous losses, and an inevitable loss isolated in one observed assignment.

[Provider alternatives](provider-alternatives.ts) resolve an admitted interface to each eligible provider, concrete output and verified package pin in the [catalog](../../contracts/catalogue/README.md). An explicit implementation pin narrows discovery before the offer budget is charged. This metadata lets the host grant every allowed binding up front. Outcomes and writes still depend on independent physical and semantic checks.

`searchProviderAlternatives` traverses the joint finite assignments in canonical role, provider and type order, retaining one index per role. Each asynchronous trial can return a witness, reject its exact assignment or report a gap in its evidence. A later sibling may succeed after an unknown or a geometric rejection. A stale attempt stops immediately. The branch budget includes failed trials, and reaching it with unvisited combinations yields `BudgetExceeded`. Even exhaustion of exclusively rejected trials reports only `RejectedAssignment` for the admitted model and scope. A new complete search may be made on authorized fresh inputs.

Run `npm exec vitest run tests/unit/provider-alternatives.test.ts tests/integration/generation/furnishing-extension.test.ts`. The [finite oracle](../../../tests/unit/provider-alternatives.test.ts) covers two coupled roles, multiple outputs per provider, inactive sibling outputs, pinning, exact budgets and cancellation. The [public extension](../../../tests/integration/generation/furnishing-extension.test.ts) registers a high-backed seat under its own namespace, measures it against a ceiling and checks the chosen durable recipe on recovery. A second provider shares the built-in chair’s exact output class and accepts only an empty input. Its opaque recipe survives cold rebuild, while a mandatory joinery finish narrows the role to an implementation whose input schema can supply that finish.
