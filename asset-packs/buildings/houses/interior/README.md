# Unfurnished house interiors

[Residential builder](../README.md) · [Vector World design](../../../../docs/VECTOR_WORLD_GENERATION_PLAN.md) · [Construction contract](../../../../packages/asset-sdk/README.md) · [Visual targets](../../../../docs/images/README.md#4-building-shells-rooms-furniture-and-vertical-circulation)

The [interior pass](index.ts) appends stock and semantic groups to a job-local [Draft](../draft.ts). Its invariant is a continuous, supported route from the central threshold to every room and level. The shell supplies the ground floor and the [facade](../facade/README.md) supplies the entrance. Coordinates are right-handed metres with +Y up, +Z towards the street and the footprint centred on XZ. The floor at index i starts at plinth + i × storeyHeight. Layout is deterministic and independent of decoration seeds.

## Layout and controls

[Parameters](../parameters.ts) defines the accepted ranges and defaults. With `interior` enabled, reserve a clear central passage and any vertical opening **before** dividing the remaining space. [The plan](plan.ts) projects partition contacts and the stair reservation onto the exterior walls for window placement. The same intervals apply on every level of detail. Only LOD0 emits interior stock. With the switch off there are no partition stops or internal rooms.

- `roomsPerFloor` selects 1–6 enclosed rooms, default 4. A single room leaves the opposite wing open. For more rooms the solver divides the count in proportion to usable wing lengths, subtracts shared partitions and reserves at least 1.55 m of clear wall per room. `roomBias` in [−1, 1] redistributes spare depth towards the back or front. Zero gives equal depths within each wing.
- `hallWidth` is a minimum of 1.2–2 m, default 1.5 m. Allow 100 mm on each side of the wider entrance jambs and reserve casing projection outside the clear passage. Partitions are 90–180 mm thick, default 120 mm. Each 2.12 m tall rough passage has the requested clear `openingWidth` of 0.85–1.2 m, default 1 m, between actual jambs.
- `stairSide` mirrors the rear corner stair and room allocation. The default is right (+X). `stairFinish` applies wood, stone or tile to the steps and mid-landing, default wood. A one-storey house needs no shaft.

## Vertical connection and surfaces

The [switchback](stair.ts) has two 1.15 m lanes and a full-width mid-landing. For height H, each half has n = ceil(H / 0.38) rises of H / (2n) and n − 1 goings of 270 mm. Its landing owns the last rise. At H = 4 m the well takes 1.15 + 10 × 0.27 = 3.85 m in depth. Even at 9 m exterior depth, the 1.15 m lobby, two 180 mm dividers and both 240 mm exterior walls leave 3.16 m for two rooms beside the stair. Both structural deck and plaster lining split into two rectangles around the shaft. The highest ceiling closes the attic. A guard protects the unused top departure lane.

Stable paths identify storeys, rooms, flights, individual treads, rails, newels and landings. The passage walls, framing, stairs and slabs request solid contact. Skirting and the top guard cap are visual trim. Plaster, light soffits, flooring, timber joinery, painted panels and rail stock have distinct finish roles. The parent provider binds materials, optical response, collision and LOD metadata. This helper allocates no scene objects or persistent state. It does not implement furniture, operating doors, structural load certification, pathfinding, native physics activation or damage.

## Verification and cost

Run `npm exec vitest run tests/unit/house-interior.test.ts` at repository root. The [probe](../../../../tests/unit/house-interior.test.ts) independently sorts measured support elevations, checks continuous slab coverage above the ground datum and sweeps a 0.6 × 1.8 m profile through the actual stock. Its 100 variants include different room counts, heights, doorways and finishes. Separate tests mirror the shallowest eight-level envelope with the widest openings, compare deterministic rebuilds and inject a sealed shaft, absent tread and obstructed doorway. An initial deep inclined guard board projected into the turn. Two narrow rails now terminate within their end posts.

Work and storage scale linearly with storeys times rooms and rises per storey. In isolation the default interior uses 112 pieces, 15 groups, 95 solid boxes, 1,344 triangles and 72,576 vertex/index bytes. Eight 4 m levels with six rooms each in a 9 × 9 m shell use 710 pieces, 79 groups, 613 solid boxes, 8,520 triangles and 460,080 bytes. Both use seven finish batches with wood stairs. These are interior-only CPU buffer measurements. They exclude provider metadata and runtime costs.

For close inspection of the default near mesh at seed 41017, look from (0, 1.90, 4.68) towards (0, 1.55, 0), from (4.17, 1.66, −0.48) towards (4.24, 1.47, −3.2), and from (4.1, 3.5, −4.54) towards (4.6, 2.89, −1.21). The corridor, first flight and turn were inspected in Chromium WebGL2 with diagnostic colours and a 1.25 radian vertical field of view. The parent provider owns whole-building visual and material review.

**What if the footprint or supply changes?** A one-room bungalow and mirrored eight-level block use the same local construction. Blocking an opening still fails the sweep. A compatible supplier would register separately through the SDK. No scene dispatch or role inference lives in this helper. The shared plan assumes a rectangular shell and repeated room count on all storeys.

[Independent flights](flight.ts) fit a measured well between any two level
datums in one survey. The [architecture entry](../../architecture.ts)
exports this operation to the [regional pack](../../../russia/interiors/README.md).
The shaft width is shared by the two flights. Subtract the opening before
installing horizontal decks. Use timber for period rooms and mineral treads
for public buildings. [Route tests](../../../../tests/integration/vector/building-walk.test.ts)
check the complete turn and the arrival on the upper floor at all tiers.

[Period rooms](period.ts) use a chart looking inwards from the door with
positive lateral coordinates towards the chosen entry side. A 2 m stair
well uses a common plan and variable first rise. Private chambers along a
passage need 1.69 m of depth across the plan. Narrower floors use a cross
partition and connecting doorway. The [hill house](../../masonry-town/README.md#occupied-house)
owns the arch, the window stations and the stepped grade. Its closed survey
does not construct any of this stock.
