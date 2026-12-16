# Fleet fixture labels

[Space flight](../README.md) receives immutable [pack labels](../../../../../asset-packs/star-wars/spacecraft/shared/flight-fixtures.ts)
from the launch survey. [The ledger](ledger.ts) centres those drawing points
once, resolves child part names to stable roots and keeps mutable wear local
to a single occurrence. Duplicate drawings may share static data, never scores.
A fresh ledger resets the two seeded display cursors, drive count and dark set.

A cue paints a named effect or the original hull mark **after** the board
has assigned the turn. It cannot change a pairing or a score. Give `apply`
the one receipt from [debit](../battle.ts), not a second charge from the
mesh worker. A shield-consuming receipt, unknown owner or absent fitting
does nothing. When the final drive goes dark, `coda` samples a bounded
eight-second ease; no accumulated frame rotations or camera inputs.

[Drawing and receipt checks](../../../../../tests/integration/assets/space-fixtures.test.ts)
exercise real authored geometry, distance changes, replay and independent
occurrences. Only opt-in drawings have named fixture state.

[Light domains](lights.ts) partition only registered drive owners for
a battle contact. The launch worker, distance refresh and surviving cut
inventory use the same split. The state cache is local to a displayed
revision and never republishes an absent outlet. [Material checks](../../../../../tests/integration/assets/space-fixture-lighting.test.ts)
exercise each registered owner independently at constant power in a real
[flight mount](../mount.ts) on the Babylon null engine. [Stage checks](../../../../../tests/integration/assets/space-fixture-stage.test.ts)
run the actual launch request, fleet build, displayed indexed pick and board
receipt followed by a controlled replay of the remaining authored roots.
The game wiring currently covers named player contacts on eligible fleet
pieces; the ledger is not used for practice-mode geometry edits.
