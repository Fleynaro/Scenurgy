# Command admission

[Parent module and public entry](../README.md)

Converts typed or wire commands into the same validated semantic representation and checks grants. It does not run a solver or write World state.

**Start here:** [gateway.ts](gateway.ts). The parent guide links the public contracts and the relevant tests; external callers should use the package’s existing exports.

For a registered boolean connective the gateway records the catalog's meaning on the call. Both TypeScript and wire authors use the usual `op` and `args` form. The [catalog](../catalogue/README.md) owns the truth semantics and the [solver](../../solver/rules/README.md) derives the required positive operands.

The [rule SDK](../../rule-sdk/README.md) and [goal agenda](../../solver/rules/README.md) share `packExpressions` in [gateway.ts](gateway.ts) for trusted declarations. It checks a bounded draft against declared formal types with the same decoder as a command. The resulting predicates do not grant role creation, add shapes or admit a World transaction. A pre-installation vocabulary can describe formal types. The installed lock and host still control availability.

## Nested parameter contexts

A [context](contexts.ts) has an ID, optional parent ID, an array of directly owned role IDs and defaults of the form `{op, value}`. Each operation must accept an entity and one scalar or quantity and yield a boolean. All fields use the same scoped vocabulary and original number tokens as explicit roots. Multiple roles can share a leaf. A parent may provide values to descendants without listing direct roles. A role belongs to at most one leaf.

Admission walks from the leaf towards its root. The nearest value for an operation wins. A direct hard value on that exact role and operation wins over the inherited value. Two direct hard constraints both survive, even if incompatible. Every effective fallback becomes an ordinary hard predicate with its source and leaf in `inherited`. It cannot replace a safety rule, grant new permissions or choose a loader. Request contexts differ from replaceable catalog defaults. A generated child receives constraints from explicit group rules or a demand declaration, without implicit membership by spelling.

The decoder rejects unknown parents, cycles, unused scopes, duplicate or missing members and conflicting same-level defaults. It charges at most 4,096 ancestor and default visits per request. Reordering groups or roles leaves the normalized command unchanged. See the [production test](../../../tests/integration/generation/pack-composition.test.ts) and [portable example](../../../apps/client/player/examples/joinery.json).
