# Interior semantics

[Interior pack](../README.md) · [Rule SDK](../../../packages/rule-sdk/README.md) · [Semantic model](../../../docs/SEMANTIC_LAYER_PLAN.md)

[Layout vocabulary](layout.ts) connects published operation signatures and versioned catalog symbols to [pack rules](rules/README.md). The [policy constants](layout-vocabulary.ts) retain published IDs, parameter domains and dimensions. The [furnishing specialist](../specialists/furnishing/README.md) admits the formal role and rules for the chosen edition. Construction, placement and measurement stay in their own modules.

The original edition matches chairs and tables. The functional edition accepts implementations of seating and work surfaces and adds demand-driven goals. Each edition derives its guide from the same declarations as its executable programs. A reader-facing edit leaves pinned labels, effects and rule bodies unchanged. Run `npx vitest run tests/unit/pack-rule-pins.test.ts tests/integration/generation/furnishing-goals.test.ts` for digest compatibility and public generation.
