# Regional floor planning

[Russia pack](../README.md) ? [Construction contract](../../../packages/asset-sdk/README.md) ? [Building survey](../../buildings/construction.ts)

[Section planner](section.ts) consumes measured clear spans in metres. The origin is at the threshold on the finished ground floor, X across the front and Z inward. The provider transforms the members into its elevation frame. It owns the exterior, foundation, roof, finish mapping and seed. Planning has no renderer, global state, worker creation or furniture.

Each stair interval rises in pairs of equal flights. Rounding the half-rise up to a whole number of 180 mm risers keeps the actual riser at most 180 mm. Treads are normally 290 mm deep. A [lift block](../brezhnevka/README.md#occupied-sections) with deep recessed balconies can leave less than 1.28 m for the rear stores. In this case a 215 to 260 mm going, a 1.65 m front landing and an extended turn replace the stores. A turn narrower than 1.06 m is rejected. Four nonoverlapping strips leave a shaft through every upper slab. The rear stores are separated. A 1.02 m by 2.08 m clear opening joins each side to the landing. Narrow flats use communicating rooms. Wider spans use an internal hall, seeded door positions and extra rooms across broad bays. Offices subdivide sooner and a shop has an open sales floor.

Work and stock scale with storeys times room and stair count. The planner refuses invalid dimensions and out-of-range spans before allocation. Callers must still enforce their packet and SDK budgets. It does not infer a floor from a facade, provide a lift or establish access in a game by itself.

Run `npx vitest run tests/unit/regional-section.test.ts` for [clearance, area and negative probes](../../../tests/unit/regional-section.test.ts).

[Installation](install.ts) maps the plan to Draft boxes, adds stair waists beneath the treads, wall-mounted handrails, door surrounds, skirting and a painted dado. The [walk-up adapter](../khrushchyovka/interior.ts) supplies the facade transform, finishes and party walls. No collision boxes are derived from inclined trim. The stair treads supply the physical stepping surface.

[Inspector controls](controls.ts) preserve the old complete exterior form and
compact native recipe when occupancy is off. The [masonry adapter](../stalinka/interior.ts)
sets an independent ground rise. Stair geometry and waist beams use a single
well sized for the taller pitch, with level-specific risers and floor heights.
An explicit narrow gallery can reduce the minimum side span to 1.4 metres.

[Street galleries](public.ts) serve both [historic](../historic/README.md#street-galleries)
and [civic](../civic-commercial/README.md#street-galleries) stock. A clear
cross passage along the street accepts multiple shifted entrances. The
rearward hall alongside each flight serves cellular suites with openings
at seeded stations. Each broad front room has a second door on the cross
passage. At Mid the continuous protective band survives and local casing
drops out. See [production walk probes](../../../tests/integration/vector/building-walk.test.ts).

[Wall lining](lining.ts) sweeps sill and head heights in an outward
[elevation chart](../elevation.ts). In each band the union of sorted
opening intervals is removed before emitting non-overlapping solid returns.
The method clips holes at both horizontal and vertical limits. A single
opening can span several adjacent wall owners. Work is quadratic in the
local opening count, capped at 128 per chart. Invalid stock is rejected.
The [church](../church/README.md#occupied-sanctuary) uses this for passage
and window clearances in rectangular and angled walls.

[Independent flights](../../buildings/houses/interior/flight.ts) serve large open floors with a shared well
but no surrounding apartment plan. Subtract the measured width and length
from every upper deck. The chart begins at the mouth, with the ascending
run on the left and a 0.88 m or deeper clear turning platform. Fit once to
the greatest pitch, then supply the real rise at each landing. A top-floor
guard replaces the final outgoing flight. See the [mall](../shopping-centre/README.md)
and [vertical route checks](../../../tests/integration/vector/building-walk.test.ts).
