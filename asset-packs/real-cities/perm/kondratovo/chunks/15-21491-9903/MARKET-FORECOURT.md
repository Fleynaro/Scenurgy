# Kamskaya public forecourt 209743

The archived parking polygon in 15/21491/9903 remains the only paved lot
geometry. Photograph 1408450348_649021133_23_1759224380 (15 Sep 2025) shows
a marked row of reserved spaces and three usable painted separator
segments; the road-side reverse view 1408451410_649018708_23_1759222383
confirms it is the same public commercial forecourt without resolving those
individual lines. Readings from different crop axes of the first station
are not counted as independent viewpoints.

[market-forecourt.ts](market-forecourt.ts) renders three clipped stripe
segments and two worn accessible symbols on the source polygon without
repainting the unverified southern continuation or claiming a legal parking
capacity. The mapped east boundary was used as a hard containment check.
The marker position and orientation are approximate local estimates.
Two reserve-only, non-auto-parking virtual poses point toward the observed
curb. Both conservative footprint envelopes are contained, neither pose
is available for generic parking. Nothing creates a parking vehicle.
The archive stock remains untouched and the exact pose/paint basis is
independent of mesh LOD.

The opposite brick wall's painted row and the bottom crosswalk/bollard line
are visible but fall outside the verified lot on the shallow-plane projection;
they were not nudged into the geometry just to obtain a complete-looking
parking area. Additional asphalt, current restrictions and surveyed slope
were not inferred. Archive-only mode still reflects the map without implying
a measured commission date or current signage.

Gameplay owner: x4-z-3; no additional game cell for this source lot.
Run `npx.cmd vitest run tests/unit/real-city-market-forecourt.test.ts`.
See the [geographic owner guide](README.md) and the
[area-wide parking registry](../../area/PARKING-AND-REGULATORS.md).

## The separately observed row at the brick wall

The same commercial address has a different narrow paved parking strip
beside the rear brick wall. A nearer view (1408447485_649020842_23_1759224373,
15 Sep 2025) shows three legible white separators and a sidewalk immediately
against the wall. It is not part of 209743, and no raw picture is included.
[brick-side-parking.ts](brick-side-parking.ts) retains the original shop
6181363029 and service road 2293416 coordinates. The asphalt joins the
existing class-8 ribbon edge, with a short independently measured footway
and solid visible curb facing the stalls. The two clear positions are
separately controlled, remain review-only and never spawn vehicles. Where
the row fades around the corner, no third pose or extrapolated paving is
made. Game owner x3-z-3 is independent of the accessible row on x4-z-3.
