# World state and transitions

[Parent module and public entry](../README.md)

Defines the event model, pure reducer, checked proposal representation and planar reservations. It does not own persisted browser archives or execute a generator.

**Start here:** [reducer.ts](reducer.ts). The parent guide links the public contracts and the relevant tests; external callers should use the package’s existing exports.

A trusted specialist can request the complete live asset and exclusive reservation inventory of its granted frame with `WorldView.occupancy`. The combined row limit fails closed on overflow. Older immutable snapshots retain their own inventory. Asset bounds transform all eight construction corners through the saved pose. If finite pose and recipe values overflow an intermediate rotation or translation, the affected axis conservatively spans every finite coordinate. Other measurable axes keep their exact extent. The [replay regression](../../../tests/integration/world/reservations.test.ts) exercises both rotation and translation overflow. A destroyed body keeps its historical binding while its exclusive claims remain protected.

A retained subject can acquire a new durable obligation through `Constraint.Append`. Each subject and namespaced constraint type needs an explicit grant. The [journal](../history/journal.ts) checks the body hash, normalized intent, revision and catalog before the host verifier sees the detached data. The reducer requires a live subject on both sides of the transaction and a single advancing witness for that pair. `lastConstraint` is a lookup for the most recent appendix. Older appendices remain in the event stream. The installed reader must validate cumulative meaning and recompute evidence on cold recovery. [Transaction checks](../../../tests/integration/world/transactions.test.ts) cover stale, duplicated, unauthorized and mutated witnesses.

### Live asset mechanisms

`Mechanism.Command` is a separate durable write, not an edit to `Asset.Bind`,
a hard-constraint witness, or a generation request. Address a mechanism by
`owner + occurrencePath + controlId`; e.g. two occurrences of the same reusable
door builder address two different controls. Existing World checkpoints contain
no such events and replay with no tracks, leaving the retained provider's
initial values unchanged. A tombstone has no live mechanism projection.

`executeMechanismCommand` is a trusted-host entry point, separate from the
existing public generation/query gateway. A Player or Director adapter can
submit the same strict data request (command ID, exact World revision and
catalog, target fraction or stop). The authenticated host resolves that exact
occurrence against the owner's original pinned recipe and authorizes the
actor's action. The actor does not get to choose the accepted simulation tick,
movement duration, named destinations, or start pose. A discrete control
addresses an exact authored numeric destination, not a rounded percentage
or user-facing label. Stop still holds any intermediate fraction. Once
recorded, the exact stop metadata cannot be removed or changed within a
mechanism's track; older receipts and continuous trajectories remain
replayable. The existing writer fence and terminal
receipt apply; redelivery uses the same command ID and exact request. The
underlying transaction admits only an isolated event with the exact host grant.

The event stores the accepted fixed tick, profile and action, not frames.
A reversal samples the current track on the shared SDK trajectory and changes
destination from that fraction; stop holds it. Recovering retained event and
receipt prefixes restores state even when no meshes have been loaded. Resume the
authoritative simulation clock consistently with the checkpoint; this module
does not own or persist a global clock. `WorldView.mechanism` is an exact sparse
lookup, and `sampleWorldMechanism` is a pure sample; no scan or generated mesh
is needed. This does not move Havok colliders, update nav/optical projections,
or mount an HTTP endpoint: those consumers need an explicit projection/authority
adapter and must not silently reuse static construction geometry as moving state.
The [public host dispatch](../../../apps/world-host/README.md#runtime-world-interactions)
is a separate authenticated composition seam.
