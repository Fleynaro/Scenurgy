# Space flight

[Games and launch controls](../README.md#space-flight)

![X-wing flying near Venator and Invisible Hand in Babylon](preview.jpg)

![X-wing from the occupied cockpit in Babylon](cockpit-preview.jpg)

Captured from Games in Chromium, with Standard geometry and HD materials.
In **Free flight**, contacts are inertial practice craft. In **Fleet battle**,
two autonomous fleets share the stage with your fighter. Damage is local
to the session. Disabled ships release rendered groups; reset and exit
discard the local revisions.

In [**Observe**](broadcast/README.md) the same battle runs without a player.
**Watch battle** starts the live broadcast; **V / C** or **Next shot** cuts
to the next view. The two numbers are surviving craft; the blue and team-color
bars show capital shield and hull reserves. Escape pauses and R restarts.

The [cockpit instrument feed](instruments/README.md) reads actual fleet poses, controls and localized damage receipts.

## Invisible Hand boarding (free flight)

Select **Approach Invisible Hand hangar** in setup to start an X-wing lined
up outside the opening, then accelerate briefly to about 15 m/s, release W,
and coast through the field below
45 m/s. A regular fighter can also enter in Free flight if it fits past the
shutters. Crossing tests the actual previous/current carrier-relative poses
on the fixed clock; a visual shield does not stop the craft. The same scene
shows the fighter parked on the deck; **WASD** and the mouse walk and look
inside. **R** resets the encounter from space. Fleet battle and Observe do
not hand control to an on-foot player. No links to other decks are installed.

## Flight controls and detail

Classic is the only layout. **Hold W** to accelerate, **S or Space** to
brake, **Shift** to boost, **A/D** to roll slowly, **Alt** for a complete powered
roll, and **Z** for free look. Mouse or
drag steers pitch and yaw. On touch, hold the equivalent accelerator, brake
or boost pad. Old layout preferences are ignored and cleared on hangar entry
when storage is available; they never change a running session.

- Releasing W or Shift lets the ship coast at the attained speed, including
  above nominal cruise. S/Space wins over both inputs and brings speed to
  exact zero. There is no reverse or automatic throttle detent.
- A full reserve lasts 8 seconds at forward boost, or four seconds at the
  powered-roll draw rate. Releasing both power controls starts automatic
  refilling after the remaining 0.6-second cooldown. Full refill takes
  12 seconds beyond that wait.
  Holding depleted Shift neither recharges nor restarts boost. These
  durations are sandbox tuning, not performance specifications.
- With forward speed, tap **Alt** for exactly one 360° roll; hold it for
  consecutive complete rolls if there is enough charge for each. Letting
  go finishes the one already started. During that roll the screen does not
  follow the hull's bank. A/D can choose the initial side without adding
  a second manual bank. Free look, braking, pausing or a collision do
  not leave a delayed command. Alt alone never starts the engines.
- Two rapid Alt taps (within 0.20 s of active simulation) take one eased
  180° arc with a roll. The nose turns faster through the middle and
  smoothly settles; the ship follows the actual sampled curve instead of
  jumping or receiving free forward speed. A side shot reveals this arc
  and returns to the previously selected view. Reduced motion or nearby
  hull clearance keeps ordinary framing. Both tricks share the same
  finite reserve with Shift; Shift cannot spend the rest of a roll already
  in progress. The [original Battlefront II PC manual](https://cdn.akamai.steamstatic.com/steam/apps/6060/manuals/BF2_Manual-English.pdf#page=5)
  inspired separate tap and turn gestures. The Alt double-tap binding,
  exact curve, and cinematic camera here are Scenurgy design choices.
- At true zero a fresh pitch/yaw gesture gives a single forward assist of
  up to 0.18 seconds, capped at 2 m/s (also limited to 2.5% of cruise).
  The hull steers only with positive drive speed; roll and free look alone
  never start the pulse. Brake or pause cancels the assist and queued turns
  without spending reserve. The attained speed still coasts on release.
  A mouse gesture is transformed by the displayed camera bank at receipt,
  not by the later bank of a queued turn.
- **V/C** cycles Chase → Cockpit → Nose. Droids without seats go directly to
  Nose. The cockpit camera uses the actual pilot eye and hides the avatar.
  Only the player's glazing is lightened from that view. **Home** recentres;
  **Esc** → **Flight controls** shows bindings. The on-screen boost meter
  remains visible alongside actual speed and thrust.
- [Fixed-tick input/drive checks](../../../../tests/unit/space-scheme.test.ts)
  verify coasting, draining, braking priority and recovery. The
  [browser regression](../../../../tests/browser/space-flight-layout.spec.ts)
  uses the actual Games entry path, HUD, keyboard, pause and cockpit controls.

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

[Fixture labels](fixtures/README.md) connect named drawing parts to
occurrence-local visual state without retaining mesh buffers in the clock.

[Battle](battle.ts) and [the arcade clock](battle-clock.ts) provide an opt-in
cast to [SpaceFlight](physics.ts). The training formation keeps its seven-body
ceiling. A fleet game has a hard ceiling of 27 including the human pilot and
two utility guests. Slots are occurrences, not model keys. A reset recreates
the same scripted lanes, hull budgets and turns, including the initial phase.
The clock samples a new animation segment every twelve fixed ticks.
The [stage drive](stage-flight.ts) follows the authored lane tangent plus a
bounded correction toward the reserved lane point. The hull turns with a
bounded shortest arc and normal thrust is always along its own +Z; slowing
for a large course change avoids a sideways dash across the stage. Capital cards cycle through three seeded families: broad curved arcs, narrow
inclined loops and asymmetric rising loops. Actual lane extents, including
each hull radius and margin, keep opposing ships on separate sides and
same-side rows in non-overlapping depth bands. The analytic tangent and
bounded curvature limit cruise and turning for each hull profile, instead
of requiring a large ship to snap around the sharp end of a loop.
A swept bump can temporarily add sideways velocity and spin. Both decay
instead of being erased by the next lane update. The player still checks
swept contacts against each live vessel; NPCs do not solve pairwise contact
with other NPCs. Their looping tracks are set pieces; movement, pairing and
score remain independent of the camera and GPU.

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
craft **per side**, plus an optional support visitor on each side. Standard has
eight computer fighters and two moving capital craft per side: 23 ships in Fleet
battle including you, or 22 in Observe. For lighter rendering, the Fighters per
side menu retains six (Compact, the previous lineup) or two (Performance).
Larger wings introduce up to five installed fighter models per side before
repeating a drawing; smaller wings keep the old three-model limit. Actual
variety depends on the era and faction. The live preview lists both the total
ships and distinct models. Field size spreads out the cast; difficulty changes
the pressure on your faction without changing HUD scale.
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

The [stage lanes](battle-lanes.ts) run in the same game under either Pilot or
[Observe](broadcast/README.md). [Small craft](stage-choreography.ts) rotate
three seeded sweep shapes, ease their progress and sometimes bank through
a side step before returning to their lane. Their authored paths use the
seed, arena time and fictional hull profiles, never a target, an exchange
or the camera. A visible bank does not itself prove a miss; the existing
game still settles the independent timed score cue. Support visitors keep
their broad slow loops and the existing capital routes are unchanged.
[Wing-stage tests](../../../../tests/unit/space-stage-choreography.test.ts)
check tangent continuity, curve variety and the independence of motion from
the selected mode.

The physical follower and the reservation rules are unchanged. At 10 Hz a bounded reservation pass selects
alternate height tiers near crowded cards, easing rather than snapping between
them. A badly damaged small craft briefly peels away and rejoins without
healing; capitals remain in distant lanes. [Paired exchanges](battle-clock.ts)
prefer fresh matchups and cap incoming player-facing turns. These are rules for
game tokens; not navigation, vehicle interception or a continuous NPC
collision solver.

### Authored no-score pass

An NPC game's art track exists before any exchange and is identical with a
pilot or observer. For two already-assigned small NPC tokens, the board clock
may admit one no-score pass during the increasing part of a wing flourish.
Two samples of the existing animation identify the same cycle and advancing
envelope, not a destination or another actor. At most one per authored cycle
per wing and at least 1.8 match seconds between passes across the complete
board preserve ordinary exchanges. This is a fictional score exception,
not a flight, hit-testing, aiming, or real evasive solver.

A pass streak retains its original drawing point instead of following the
recipient. Its terminal event neither edits HP nor generates impact effects.
The camera can hold the same occurrence pair and show a Clear beat only
after it observes the real game resolution. It never initiates a move,
changes the event, or claims another actor or a missing cockpit was shown.
