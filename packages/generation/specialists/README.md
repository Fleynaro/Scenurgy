# Generation specialists

[Generation and public exports](../README.md) · [Coordinator and specialist protocol](../../../docs/SEMANTIC_LAYER_PLAN.md#82-coordinator-and-bidirectional-specialist-protocol-f05)

This module prepares independent evidence for the coordinator and groups dependent jobs. It does not define semantic obligations, choose a preferred realization, own World authority or publish geometry.

## Finite capability offers

[prepareCapabilityOffers](capability-offers.ts) receives a **single admitted operation**, the host's complete list of installed provider ports, and an immutable, revision-pinned projection for this attempt. A provider advertises the operations it implements. Matching ports run in stable provider-ID order; the returned alternatives are ordered by offer ID, irrespective of pack installation or enumeration order. Multiple providers may advertise one capability. A provider returns an exhaustive finite `Offers` batch or an explicit `Unknown` reason. A successful empty batch describes only that provider under these inputs, not all possible worlds.

For example, two physical algorithms can advertise the same access capability and return different, independently measured realizations. The caller supplies the offer IDs as candidates to the existing [logical role machinery](../../solver/roles/roles.ts); a [catalog rule](../../../docs/SEMANTIC_LAYER_PLAN.md#51-rule-semantics) determines which obligations apply. The helper never chooses by a scene, catalog ID, preset, declaration order, or density of options. A candidate with an opaque value is **not** a committed fact. Keep its inputs pinned to the attempt, and verify the selected realization against fresh authoritative evidence through [F11](../execution/coordinator.ts).

The host owns [context and override policy](../../../docs/SEMANTIC_LAYER_PLAN.md#6-context-inheritance-and-overrides). It projects only the relevant scoped facts, complete or incomplete spatial queries, constraints and assumptions. There is **no cache** here: neither a matching provider ID nor the same context object implies unchanged evidence across revisions, scopes or branches. Reprepare on a new attempt. Any future cache requires [complete positive and negative query fingerprints](../../../docs/BUILDER_ARCHITECTURE_PLAN.md#102-correct-cache-keys-and-invalidation) and still cannot replace F11. Set the solver's `freshComplete` only if the host also certifies that these installed ports and this context cover all permitted fresh assignments for this role. A returned `complete` flag by itself proves no such global coverage.

- A provider refusal or exception leaves the domain incomplete; other independent providers' offers and any explicitly prepared positives in an incomplete batch are preserved. No matching installation is `Unsupported`, not a closed empty set.
- A provider ID must be unique within the installation, an offer ID within one capability query. A collision is ambiguous; do not keep whichever provider reported first. A structural refusal, cancellation or budget overrun returns **no** prefix.
- The default envelope is 128 provider records and 1,024 offers. Each provider can advertise up to 128 keys; IDs are nonblank strings of at most 256 UTF-16 units without surrounding whitespace. Count incoming provider records before filtering by capability; count offers before processing a batch. For P providers, D total declarations, and O offers, collection work outside callbacks is O(D + P log P + O log O), with O(P + O) retained records. Providers receive the remaining offer allowance and separately bound their own physical work and immutable payload sizes.
- The callbacks are trusted in-process ports, not request data or untrusted worker messages. Decode worker results at their existing boundary. Do not start worker jobs or wait on nested workers from this synchronous enumeration. Optional OpenTelemetry records counts and bounded outcome classes only, never raw evidence or provider error messages.

[Unit cases](../../../tests/unit/capability-offers.test.ts) exercise overlapping capabilities, independent positive evidence, order permutations, uncertainty, budget edges and cancellation. Run `npm exec vitest run tests/unit/capability-offers.test.ts`.

## Dependent jobs

[planSpecialists](specialist-graph.ts) and its [component pass](components.ts) group an already resolved dependency graph. An offer list is not such a graph: it neither replaces F05 scheduling of dependent jobs nor claims support for joint cyclic refinement. See [the graph oracle](../../../tests/unit/specialist-graph.test.ts) for cyclic and single-worker structural cases.
