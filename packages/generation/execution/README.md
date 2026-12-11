# Generation execution

[Parent module and public entry](../README.md)

Runs checked admission and retries, dispatches exact catalog capabilities and assembles candidate deltas. The World journal still owns atomic publication.

**Start here:** [coordinator.ts](coordinator.ts). The parent guide links the public contracts and the relevant tests; external callers should use the package’s existing exports.

The optional `committed` observer receives the winning attempt after the journal stores the verified receipt. It cannot veto publication. An exception or rejected promise in diagnostics cannot turn a success into a retry. Unresolved proposals, stale trials and redelivery of an existing receipt do not produce a fresh observation. See [the site tests](../../../tests/integration/generation/site-composition.test.ts) and [floor selection tests](../../../tests/integration/generation/furnishing-inspection.test.ts).
