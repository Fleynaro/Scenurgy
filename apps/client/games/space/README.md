# Space flight

[Games and launch controls](../README.md#space-flight)

![X-wing flying near Venator and Invisible Hand in Babylon](preview.jpg)

![X-wing from the occupied cockpit in Babylon](cockpit-preview.jpg)

Captured from Games in Chromium, with Standard geometry and HD materials.
In **Free flight**, contacts are inertial practice craft. In **Fleet battle**,
two autonomous fleets share the stage with your fighter. Damage is local
to the session. Disabled ships release rendered groups; reset and exit
discard the local revisions.

## Flight controls and detail

**Control scheme** in setup and pause stores a separate Space Flight preference.

| Layout | Throttle + / − | Toggle boost | Hold during boost to drift | Free look | Roll |
|---|---|---|---|---|---|
| Squadrons (default) | W / S | Space | Shift | Hold L | A / D |
| Classic | W / S (Space also down) | Shift | X | Hold Z | A / D |

Both use the **same flight model** and mouse or drag for pitch and yaw.
The [EA PC controls](https://www.ea.com/able/resources/star-wars/star-wars-squadrons/pc/text-manual)
informed the default bindings. Release W or S to **keep the throttle setting**:
actual speed catches up with the command. Hold S to stop; no reverse. A tap
on boost spends stored power, another tap or throttling down cancels it.
During boost hold the drift key and turn: the nose can point away from
the direction of travel. Release to regain normal steering. The lower-left
instruments show commanded throttle, actual speed, reserve, mode and focus.
Press **1** (including numpad) to prioritize engines and replenish boost;
**4** goes back to balanced. Touch: ▲/▼, ⇈, Drift, Eng and Bal. Layout
changes clear unsettled controls without restarting motion or reserve.

The **V** camera key
(**C** still works) cycles Chase → Cockpit → Nose. Cockpit is the actual
eye of the seat with the avatar hidden. Droids without seats go directly
to Nose. Use **Home** to recenter. Press **Esc** → **Flight controls** to
read the full bindings without covering the live instrument panel.
Cockpit mode lightens translucent glazing at the pilot station only on
your own ship. Changing view restores the original material opacity.

The [Squadrons settings](https://www.ea.com/able/resources/star-wars/star-wars-squadrons/pc/controller-settings)
treat throttle separately from pitch, yaw and roll and identify the middle
throttle range as especially maneuverable. The [Star Wars Databank](https://www.starwars.com/databank/Imperial-Light-Cruiser)
describes the light cruiser as more nimble than a Star Destroyer, and
[describes the Vulture Droid](https://www.starwars.com/databank/vulture-droid)
as capable of tight maneuvers. Those are comparative art-direction references,
not equations or authentic ship performance specifications.
The following are decisions for this sandbox, not claims about those games'
internals:

- [Motive discusses engine power and drift](https://www.starwars.com/news/7-insights-and-things-to-know-about-star-wars-squadrons).
  The fixed 120 Hz solver uses a continuous lever with twice as much travel
  through 40–60%. Pitch and yaw peak at half throttle **and** half cruise.
  Stationary turns remain possible at 35% of the hull turn cap, full cruise
  gets 78%, boost 65%; bank is independent. A moving lever cannot instantly
  turn a stationary ship into the most agile one.
- A full reserve from launch lasts 8 s. Engine focus replenishes an empty
  reserve in 12 s following a 0.6 s delay; balanced does not replenish it.
  This is an engine-only power choice, not three-system energy redistribution.
  Actual rates, reserve and response curves are Scenurgy tuning, not EA data.
- Outside slides the pilot travels along the nose. A drift cuts boost,
  preserves and decays the last world velocity for up to 2.6 s, and restores
  full pitch/yaw authority. A smooth 0.65 s blend returns the path to the nose.
  Collision sweeps and interpolated displays use the sliding velocity. A bump
  ends the slide so a stale vector cannot overwrite separation impulses.
- [Equal-time keyboard replays](../../../../tests/unit/space-scheme.test.ts)
  compare complete flight samples across layouts. The [live browser regression](../../../../tests/browser/space-flight-layout.spec.ts)
  covers pause, remapping, a change of heading while sliding, recharge and stop.
- The chase camera eases only longitudinal roll and distance. A mouse
  gesture uses the visible bank at receipt, not a later bank as the queued
  angle drains. Cockpit and nose modes follow the actual airframe.
- The centre dot shows the projection of the forward direction, not the
  position of another ship. During free look it can leave the screen.

The occupied craft stays Near. Intact contacts use authored Near, Mid or Far
drawings based on projected size, with hysteresis. The previous drawing stays up
during off-thread preparation and sliced uploads. Pivots and collision surveys
do not change. A compact native Far hierarchy handles close collisions with much larger
ships (4:1 radius ratio and at least 64 m half-size). Supplying exact
boundary faces prevents a false collision in the nose wedge or the bay.
It is built once per stock in the fleet worker, not per actor or frame.
Similar-size contacts still use the compound survey. Only the player
needs collision pairs in the fleet stage. For forward hits, a separate
indexed query uses the sight axis through the active camera and the exact
retained geometry of each displayed contact. Empty panels, bay openings and
deleted surfaces do not stop a bolt merely because they are inside a physics
box. In Free flight, a bounded edit worker checks the same segment against the latest surviving
surface before publishing a cut, then anchors the flash and smoke to the actual
accepted local hit. The first cut freezes that occurrence's visual tier until
Reset so a lower-detail arrival cannot restore removed stock. A rigid hull
without fracture stock can show a surface flash, not false hull-integrity
loss. Damage presentation does not change physical motion envelopes.

**F** or a captured click launches visible red fictional bolts from the
selected craft's authored emitters. **B** or the HUD button changes banks
if the builder offers more than one. Some flying models still have no
validated visible emitter and do not fire a generic effect from the hull.
Side banks use the model's visible orientation and are presentation-only
in this practice arena. Forward cues use the visible sightline and the
actual mounted triangle pages. An open gap does not register a hit. The
worker rechecks the same segment on surviving stock. In Free flight, for editable surfaces,
impact and integrity change only after the resulting drawing is published.
A rigid hull without fracture data may show a flash but never a fictitious
cut. Travelling and queued presentations are bounded; an unavailable provider
does not invalidate other ships in the same session.
Larger authored hulls retain integrity under short bursts, with localized
damage allowed to accumulate.

## Engine glow and impact residue

One simulation-time brightness envelope per occurrence drives both emissive
outlet metal and that hull’s short outlet plumes. It rises over 0.28 seconds and falls over 0.48 seconds
(measured between 10% and 90% of the change). Boost has a higher target than
ordinary throttle. A translating craft keeps a smaller running glow while
coasting; a stopped craft settles to the rated idle. Movers in either fleet
use their mounted builder-owned apertures, preserving independent spool
at different speeds and across an intact LOD swap. An edited hull suppresses
stale plumes until reset. No generic substitute glow for absent apertures. The depth-tested impact effect flashes and dissipates over time,
including dispersed material after the bright phase. One bounded reusable
draw owns residue; its shared noise and billboard helpers also serve
Models. No stage lights are allocated per plume.

Run `npx playwright test tests/browser/space-effects.spec.ts` for the actual
X-wing flight, outlet and impact-residue gate. The separate
[spool test](../../../../tests/browser/space-engine-light.spec.ts) drives the
actual viewport through idle, throttle, boost and release. [Cut and pick gates](../../../../tests/integration/assets/space-cut.test.ts)
exercise the same rear drive casing and adjacent empty space at all three LODs.

## Fleet stage rules

[Battle](battle.ts) and [the arcade clock](battle-clock.ts) provide an opt-in
cast to [SpaceFlight](physics.ts). The training formation keeps its seven-body
ceiling. A fleet game has a hard ceiling of 27 including the human pilot and
two utility guests. Slots are occurrences, not model keys. A reset recreates
the same scripted lanes, hull budgets and turns, including the initial phase.
The clock samples a new animation segment every twelve fixed ticks.
NPCs follow those poses with bounded translational acceleration and
shortest-arc angular rates from the authored ship profile. The playable
craft still checks swept contacts against each live vessel. NPCs do
not solve pairwise collisions with other NPCs. Their looping tracks are set
pieces; movement, pairing and score are independent of the camera and GPU.

Only opposing tokens take turns. Interceptors have a short beat, bombers
favour the capital cast, damaged actors slow their cadence, and utility
visitors never take offensive turns. At most 24 simulated exchanges can
be outstanding. Score is charged at the end of the visual beat. A capital's
blue field absorbs the whole last contact before its hull can lose integrity;
then each hit is worth at most 1.6% of that hull. A fleet loses when it has no
capital vessels left or its player is disabled. The clock reports draws
when both teams fall on the same beat. Check the
[replay, reset, reachability and budget tests](../../../../tests/unit/space-battle.test.ts).

### Playing and verifying the fleet variant

In **Games → Space flight → Fleet battle**, choose the Republic or Empire
period and one of its two factions. The [hangar](../BattleSetup.tsx) lists
the available fighters, previews both fleets and keeps an eligible fighter's
look from Models. The seed sets the initial cast and animation phases.
The [roster](battle-roster.ts) requests 2–10 computer fighters and 1–2 large
craft **per side**, plus an optional support visitor on each side. One pilot
joins that roster. Standard is 19 ships, including two moving capital craft per side. Field size spreads out the cast;
difficulty changes the pressure on your faction without changing HUD scale.
Switching to Free flight restores the unfiltered pilot selector.
**Resolution** defaults to Adaptive. Choose 100% for a stable review image,
or a lower fixed framebuffer scale for slower devices. This does not replace
the independent material-quality or geometry settings.

Green identifies allies; coral identifies rivals. The small bars follow
individual hulls. The second, blue bar tracks a capital's remaining field.
[Shield pulses](shield.ts) use a second pass over nearby pages of the original
drawing with shared geometry, not a spherical mesh. A field event cannot
enqueue a permanent cut or spawn hull residue. After the field breaks,
accepted player impacts can trigger a local surface revision if supported
and a worker slot is free. Score is not contingent on worker latency. NPC
exchanges use cosmetic points sampled on the drawing, not additional edits.
Disabled remote ships separate their existing material groups for 2.4 seconds;
a bounded stream adds glints of hot angular fragments. There is no
persistent debris simulation. An occupied craft retires as one.

Choose Coruscant, Geonosis, Mustafar, Hoth or Scarif independently of era.
These are creative matchups, not a canonical reconstruction. See the
[pack notes](../../../../asset-packs/star-wars/spacecraft/battle/README.md).
[Formation tests](../../../../tests/unit/space-formation.test.ts) cover
faction admission, the full 27-body bound and field recycling.
Run `npx playwright test tests/browser/space-battle.spec.ts --workers=1`
for the [live games and Models entry paths](../../../../tests/browser/space-battle.spec.ts).

The [stage lanes](battle-lanes.ts) distinguish quick crossings, broad gunship
passes and slow support routes. At 10 Hz a bounded reservation pass selects
alternate height tiers near crowded cards, easing rather than snapping between
them. A badly damaged small craft briefly peels away and rejoins without
healing; capitals remain in distant lanes. [Paired exchanges](battle-clock.ts)
prefer fresh matchups and cap incoming player-facing turns. These are rules for
game tokens; not navigation, vehicle interception or a continuous NPC
collision solver.
