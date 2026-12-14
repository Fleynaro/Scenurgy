# Space flight

[Games and launch controls](../README.md#space-flight)

![X-wing flying near Venator and Invisible Hand in Babylon](preview.jpg)

![X-wing from the occupied cockpit in Babylon](cockpit-preview.jpg)

Captured from Games in Chromium, with Standard geometry and HD materials.
Contact ships are inertial practice craft, not AI opponents. Damage is local
to the session. Disabled ships release rendered groups; reset and exit
discard the local revisions.

## Flight controls and detail

Mouse motion or a drag on the viewport controls pitch and yaw. **A/D** rolls
the hull about its nose; roll alone cannot change the flight path. **W**
accelerates and **Shift** boosts. Releasing both holds the current speed,
not the old world direction. **S** or **Space** takes priority over thrust,
brakes to a stop and never selects reverse. **Z** temporarily hands the
pointer to free look. Release to return to the nose, or **Home** to recenter.

The axis layout follows the [Battlefront II PC manual, p. 4](https://eaassets-a.akamaihd.net/eahelp/manuals/swbfii-manuals_pc_GB.pdf#page=4)
and mouse pitch/yaw in [EA's Squadrons controls](https://www.ea.com/able/resources/star-wars/star-wars-squadrons/pc/text-manual).
The following are decisions for this sandbox, not claims about those games'
internals:

- The live pilot carries a nonnegative scalar speed. After each turn the
  solver uses it along the new nose, even at zero throttle. A contact can
  separate the hulls physically; the next tick keeps only forward speed.
  Other ships can keep drifting and spinning independently.
- The chase camera eases only longitudinal roll and distance. A mouse
  gesture uses the visible bank at receipt, not a later bank as the queued
  angle drains. Cockpit and nose modes follow the actual airframe.
- The centre dot shows the projection of the forward direction, not the
  position of another ship. During free look it can leave the screen.

The occupied craft stays Near. Intact contacts use authored Near, Mid or Far
drawings based on projected size, with hysteresis. The previous drawing stays up
during off-thread preparation and sliced uploads. Pivots and collision surveys
do not change. The contact envelope serves body collisions. For forward hits, a separate
indexed query uses the sight axis through the active camera and the exact
retained geometry of each displayed contact. Empty panels, bay openings and
deleted surfaces do not stop a bolt merely because they are inside a physics
box. A bounded edit worker checks the same segment against the latest surviving
surface before publishing a cut, then anchors the flash and smoke to the actual
accepted local hit. The first cut freezes that occurrence's visual tier until
Reset so a lower-detail arrival cannot restore removed stock. A rigid hull
without fracture stock can show a surface flash, not false hull-integrity
loss. Damage presentation does not change physical motion envelopes.

**F** or a captured click launches visible red fictional bolts from the
selected craft's authored emitters. **V** or the HUD button changes banks
if the builder offers more than one. Some flying models still have no
validated visible emitter and do not fire a generic effect from the hull.
Side banks use the model's visible orientation and are presentation-only
in this practice arena. Forward cues use the visible sightline and the
actual mounted triangle pages. An open gap does not register a hit. The
worker rechecks the same segment on surviving stock. For editable surfaces,
impact and integrity change only after the resulting drawing is published.
A rigid hull without fracture data may show a flash but never a fictitious
cut. Travelling and queued presentations are bounded; an unavailable provider
does not invalidate other ships in the same session.
Larger authored hulls retain integrity under short bursts, with localized
damage allowed to accumulate.

## Engine glow and impact residue

One simulation-time brightness envelope drives both emissive outlet metal and
the short outlet plumes. It rises over 0.28 seconds and falls over 0.48 seconds
(measured between 10% and 90% of the change). Boost has a higher target than
ordinary throttle; braking returns to idle. Unsupported hulls do not show a substitute
halo. The depth-tested impact effect flashes and dissipates over time,
including dispersed material after the bright phase. One bounded reusable
draw owns residue; its shared noise and billboard helpers also serve
Models. No stage lights are allocated per plume.

Run `npx playwright test tests/browser/space-effects.spec.ts` for the actual
X-wing flight, outlet and impact-residue gate. The separate
[spool test](../../../../tests/browser/space-engine-light.spec.ts) drives the
actual viewport through idle, throttle, boost and release. [Cut and pick gates](../../../../tests/integration/assets/space-cut.test.ts)
exercise the same rear drive casing and adjacent empty space at all three LODs.
