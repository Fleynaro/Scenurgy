# Cosmos in the World player

[Capability registry](../README.md) · [Player entry](../../entry.ts) · [Space layouts](../../../../../asset-packs/cosmos/system/README.md)

Choose **World type → Cosmos**, pick an example, edit its layout if desired,
then **Generate world**. **Save checkpoint** writes the ordinary local World
slot. **Continue** opens a new timeline of that checkpoint. The separate
Gallery links under **Ready-made examples** remain inspection-only: opening
one cannot consume a World draft or overwrite a save.

The [form](form.ts) posts a strict, bounded layout, not an example ID. A
single offset asteroid, a star with nested moons and two extended galaxies
use the same [registration](../cosmos.player.ts). Positions, radius and
orbital lengths are metres; angles are degrees and Y is up. Provide a
positive `metresPerUnit` and 1–64 explicitly placed bodies within 32 KiB.
Leave the layout seed out to derive variation from the full World seed.
For example, the following body is 3 km in radius and centred off the origin:

```json
{
  "metresPerUnit": 3000,
  "bodies": [{ "id": "Guest", "builder": "small-body", "radiusM": 3000, "atM": [123, 890, -321] }]
}
```

The registration reads no paths from the layout. The pack chooses installed
providers, fills optional controls and owns the coordinate mathematics.
A new compatible provider must be installed in the pack's own catalog and
Gallery; no example-specific routing belongs in the player. This adapter
supports exact layout requests, not general population inference, simulation
of orbits, collision, walking or in-place editing of committed bodies.

## Evidence and lifetime

1. [Receive](receive.ts) binds the exact reviewed command hash and immutable
   snapshot to the installed generation registry. The
   [Cosmos host](../../../../../asset-packs/cosmos/world/index.ts) verifies
   the physical geometry independently of the proposal. Cold opening has no
   generation command. The restored binding and its birth receipt must match,
   even when that receipt belongs to an ancestor timeline.
2. The [projection port](projection.ts) uses one [Gallery worker](../../../gallery/session.ts)
   per opening, sequentially. It returns raw body-local samples for proposal
   and readback, then one bounded full display. No World writer crosses this
   boundary. The independent publication check still runs in the trusted host.
   Before painting, recount the uploaded streams, check surface ownership and
   a noncollapsed indexed triangle near each projected body, and account for
   each separate guide and the background. Guide ribbons cannot satisfy a
   missing body. These are transfer checks, not new physical evidence.
3. The [view](session.ts) checks the same head and read view after asynchronous
   work and reports readiness only after a real paint. Drag to orbit, zoom or
   pan; use the view button to reframe. Select a body for its physical radius,
   not its atlas size. Atlas projections rescale distances and sizes separately.
   Commitments remain in SI units. Closing retires the worker or viewer and
   removes that attempt's camera controls. A failed transfer never opens a
   sample in place of the requested World.

Run the [receiver checks](../../../../../tests/integration/player/cosmos.test.ts)
with `npx vitest run tests/integration/player/cosmos.test.ts`. They exercise the
installed providers through an in-process transport, mismatched approval,
a cold branch and foreign or shifted geometry. The [browser journey](../../../../../tests/browser/cosmos-world.spec.ts)
edits the Solar System, adds a Moon, saves and continues from a new page with
the real worker and local archive. Run it against the local player build with
`npx playwright test tests/browser/cosmos-world.spec.ts`.
