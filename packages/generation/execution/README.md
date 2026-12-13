# Generation execution

[Parent module and public entry](../README.md)

A host can restrict [installed dispatch](installed-layouts.ts) to a reviewed snapshot, explicit revision and normalized command hash. The coordinator rechecks the exact read root after admission, disables automatic refresh for this delivery and passes the approved head to both synchronous journal barriers. This does not expand generation authority or change unpinned retry behavior. [Occupied-survey tests](../../../tests/integration/generation/site-amendment.test.ts) turn the writer during opening, claim and commit.

A host with an explicitly single-use, approved delivery can opt in to finalizing an
unpublished attempt. This release creates a cancellation receipt only for the
actual claimed attempt on the approved immutable head. It cannot cancel a retry
that replaced the token, change a committed receipt, or close an ordinary
retryable command. It applies even if a stop lands inside the claim barrier
before solving starts.

Runs checked admission and retries, dispatches exact catalog capabilities and assembles candidate deltas. The World journal still owns atomic publication.

**Start here:** [coordinator.ts](coordinator.ts). The parent guide links the public contracts and the relevant tests; external callers should use the package’s existing exports.

The optional `committed` observer receives the winning attempt after the journal stores the verified receipt. It cannot veto publication. An exception or rejected promise in diagnostics cannot turn a success into a retry. Unresolved proposals, stale trials and redelivery of an existing receipt do not produce a fresh observation. See [the site tests](../../../tests/integration/generation/site-composition.test.ts) and [floor selection tests](../../../tests/integration/generation/furnishing-inspection.test.ts).

An execution using [bounded alternatives](../planning/resolution.ts) can ask the coordinator to prepare each promising candidate through the journal. A normal negative verdict returns to search without storing a receipt. The winning prepared handle already holds the frozen verified delta. The synchronous publication barrier still checks the exact writer, revision and any approved head. Direct execution keeps the same preparation at the end of its single trial. [Coordinator regressions](../../../tests/integration/generation/generation-coordinator.test.ts) cover substitution, a fixed pin, exhausted trials and a writer rotating during a negative verdict.

The independent verifier returns exactly `true` to authorize preparation.
Plain `false` disproves the attempted candidate; an explicit
`GenerationUnresolved` preserves a reason such as missing context or exhausted
measurement work. The latter never yields a prepared handle. A valid sibling
can still be checked, but rejecting it does not convert an earlier evidence gap
into known false. The journal remains boolean and authoritative: malformed
proposals, stale writer/revision faults and cancellation cannot be softened by
this result. The [installed passage regression](../../../tests/integration/generation/access-extension.test.ts)
exercises all three classifications against an existing World reservation.

These ports do not automatically combine separately installed worlds. The
current [application dispatcher](../../../apps/client/composition/installed.ts)
links one writer per exact catalog; ordinary Site, floor furnishing, authored
Levels and Cosmos still open distinct catalog/authority combinations. Sharing
the coordinator does not give one installation permission to place into
another's frame or reuse its proof. Joint generation needs independently
installed measurement ports and a common admissible scope before it can offer
one atomic delta to the same journal.

[Decision reporting](decisions.ts) observes the live delivery only. It detaches records, caps the history at 128 entries and reserves room for verification and resolution. A successful specialist trial can still fail at the writer. A terminal receipt replay emits no invented attempts.
