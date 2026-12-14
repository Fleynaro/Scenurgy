# Headless director input

[Applications](../README.md) · [Generation and publication](../../packages/generation/README.md) · [Installed packs](../../asset-packs/README.md)

This application accepts editable requirements, portable presets and reviewed model proposals. It has no dependency on a concrete pack or renderer. [Request editing](request-editor/README.md) preserves lexical values, host-issued authority and portable intent. [Director translation](director-translation/README.md) consumes scoped discovery and inert rule metadata. Credentials remain in the Node transport. Neither module can select arbitrary executable code.

The [common planner](../../packages/generation/planning/README.md) and [coordinator](../../packages/generation/execution/README.md) own search, evidence, retries and publication. Pack-owned [site](../../asset-packs/settlement/specialists/README.md), [interior](../../asset-packs/interior/specialists/README.md) and [nature](../../asset-packs/nature/specialists/README.md) entry points replace the old domain subpaths. See [migration and validation](../../docs/GOAL_DRIVEN_MIGRATION.md).

Run `npm exec vitest run -- director-translation custom-presets requirement-editor` for the lossless editing and review boundary.

### Runtime World interactions

An authenticated World host can compose `@scenurgy/world-host/world-access`
above its existing read/generation handler. `World.Interact` is a versioned
operation with the same exact World/timeline/catalog lookup and source command
ID as a World write. It requires `expectedRevision`, an address
`{ owner, occurrencePath, controlId }`, and an action
`{ kind: "target", target: 0.75 }` or `{ kind: "stop" }`. An unchanged retry
uses the same command ID and request; never generate a new ID after losing a
response. For a control with named destinations, use the exact normalized
value from its installed manifest, not a rounded percentage or label. Stop
can hold between destinations. The route returns the journal's committed, duplicate, cancelled,
or active-delivery result. It does not go through the reviewed generation
protocol and cannot turn a text-to-world review into an interaction.

To enable the route a host supplies an authenticated actor policy, authoritative
fixed-tick clock and `InstalledWorldMechanisms`. Its immutable link table uses
the **original** retained recipe's catalog, provider, package digest and recipe
version. A link decodes inert mechanism metadata from that exact verified
recipe. The registry verifies the digest after a cold load and verifies every
output refers to a real retained construction part; it does not rebuild or
load an object from the Gallery. Read/grant discovery is not permission to
interact. Old Worlds and gallery-only controls remain unsupported unless their
exact World installation supplies the compatible metadata and capability.

Authorization is a synchronous policy, not a single delivery-time check.
The host checks the actor before and after resolving an installed profile,
and again at publication after asynchronous journal preparation. The clock
must never fall below `journal.read().latestMechanismTick`, including after
save/continue or when selecting a different child. Invalid clocks or
destinations do not acquire a durable claim. If a one-shot delivery loses
its grant or is interrupted after admission, the same writer settles only
its own outstanding token as a cancelled receipt. It does not move the
asset. A replacement writer retains custody of its own claims.

This is a transport-neutral host dispatch, not an unauthenticated HTTP
endpoint. Explicit installations include [interactive Levels](../../asset-packs/levels/world/README.md)
and the [furniture scenario](../../asset-packs/furniture/world/scenario.ts).
They share the [cold command audit](../../packages/world/history/README.md#mechanism-continuations)
but retain their own independent provider and geometry checks. Neither
an interaction receipt nor the existence of a Models control certifies
renderer, physics, navigation, or optical coverage.
