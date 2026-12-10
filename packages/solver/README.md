# Semantic solver kernel

[Packages](../README.md) · [Stage 1 semantic resolution](../../docs/STAGE_1_WORLD_GENERATOR_PLAN.md#4-semantic-resolution-and-verification)

The initial [finite domains](domain.ts) and [resumable feasibility search](search.ts) are independent of World mutation, renderer and concrete packs. Values are normalized into stable ordered domains, predicates carry declared read sets, and a bounded explicit DFS stack tries the smallest initial domain first. Every slice shares cumulative node/check budgets; unknown checks and incomplete enumerations cannot prove absence. A witness is only a finite logical witness for the registered evaluators, never a physical geometry certificate. No dynamic domain propagation, local rule worklist, objective scoring, numeric intervals or worker integration yet.

[Independent finite-search tests](../../tests/unit/finite-search.test.ts) compare the kernel against exhaustive assignment enumeration, check resume parity, budget exhaustion, incomplete domains and mixed refuted/unknown branches.

[Expression evaluator](evaluate.ts) consumes normalized `Term` IR through trusted operation adapters and scoped entity/property/collection read ports. It preserves known/absent/unknown evidence, implements three-valued logic and equality, exact closed count, and lexical forall/exists with incomplete membership semantics. It does not evaluate physical predicates, rules or create entities. [Tests](../../tests/unit/evaluate.test.ts) exercise late/unknown members, duplicates, scope, unsupported operations and cumulative work budgets.

[Finite propagation](propagate.ts) adds a bounded dependency worklist for equality intersection and singleton distinctness. Complete domains can exclude impossible values; incomplete enumerations cannot. Narrowed domains carry conservative relation support IDs, affected predicates are requeued, and rebuilding from immutable roots discards abandoned assumptions. [Tests](../../tests/unit/propagate.test.ts) enumerate 125 independent small domain combinations and check no feasible assignment is lost. This is not yet the full guarded-rule closure or interval solver, nor integrated per-branch dynamic MRV.
