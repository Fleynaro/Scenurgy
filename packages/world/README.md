# Logical World and journal

[Packages](../README.md) · [Stage 1 T03](../../docs/STAGE_1_WORLD_GENERATOR_PLAN.md#9-implementation-order) · [Entity architecture](../../docs/WORLD_ENTITY_ECS_PLAN.md)

The initial [model](model.ts) distinguishes World head, entity identity, named subject, events and outcomes. [Persistent index](index-tree.ts) uses immutable AVL path copying rather than copying the complete entity map or history on every update. [Reducer](reducer.ts) creates an immutable logical projection with exact type and scoped subject lookup; tombstones preserve identity. It is renderer-independent and does not execute historical effects. This reducer alone is not a mutation authority: use the transaction boundary when implemented. Spatial completeness, relation/role indexes, durable storage and solver evidence remain pending.
