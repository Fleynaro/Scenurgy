# Apartment circulation

[Apartment buildings](../README.md) · [Stage 1 building layout](../../../../docs/STAGE_1_WORLD_GENERATOR_PLAN.md#houses-rooms-stairs-and-furnishing) · [Construction contract](../../../../packages/asset-sdk/README.md) · [Visual targets](../../../../docs/images/README.md#4-building-shells-rooms-furniture-and-vertical-circulation)

[The floor planner](plan.ts) runs once per storey in the wing frame, before cutting horizontal slabs or placing windows. Coordinates use right-handed metres with +Y up and the public entrance on +Z. Storey zero stands at Y = 0. Wall centrelines terminate on the convex inner perimeter. Its common inscribed 17 × 13 m rectangle keeps the stair and elevator in the same position through setbacks. Invalid partition spans fail explicitly. No scene objects, global caches, furniture or runtime controls are allocated here.

## Geometry and ownership

The shared cross lobby connects the front entrance hall with the corridor between the two wells. Each side contains one full-depth flat or two corner flats. A private hall inside each apartment gives every room an independent opening. When there are three apartments the two smaller ones share the side opposite the stair. Flipping the stair mirrors the layout. Positive room bias transfers spare length towards the front room, with at least 1.5 m of wall reserved for each doorway. On a curved facade the shortest of three longitudinal chords limits the opening positions. The walls themselves continue to the actual shell. Their intersections also supply the window exclusion points.

Only floors above ground have shaft holes. Both wells are omitted on a single storey. The optional 2.1 m square elevator shaft faces the lobby. A double flight of width W occupies 2W across the floor and W + 0.27(n − 1) along Z, where n = ceil(storeyHeight / 0.38) is the number of rises per half-flight. The landing owns the final rise in each direction. All lengths are in metres. The 220 mm slab accommodates the last riser. The layout is deterministic across all render levels. Disabling the interior clears both openings and wall reservations.

Work scales with the number of partition endpoints times the number of convex perimeter edges. The parent provider owns bounds, parameter validation, facade and slab construction, appearance, level selection and asset budgets. This helper offers no operational lift or actor traversal guarantee.

Run `npx vitest run tests/unit/apartment-interior.test.ts` from the repository root. The [independent checks](../../../../tests/unit/apartment-interior.test.ts) use mirrored cores in the minimum rectangle and a larger chamfered perimeter with reverse winding. They check actual shell contact, room counts, opening allowances and the absence of shaft cuts where the interior is disabled.
