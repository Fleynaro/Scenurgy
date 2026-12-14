# Installing a connected interior in World

[Levels](../README.md) · [Player](../../../apps/client/player/capabilities/levels/README.md) · [Integration tests](../../../tests/integration/player/levels.test.ts)

A World is not a link to the Gallery. The two surfaces reuse the [planner](../plan/README.md) and [mesh compiler](../shell/README.md) but have different publication contracts.

1. The host installs the immutable [catalog](catalog.ts). [Draft construction](input.ts) only accepts the level grammar. The operation `levels:matchesGraph` has one role and one bounded, canonical data string. One assembly owns every room and link. This is a single static architectural request, not a general command interpreter.
2. [Generation](generation.ts) uses the installed registry and generation coordinator. A fresh build starts at revision zero. The seed is the explicitly pinned 32-bit layout seed, or a hash of **all digits** of the World seed and the edition. Missing geometry is chosen in the same deterministic search used by Models. A failed search, cancellation, extra requirement or insufficient budget cannot quietly select another scene.
3. [Measurement](materialize.ts) checks the actual candidate arrays. Surface intervals must cover every indexed triangle. Structural intervals carry a contact offset in float components. Reconstruct the physical stream in that order, rejecting holes and overlap; a material sort is not a physical sort. Hash position, normal, index, material and optical data separately from collision geometry. Derive bounds from drawn vertices, express sockets relative to each part's origin and compensate once for the common-frame collider. One collider is retained per module and four attachment ends per link.
4. The candidate never authorizes itself. A fresh host build independently invokes the installed compiler, compares its witness and validates the hard relation against the measured parts. This checks transport, command and geometry agreement; it is **not** an independent alternative spatial solver. A single transaction commits `Entity.Genesis` and `Asset.Bind`. The recipe stores the original command and verified digests, not WebGL or a pointer into the UI.
5. [Recovery](recovery.ts) verifies the exact catalog, birth batch and inherited receipt against the original address. It re-admits the retained source and reproduces the installed geometry and binding. Neither the current draft nor a named example is a recovery input. A changed journal during asynchronous validation, geometry mismatch or missing evidence invalidates the read. No writer, second publication or new generation command is used.

The [pack manifest](../manifest.ts) registers the **same catalog** in the [aggregate host](../../../apps/client/composition/installed.ts) by discovery. It can compute a proposal directly without a Player session, browser imports or a worker transport. The [existing dispatcher test](../../../tests/integration/player/example-delivery.test.ts) submits all nine ordinary presets and verifies that a second delivery does not append another revision.

## Bounds and evidence

The source grammar admits at most 32 KiB, 32 rooms, 48 passages and eight different floor heights. Aggregate counts are **totals**, including exact pins. The search budget is 1,536 trials. At the installed detail, the assembly is limited to 390,000 triangles and 32 MiB of position, normal and index data. Additional command, recipe and worker budgets still apply. These are refusal limits, not a promise that every combination fits. Production uses one provisional geometry worker; the fresh authoritative check also does CPU work on the host. No streaming or mobile performance claim is implied.

Run `npx vitest run tests/unit/assets/levels.test.ts tests/unit/assets/levels-shell.test.ts tests/integration/player/levels.test.ts --minWorkers=1 --maxWorkers=1`. Coverage includes all nine portable examples, a non-stock hand-authored flight, independent low-detail collider reconstruction, a 5 mm worker distortion, a conflicting pin, a wrong request hash, missing receipt and unchanged historical prefix.

[Surveyed junction](../../../tests/integration/player/levels-tangent.test.ts)
uses the normal Levels author and cold Continue path. Two pinned floor centres
are joined by a 64° rising turn from a 3.4 m square opening to a 2.6 m round
profile. The test measures both jambs and the unobstructed shoulders, sweeps a
capsule in both directions at each threshold, and compares visible and solid
surfaces on all 16 treads at near and far detail. This is an inspection-only
World with a test-side native contact chamber, **not** a walking controller.
A conflicting arc length must fail without a journal write.

## Four generated Worlds

![Room and first passage in a limestone cavern, cloister, medical wing and converted mill](world-interiors.jpg)

Each row is one fresh **World → Ready-made examples → Generate world** session. Left: the starting room. Right: the same generated assembly after **Next viewpoint**. From top to bottom:

- **Karst descent**, 71706: a limestone hub with a separate ice stair and a bending passage.
- **Under the cloister**, 71707: a tall hall and the first flight into the stone galleries.
- **North ward**, 71708: a hospital entry with a glazed link to a work area.
- **Converted mill**, 71709: an industrial shell retaining its services on the way to a second level.

To inspect the other rooms and junctions, advance through the next three viewpoints. The [browser checks](../../../tests/browser/levels-world.spec.ts) assert the visible canvas, World revision, initial room, nonempty contact and unchanged recipe between viewpoints. These are local Chromium / SwiftShader canvas captures from the ordinary Player, not Models cutaways. No exterior scenery or furniture is assumed.

## Interactive shell edition

The host can explicitly install `levelsWorld("interactive")` and
`levelsCapability(materializer, "interactive")`. This is a separate catalog
and recipe v2; the default catalog, recipes and archived v1 provider output
are unchanged. Ordinary World.Generate still independently reconstructs
the proposed shell. The v2 binding also pins each gate's owner path, rest
geometry and motion profile. Its contiguous static contact streams exclude
moving plates; split, swing and shutter leaves have separate conservative
oriented box colliders. Iris wedges have visual movement, but are not
certified to block walking in this implementation.

A host can explicitly link `levelsMechanismCapability()` to
`InstalledWorldMechanisms` and supply an actor-scoped grant and fixed-tick
clock to `WorldAccess`. On the first lookup for each immutable recipe, the
[installed resolver](interactions.ts) re-admits the original graph, reuses its
exact world-seed derivation, then computes the gate inventory without emitting
meshes. A matching outer digest alone cannot authorize a changed slide, pivot,
duration or sibling output. Later lookups reuse the checked index. A client may address e.g. `["link","alpha","gate"]`
and control `open`, but it cannot select an installed decoder, clock, or
progress in the wire. A cold journal or Continue fork rechecks the original
binding and every post-birth command against the pinned provider profile and
canonical admitted delivery; runtime state is read separately by owner/path/control from the
journal. A mechanism command appends state only: it never regenerates or
overwrites the retained asset. A Models registration is not a World grant.

For a host's [bounded moving-optics backend](../../../apps/client/perception/README.md#moving-mechanisms),
`restoreLevelsOpticalMembers` checks the same interactive binding and restores
a requested set of exact member triangles and optical slots. It compares
their indexed faces and ownership against the measured World projection,
including the exact gate occurrence. This is not a player sensor; asking
for a subset does not grant ray coverage outside the independently resident
set. Uncertified glass remains unknown rather than an assumed thin sheet.
