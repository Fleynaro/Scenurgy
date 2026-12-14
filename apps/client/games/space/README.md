# Space flight

[Games and launch controls](../README.md#space-flight)

![X-wing flying near Venator and Invisible Hand in Babylon](preview.jpg)

![X-wing from the occupied cockpit in Babylon](cockpit-preview.jpg)

Captured from Games in Chromium, with Standard geometry and HD materials.
Contact ships are inertial practice craft, not AI opponents. Damage is local
to the session and disabled ships release rendered groups; the sandbox does
not simulate detailed cuts or retain state on exit.

## Flight controls and detail

Use the mouse for pitch and yaw. **A/D** rolls the craft around its
nose-to-tail axis, even while steering with the mouse. For keyboard steering,
use **Q/E** or **←/→** for yaw and **↑/↓** for pitch. Hold **Z** to look
around without steering, or press **Home** to recenter.
**W/S** supplies forward/reverse thrust, **Shift** boosts and
**Space** brakes. Under power the steering assist follows the nose; without
thrust, the ship still drifts. The screen indicator projects the ship's own
forward axis and displays the fictional bolt style and color from its profile;
it does not lock onto another ship.

The camera/control separation and boost reflect the conventions documented in
[Star Citizen’s getting-started guide](https://support.robertsspaceindustries.com/hc/en-us/articles/360025028633-Getting-Started-in-the-Verse)
and [flight and free-look guide](https://support.robertsspaceindustries.com/hc/en-us/articles/360020925254-How-to-Land-Your-Ship).
This is an arcade sandbox, not that game's flight model.

The occupied craft stays Near. Intact contacts use authored Near, Mid or Far
drawings based on projected size, with hysteresis. The previous drawing stays up
during off-thread preparation and sliced uploads. Pivots and collision surveys
do not change. Localized cuts to remote contacts use the Models stock solver
in a worker, within a bounded presentation budget. A cut contact keeps its
damaged drawing until Reset; switching distance bands cannot restore its stock.
Damage presentation does not change the motion envelopes.

**F** or a captured click launches visible red fictional bolts from the
selected craft's authored emitters. **V** or the HUD button changes banks
if the builder offers more than one. Some flying models still have no
validated visible emitter and do not fire a generic effect from the hull.
Side banks use the model's visible orientation and are presentation-only
in this practice arena. Forward shots still use arcade contact detection.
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
actual viewport through idle, throttle, boost and release.
