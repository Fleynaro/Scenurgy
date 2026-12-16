# Live fleet broadcast

[Space flight](../README.md) · [Games](../../README.md#space-flight)

**Games → Space flight → Observe → Watch battle** uses the same era, ship
providers, seed, stage, 120 Hz clock, exchanges and effect queue as Fleet
battle. **Intensity** applies equally to both automated sides. The observer
does not spawn an extra fighter or occupy a seated avatar. Slot zero gets
an NPC path and turns like any other slot, and losing it is not necessarily
a defeat. The first blueprint still travels in the existing first-drawing
field for worker compatibility. It conveys no control authority.

## Direction and controls

- [Director](director.ts) edits the actual visible fleet. It favors current
  exchanges and alternates attention between factions. A lost subject forces
  a new shot. The sequence falls back to live exterior shots when no
  cockpit survives; uncrewed craft never get invented cockpits.
- [Framing](framing.ts) fits rotated hull bounds in the current viewport.
  A station uses the provider's real eye marker in the same centered
  transform as the hull. At most one fighter station per side is kept at
  Near on standby; other appearances still use the normal LOD scheduler.
- [Score](score.ts) counts living ships (including support); below each
  faction is the capital, fighter and auxiliary breakdown. Blue and team
  color bars show remaining capital shields and hull, each normalized by
  the original capital count, not only the survivors. [Overlay](overlay.ts)
  uses simulation time, reports actual losses and names the last side
  retaining a capital. Simultaneous elimination is a draw.
- [Broadcast controls](keys.ts): V, C or **Next shot** advances the cut.
  Escape pauses and R resets. Exit returns to the hangar. There is no
  pointer lock, aim reticle or flight input in this mode. The director is
  a read-only consumer of visible events, not a gameplay or AI controller.
  No prerecorded combat, wall-clock playback, seeking or saved replay.

## Validation

Run Vitest on [the observer tests](../../../../../tests/unit/space-observe.test.ts)
for symmetry, reset, crew markers, camera bounds and deterministic command
isolation. The [browser scenario](../../../../../tests/browser/space-observe.spec.ts)
uses the real hangar to observe Empire era seed 859, checks automatic and
manual cuts, pauses and restarts, then verifies free flight in the same tab.
Set FLEET_FRAMES to a directory for unmodified Chromium captures.
