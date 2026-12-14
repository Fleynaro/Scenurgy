# Durable history and journal

[Parent module and public entry](../README.md)

When a host explicitly passes a reviewed head to `begin` and `commit`, its identity must still match after instrumentation starts and before the synchronous writer operation runs. This narrows a reviewed command without changing the ordinary writer grant or serialized intent. See [generation execution](../../generation/execution/README.md).

Owns exact-revision transaction publication, deduplicated receipts, replay and pin checks. The same journal receives authorized proposals from any installed provider.

**Start here:** [journal.ts](journal.ts). The parent guide links the public contracts and the relevant tests; external callers should use the package’s existing exports.

A trusted host can pre-authorize up to 32 complete alternatives on the same World, timeline and continuity. [Preparation](journal.ts) checks the exact role set and all writes against a single immutable grant before the independent verifier runs. The worker cannot choose an index, mix rights, nest choices or change the delivery fence. Only the winning proposal enters history. See the [transaction tests](../../../tests/integration/world/transactions.test.ts).

`batchAtRevision` retrieves the exact event batch that produced a known logical revision in a live, replayed or inherited prefix. A specialist can remeasure a stored witness at the original timeline and prior revision without scanning unrelated commands. Receipt-only success and cancellation advance only the receipt cursor.

`birthBatch(owner)` retrieves the first event batch containing the owner's genesis, including on a recovered timeline and after destruction. Looking up the first batch in a journal would attribute every later object to the wrong request.

`admittedBatch(batch)` confirms the live/recovered index's exact original
batch and paired terminal admission. Equal copies and event-only imports
cannot nominate author custody. `readPublicationBoundary(batch, "before" |
"after", limit)` replays an original root batch's complete bounded prefix
through the same event/receipt codec, returning only frozen read functions.
Before a publication includes receipt-only bindings and cancellations in
their original order, even when they finished during that attempt. It does
not restore the earlier admission-time cursor, a worker lease, or a write
grant. The same originating prefix can be read on a Continue fork; this
reader refuses a child-owned cut rather than flattening its ancestry.
An intervening catalog transition uses the earlier pin before the cut.
The default and maximum are 100 terminal records, not a scanned scene or an
unbounded history. See the [replay and custody regression](../../../tests/integration/world/root-checkpoint.test.ts).

[Subject constraints](../state/README.md) share the same revision and command fences as the resulting domain batch. An ordinary grant for entities, edges or bindings cannot write a constraint. The selected whole authorization must include its exact owner and constraint type. The host verifies the candidate and the installed reader interprets the payload under the saved catalog during cold recovery.

## Mechanism continuations

[verifyMechanismContinuation](mechanism-continuation.ts) is the common **read-only**
post-birth verifier for standalone interactive layouts. A provider first checks
the birth intent and retained geometry. Given that verified inventory and exact
live binding, the verifier checks every following revision against the original
occurrence, recipe, profile (including named stops), non-decreasing tick and
admitted command identity. It checks the timeline of each batch, including
inherited batches, and refuses a changed head during an asynchronous hash.
The index of installed controls is built once, not once per command; this cold
pass walks only the retained suffix and has no per-frame cost. Mixed histories
with other owners or generation after birth need their own layout proof.

The [live command boundary](mechanism-command.ts) checks time before claiming
an ID and the journal checks it again when preparing a write. A retired
attempt is not a terminal receipt. An authenticated single-use delivery may
settle only its own token under the same writer; superseded tokens cannot
cancel later attempts. [Authority tests](../../../tests/integration/world/mechanism-access.test.ts)
and [checkpoint tests](../../../tests/integration/world/root-checkpoint.test.ts)
cover the publication and continuation fences.
