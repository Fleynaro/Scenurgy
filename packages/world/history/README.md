# Durable history and journal

[Parent module and public entry](../README.md)

When a host explicitly passes a reviewed head to `begin` and `commit`, its identity must still match after instrumentation starts and before the synchronous writer operation runs. This narrows a reviewed command without changing the ordinary writer grant or serialized intent. See [generation execution](../../generation/execution/README.md).

Owns exact-revision transaction publication, deduplicated receipts, replay and pin checks. The same journal receives authorized proposals from any installed provider.

**Start here:** [journal.ts](journal.ts). The parent guide links the public contracts and the relevant tests; external callers should use the package’s existing exports.

A trusted host can pre-authorize up to 32 complete alternatives on the same World, timeline and continuity. [Preparation](journal.ts) checks the exact role set and all writes against a single immutable grant before the independent verifier runs. The worker cannot choose an index, mix rights, nest choices or change the delivery fence. Only the winning proposal enters history. See the [transaction tests](../../../tests/integration/world/transactions.test.ts).

`batchAtRevision` retrieves the exact event batch that produced a known logical revision in a live, replayed or inherited prefix. A specialist can remeasure a stored witness at the original timeline and prior revision without scanning unrelated commands. Receipt-only success and cancellation advance only the receipt cursor.

`birthBatch(owner)` retrieves the first event batch containing the owner's genesis, including on a recovered timeline and after destruction. Looking up the first batch in a journal would attribute every later object to the wrong request.

[Subject constraints](../state/README.md) share the same revision and command fences as the resulting domain batch. An ordinary grant for entities, edges or bindings cannot write a constraint. The selected whole authorization must include its exact owner and constraint type. The host verifies the candidate and the installed reader interprets the payload under the saved catalog during cold recovery.
