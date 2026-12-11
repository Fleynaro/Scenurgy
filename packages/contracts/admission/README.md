# Command admission

[Parent module and public entry](../README.md)

Converts typed or wire commands into the same validated semantic representation and checks grants. It does not run a solver or write World state.

**Start here:** [gateway.ts](gateway.ts). The parent guide links the public contracts and the relevant tests; external callers should use the package’s existing exports.

For a registered boolean connective the gateway records the catalog's meaning on the call. Both TypeScript and wire authors use the usual `op` and `args` form. The [catalog](../catalogue/README.md) owns the truth semantics and the [solver](../../solver/rules/README.md) derives the required positive operands.
