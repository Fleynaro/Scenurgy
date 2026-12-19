# Apartment circulation

[Apartment buildings](../README.md) · [Vector World design](../../../../docs/VECTOR_WORLD_GENERATION_PLAN.md) · [Construction contract](../../../../packages/asset-sdk/README.md) · [Visual targets](../../../../docs/images/README.md#4-building-shells-rooms-furniture-and-vertical-circulation)

[The floor planner](plan.ts) runs once per storey in the wing frame, before cutting horizontal slabs or placing windows. Coordinates use right-handed metres with +Y up and the public entrance on +Z. Storey zero stands at Y = 0. Wall centrelines terminate on the convex inner perimeter. Its common inscribed 17 × 13 m rectangle keeps the stair and elevator in the same position through setbacks. Invalid partition spans fail explicitly. No scene objects, global caches, furniture or runtime controls are allocated here.

## Geometry and ownership

The shared cross lobby connects the front entrance hall with the corridor between the two wells. Each side contains one full-depth flat or two corner flats. A private hall inside each apartment gives every room an independent opening. When there are three apartments the two smaller ones share the side opposite the stair. Flipping the stair mirrors the layout. Positive room bias transfers spare length towards the front room, with at least 1.5 m of wall reserved for each doorway. On a curved facade the shortest of three longitudinal chords limits the opening positions. The walls themselves continue to the actual shell. Their intersections also supply the window exclusion points.

Only floors above ground have shaft holes. Both wells are omitted on a single storey. The optional 2.1 m square elevator shaft faces the lobby. A double flight of width W occupies 2W across the floor and W + 0.27(n − 1) along Z, where n = ceil(storeyHeight / 0.38) is the number of rises per half-flight. The landing owns the final rise in each direction. All lengths are in metres. The 220 mm slab accommodates the last riser. The layout is deterministic across all render levels. Disabling the interior clears both openings and wall reservations.

Work scales with the number of partition endpoints times the number of convex perimeter edges. The parent provider owns bounds, parameter validation, facade and slab construction, appearance, level selection and asset budgets. This helper offers no operational lift or actor traversal guarantee.

Run `npx vitest run tests/unit/apartment-interior.test.ts` from the repository root. The [independent checks](../../../../tests/unit/apartment-interior.test.ts) use mirrored cores in the minimum rectangle and a larger chamfered perimeter with reverse winding. They check actual shell contact, room counts, opening allowances and the absence of shaft cuts where the interior is disabled.

## Occupied geometry

[The interior pass](index.ts) consumes the reservation in Near detail only. [Partitions](partitions.ts) use solid piers, jambs and lintels around 2.12 m high openings. Adjacent doors share a pier. Each centre line seats 10 mm into the shell. At an oblique junction the stock projects by at most 91 mm along an exterior normal, within the minimum wall thickness. The 14 mm casing projection is outside the requested public corridor width. A keyed seed chooses trim per apartment while preserving every passage.

[The vertical core](core.ts) uses the actual slab cut lines. Each switchback has two flights with individual treads, posts and inclined handrails, a full-depth half landing, a screen under the first return and a guard across the unused top lane. Two closed metal doors, a seal and a pair of continuous guides identify the optional lift landing on each floor. The central shaft remains empty. There is no car or lift action. Only the stairs supply a static route.

Each storey owns its interior. The corridor contains a lobby with a staircase and optional elevator shaft. Each apartment contains a hallway and separately addressable rooms. Individual walls, jambs, lintels, stair treads, posts, guides and leaves have their own surface keys. The parent builder resolves the finish roles, optical slots and fracture policy, and transforms stock and contacts together. Detailed contact remains part of the building's physical recipe at lower visual levels.

## Reuse within Buildings

The [commercial planner](../../commercial/interior/README.md) can supply its own floor reservations to the same stair, lift, partition and [slab](../slab.ts) functions. These helpers read only the dimensions and finishes each operation needs. The calling planner supplies the outer wall of each well and leaves the +Z side open to the lobby. Slab apertures must occupy disjoint X intervals. The cardinal ray intersection in [plan.ts](plan.ts) also accepts other convex shells. These are internal pack operations. The apartment recipe, call order and public provider remain unchanged.

## Measured checks

The test sweeps a 0.6 × 1.8 m profile against emitted stock and the [production slab](../slab.ts) contact strips. It measures support area under each horizontal route, full doorway width, headroom above both runs and their turn, and a continuous clear column inside the lift shaft. A 100-case dimension matrix and a spiralling oval exercise different layouts. Negative controls block a door, a landing and the shaft, then remove a tread or a floor. The test caught a narrow corridor where casing projected into a full-depth flat's public approach. Reserving the casing width corrected that case.

These are isolated Near measurements at seed 71. They count only interior stock, with eight finish batches in each case. CPU bytes include positions, normals and indices. Slabs, facades, SDK metadata and GPU cost are separate.

| Recipe                                                               | Boxes | Groups | Solid contacts | Triangles | CPU bytes |
| -------------------------------------------------------------------- | ----: | -----: | -------------: | --------: | --------: |
| Default five floors                                                  |   566 |    113 |            561 |     6,792 |   366,768 |
| Seven 4 m floors, four three-room flats per floor and maximum widths | 1,006 |    187 |            999 |    12,072 |   651,888 |

[Close-up views](circulation.jpg) use the first two levels and slabs of the default recipe, the same seed, diagnostic colours and a 1.14 radian vertical field of view in Chromium WebGL2. The shell and upper levels are omitted to isolate these parts. Read left to right from the top. The cameras show the entrance approach, first flight, return and closed elevator beside an open apartment.

![Corridor, stairs and lift in the occupied Near geometry](circulation.jpg)

| Eye in wing metres  | Target in wing metres |
| ------------------- | --------------------- |
| (0, 1.55, 2.35)     | (0, 1.25, −2.1)       |
| (−1.62, 1.53, 0.52) | (−1.65, 1.65, −2.15)  |
| (−1.65, 2.95, −4.2) | (−2.95, 3.4, −1.3)    |
| (1.94, 1.50, 0.86)  | (2.85, 1.24, −1.25)   |

**What if the envelope or supply changes?** A rectilinear walk-up without a lift and an asymmetrical oval with three flats share the same reservations and construction helpers. A blocked doorway fails the sweep regardless of labels. A different builder registers through the parent pack and needs its own physical evidence. The geometry assumes a convex storey around a common inscribed rectangle. It makes no general claim about concave shells, actor control, building code compliance or measured mobile performance.

## Closed resident plates

[Tile projection](tiles.ts) consumes the already split convex caps from
[the shared slab planner](../slab.ts) after placement. For each adjacent pair
of sorted Z ordinates, edge lines are affine. Their common width gives an
inscribed six-face prism. Separate triangular cheeks restore the exact outer
contour without projecting a rectangular obstruction into a stair well.
The normal target for unsupported edge depth is 0.18 m, capped at 64 stations
per band. Very shallow oblique tips can exceed it. Unsupported cheeks remain
visual sheet stock. Already boxed floors retain their original semantics.
The function operates on the disposable local draft only, with a 64k shape
guard and no residency or scene ownership. Legacy recipes and preview paths
do not change by importing the helper. [Area and clearance probes](../../../../tests/unit/building-deck.test.ts)
exercise 36 shifted and skew outlines using `npx vitest run tests/unit/building-deck.test.ts`.
