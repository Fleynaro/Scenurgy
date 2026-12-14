# Typed rest ports

An installed provider reopens a **specific** retained asset and submits its
canonical preparation, all real tiers and the host's placement/floor evidence
to [resolveRestPort](port.ts). The [joinery chair](../../../asset-packs/interior/builders/chair/rest.ts)
is a first opt-in consumer of this contract. A user address is the World
owner, full root-to-part occurrence path and attachment id. Its qualified
contract and version must agree with the independently installed profile.
A padded chair therefore resolves through its cushion, not the wood below.

At admission/recovery the same-part solid must back the requested points.
Every tier must cover the **entire** patch with upward indexed faces; a
duplicate cannot hide a missing triangle. This uses [exact strip coverage](../spatial/routes/coverage.ts)
on the face coordinates, not a projected box or a visual ray through the centre.
Use a fixed, upright support with an axis-aligned asset-local port; the World
binding can include yaw. No unstated moving-part, floor, pose, clearance,
load or actor permission follows from this result. Never call it per tick.
The [negative fixtures](../../../tests/integration/world/rest-port.test.ts)
exercise owner, lineage, materialized levels, missing backing and absent faces.

## Opt-in actor lifecycle

[The chair edition](../../../asset-packs/interior/builders/chair/rest-scene.ts)
admits one chair and two identified kinematic occupants through ordinary
`World.Generate`. It is a separate catalog, never a retrofit on a saved
Furnishing layout. The host must recheck the birth on restore. The
[isolated frame verifier](lane.ts) checks the complete swept volume against
the other occupant, every tier's geometry, box colliders, the authorized floor
and scope. It deliberately declines moving hosts and incomplete coverage.

The same World.Interact envelope carries an action of `{kind:"occupy"}` or
`{kind:"vacate"}`; the session, not the request, supplies the actor and
60 Hz clock. An accepted command leases the slot and starts motion. Project
[the seven physical capsules](lane.ts) at the host tick. When the pending
phase reaches its end tick, only the authenticated acting session may call
`settle(tick, signal)`. Contact is checked before publishing the seated relation.
Vacating removes the relation but holds the lease through the reverse path.
After both feet arrive, settlement releases the slot for another occupant.
A revoked completion writes no domain change and can be retried.

The journal stores [one admitted witness per phase](transition.ts), not
per-frame geometry or a slider. Cold resume validates the full action suffix
and effective identity including original branch ticks. The caller restores
the simulation tick alongside the checkpoint. An unrelated edit invalidates
this isolated proof. Tests cover [admission through forked egress](../../../tests/integration/world/rest-scenario.test.ts).

The actors are collision proxies, not generated people. This does not claim
a human gait, autonomous room navigation, support load capacity, a Havok
avatar or recumbent support for beds.

In addition to the analytic lane checks, the targeted integration suite
activates the actual chair compound in Babylon NullEngine with the native
Havok WASM module, rays downward from both projected hip contacts, and
checks the installed physical elevation and normal. It observes no calls to
the joinery builder across occupation, sampling and egress. These are headless
physics checks, not a native actor simulation or a visual acceptance test.
