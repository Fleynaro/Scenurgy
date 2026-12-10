# Semantic solver kernel

[Packages](../README.md) · [Stage 1 semantic resolution](../../docs/STAGE_1_WORLD_GENERATOR_PLAN.md#4-semantic-resolution-and-verification)

The initial [finite domains](domain.ts) and [resumable feasibility search](search.ts) are independent of World mutation, renderer and concrete packs. Values are normalized into stable ordered domains, predicates carry declared read sets, and a bounded explicit DFS stack tries the smallest initial domain first. Every slice shares cumulative node/check budgets; unknown checks and incomplete enumerations cannot prove absence. A witness is only a finite logical witness for the registered evaluators, never a physical geometry certificate. No dynamic domain propagation, local rule worklist, objective scoring, numeric intervals or worker integration yet.

[Independent finite-search tests](../../tests/unit/finite-search.test.ts) compare the kernel against exhaustive assignment enumeration, check resume parity, budget exhaustion, incomplete domains and mixed refuted/unknown branches.
