# Scoped semantic read adapters

[Client map](../README.md) · [Semantic layer plan](../../../docs/SEMANTIC_LAYER_PLAN.md) ·
[Demand-led composition ADR](../../../docs/adr/0003-demand-led-composition.md)

This boundary materializes the **read context** for the semantic engine, not meshes or durable
facts. Catalog symbols and authored access rules are in the
[settlement pack's semantics](../../../asset-packs/settlement/semantics/README.md).
[The solver](../../../packages/solver/rules/README.md) owns evaluation and rule grounding.
This client adapter attaches the trusted owner, admitted role bindings, World/timeline,
catalog, revision, envelope and complete measured context to those rules.

The first access adapter returns no facts for an unrelated owner, relation, or type.
A missing observation is unknown, not dry and not a proved refusal. Derived obligations
are passed to the [composition boundary](../composition/access-world.ts), which selects
applicable specialist capabilities and independently verifies before World publication.
The adapter never emits geometry or writes to World. See the
[access-policy integration tests](../../../tests/integration/generation/access-policy.test.ts).
