# Capital hull effects

[Space flight](../README.md) runs its original fracture operation for every
eligible mounted surface contact in [DamageStock](../damage-stock.ts). Only
the capital contact brush differs: intensity 0.57 and extent 0.25 instead of
0.82 and 1.1. The nominal radius is 1.155% of the longest model axis before
material response. Shield handling, health, scoring, collisions, fighter cuts
and the native fracture safety budgets do not depend on these effects.

After a committed edit, [plate](plate.ts) checks the changed drawing for
[local openings](aperture.ts). A rim can be incomplete or the opening can
pass through a plate. A covered spot or missing support can suppress the
effect but cannot undo the edit. The latest displayed revision synchronises
at most three persistent sources per hull. The [timeline](timeline.ts)
prioritises eight visible sources across the fleet. [Smoke](smoke.ts)
uses a single bounded stream of up to 32 clouds with three layers each;
the [inset glow](view.ts) stays in the hull frame and flickers without
periodically disappearing. Pause freezes the effects; reset clears them.

Run Vitest on tests/integration/assets/space-cut.test.ts and
tests/unit/space-capital-breach.test.ts. Independent surface picks check
eight successive contacts across Imperial and Venator hulls at every LOD,
including adjacent edits and saturated effects. The separate browser
check in tests/browser/space-flight.spec.ts uses the actual flight screen.
