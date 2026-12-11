# Search and sessions

[Parent module and public entry](../README.md)

Owns finite search, objectives, propagation, tie breaking and instrumentation over a bounded problem. Native geometry, worker lifetime and immutable publication are owned elsewhere.

**Start here:** [session.ts](session.ts). The parent guide links the public contracts and the relevant tests; external callers should use the package’s existing exports.

[Candidate ranking](candidate-ranking.ts) retains an incumbent and its measurement gaps for one policy class. Finite search separately holds hard-feasible assignments that keep a registered [predicate default](../rules/README.md#scoped-predicate-defaults) and verified counterexamples. Both use the same soft objective and seeded tie policy. Only complete mandatory evidence and model exhaustion release a defeated default. [Finite search tests](../../../tests/unit/finite-search.test.ts) compare 128 closed/open models against an independent enumeration and exercise budget and cancellation boundaries.

The same finite-search suite exhaustively checks 512 three-offer models with three grounded instances, including alternative exceptions, multiple simultaneous losses, and an inevitable loss isolated in one observed assignment.
