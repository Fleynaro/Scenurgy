# Southeast coverage, next evidence, and scope boundaries

The selected southeast inventory contains **30** source groups on the existing
ENU ownership split. Twenty-three have their established, independently registered
builders. Seven first-pass per-group builders preserve the native polygons; five have
at least a partial public exterior comparison, and two are still archive-only. This
is a coverage count, not a count of fully field-verified facades.

| Location / source owner | What the existing evidence supports | Unresolved; do not model as a verified detail |
| --- | --- | --- |
| Suvorova 2A `3095703761`, brick annex `1580506084`, court `105861557` | Three facade passes, the apartment's six original mapped entrance positions, observed approach plants; native stock surfaces remain. | The outside edge of the Suvorova forecourt is beyond the selected extent. No driveway extension or duplicate paving. |
| Shop-side Kama verge, green area `3873338`, western crossing `736294` | Separate metal span, X fence and curb, seven visible white paint bars, one double-faced public crossing pole; no duplication of `9103586` or the traffic-island rail. | Second pole and frontage details under occlusion were not identified independently. |
| Gabled roadside exterior `3904628370` | Opposite views after compensating for the visible plinth give a ridge of 5.21 / 5.24 m and eaves of 2.35 / 2.36 m. The fitted display uses 5.23 / 2.36 m and a single north end open beneath the long roof. Archive mode remains the untouched 3 m source block. | Private hardware, adjacent gates, inferred entrances/sign text and interiors are not reconstructed. |
| Two visible woody silhouettes on `10644964` by `57227805` | One mature fork at ENU (210.74, -296.41), one lower garden dome at (213.38, -272.65); distinct world-cell owners `x2-z-4` and `x2-z-3`. Branches and foliage are procedural on these approximate envelopes. | The understory is not a measured plant inventory; no extension into the polygon across the drive and no invented stall count or road. |
| Inner-yard object `4320688758` | Source outline and 2 m height only. | The apparent nearby green-roof kiosk fails both sightline checks. In the south view, pixel x≈268 is outside the projected shell at x≈410 (784 px output), and the west view beam falls away from the pole as well. Do not copy its roof color/material to this ID without another angle. |
| Screened volume `6986000330` | Source outline and 3 m height only. | Two known views are blocked by vegetation/fencing. Nearby houses and roofs are different owners; no indication that more usable local views are already downloaded. |

No original archive photo, geometry database, gate mechanism, bystander or vehicle is
part of this pass. The area survey frame and its original road and parcel records are
unchanged. All proportions called approximate above remain editable without changing
authored geographic ownership.

## 2025 street elevation review

The east wall of the stepped №2 cascade (`105885168`) changes from a
flat pale placeholder to a documented sequence of red lower piers, paired
plain openings and projecting white loggias. Station
`1408455753_649027152_23_1759222372` resolves the east run; the close
north return is corroborated by `1408450348_649021133_23_1759224380`.
The original earlier observations on edges 105/107/111/115/116 remain.
No course, window or change in footprint is inferred on adjacent blind wings.

The north side of №1 (`105867642`) has pale infill between brick risers,
not a continuous white glazed face. Station
`1408449710_649035381_23_1759225438` shows the narrow central risers,
short paired stairwell openings, separate broad loggias, and a pink gabled
porch above original entrance `2689872`. Its frontage is a pair of solid
piers supporting a fascia and roof, with the entrance path beneath kept
open. The covered steps, reverse elevation and the small dark wall
hardware were not copied from the photograph. №6's late-season frontage
remains largely obscured; its current builder was not changed by this pass.

Each facade's measured stations retain ENU metres and source edge order.
Bays are tied to the nearest visible plane, with widths and course heights
estimated from that plane rather than exact building specifications. Near
adds independent window sills, Mid keeps projections without sills and Far
retains pigment rhythm and visible porch but simplifies glazing/returns.
The roof and foundation source vertices and all eight + four mapped entry
positions are unchanged. Independent builders generate 9,180 / 8,460 /
4,240 triangles for №2 and 8,569 / 7,081 / 1,941 for №1 (Near / Mid / Far).
Windows native Babylon checks used the same camera before and after the
changes at Near/HD. Reproduce the registration and triangle budgets
with `vitest run tests/unit/real-cities-east-street-elevations.test.ts`.

Coverage refresh at 2026-12-18T13:55:57Z within 32 m of each owner:
`4320688758` has 8 downloaded / 0 discovered-only stations. Two additional
street sightlines converge on a kiosk approximately ENU (246, -376),
outside the original footprint (east 247.74–251.23; north −381.74…−379.52 m).
`6986000330` has 2 downloaded / 0 discovered-only stations, both obstructed.
This describes the local catalog snapshot, not permanent survey absence;
no search or downloading was scheduled by this check.
