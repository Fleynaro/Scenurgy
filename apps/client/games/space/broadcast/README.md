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

- [Director](director.ts) first establishes the fleet and then watches
  [visible cues](../signals.ts) on every presented frame. [Moments](moments.ts)
  admits a recent exchange, never a guess about a future turn. A close pair
  with a common heading may give us a pursuit; a crossing or a large-hull
  flyby needs no invented tail chase. The same two occurrence IDs, not
  class names, survive each change of perspective. Other launches cannot
  steal the cut. Two sequences at most precede a return to the wide view.
- The opening exterior includes the live streak. Later arrivals or another
  actual exchange between these performers can motivate a native onboard
  point of view, a reverse or a half-second surface-light insert.
  **Cockpit** needs the partner in the forward aperture. **Cockpit · Reaction**
  instead takes the crew's point of view briefly after an actual linked hit
  on this specific ship, including one from behind. It does not imply a
  rear view. Neither a pending event nor an impact on another ship qualifies. The
  camera does not retime a short flash to span several shots. A
  distinguishing **Loss** cut needs a real dispersal cue. **Breakaway**
  requires a damaged ship and visibly separating actors. Otherwise the
  editor pulls back from the pair. A quiet stage gets exteriors, not an
  inferred encounter or an automatic cut to an empty canopy.
- [Framing](framing.ts) fits the two oriented hulls, the swept stroke and
  the event location in the safe aperture. A reverse keeps the sign of
  the picture axis. Flybys use other large hulls as a natural background.
  Directing is strictly downstream: no game actions, solver writes, actor
  selection changes or fake impacts. The cockpit gate tests actual eye
  position and current aspect, with separate entry and exit margins.
  Only live Near stations qualify. A limited canopy glance retains the
  original eye and attitude reference; it never swings the cabin around. The central aperture is a geometric
  estimate, not pixel-perfect knowledge of canopy struts or transient
  occluders. Recessed light anchors retain exterior framing. Reduced
  motion disables decorative drift and slows lens tracking.
- Work is bounded by the roster and the existing 64-cue buffer. A shot
  stores one pair and at most one current stroke, not a replay buffer.
  The change of frame while the clock is paused never advances a beat.
  The caption exposes the pair, chapter start, current subject and edit
  beat as data attributes. They are diagnostic, not game commands.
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


```sh
npx vitest run tests/unit/space-observe.test.ts tests/unit/space-broadcast-story.test.ts
npx playwright test tests/browser/space-observe.spec.ts tests/browser/space-broadcast-story.spec.ts
```

[Story tests](../../../../../tests/unit/space-broadcast-story.test.ts)
isolate idempotent holds, reaction shots and real-camera projections in
both aspect ratios. The [live case](../../../../../tests/browser/space-broadcast-story.spec.ts)
takes only the menu route through Watch battle. It observes an automatic
change of coverage with a stable chapter and pair, without timing, pose
or camera injection. Which additional angles are available depends on
the actual encounters, visibility, surviving crew stations and cadence.
