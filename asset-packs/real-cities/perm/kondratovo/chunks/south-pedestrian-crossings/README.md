# Reviewed public crossings: Sadovoe Koltso, Kamskaya and Centralnaya

These local geometry/appearance builders do not move city source features,
route traffic, revise elevation data, or model private institutional access.
The fallible photographic measurements and the immutable geographic records
are separate. No copied imagery, people or vehicles are included.

| Source crossing and road | Single gameplay cell | Dated public evidence |
| --- | --- | --- |
| 13216027, road 11852634 | x2-z-4 | September 2025: seven white bars plus independent two-row checker paint. The checker is not a surveyed bump or a collision change. |
| 17391250, road 11852634 | x3-z-4 | September 2025 reciprocal road views: seven white bars and a distinct western checker 22 m away. The foreground pole is aligned to the mapped planted island. The documented alternating August 2023 state is retained as evidence only. |
| 4939183, road 13565979 | x4-z-2 | September 2025 near and reverse photos: brighter alternating paint crossing the broader Kamskaya road. The count at a partially obstructed end is estimated. |
| 13248060, road 3495707 | x3-z-2 | September 2025 views approaching from opposite streets: long, heavily eroded paint spanning the fan-shaped Centralnaya approach. Only a geometrically matched pole is reproduced. |

The dates refer to the source witnesses, not present-day regulation or paint.
The original crosswalk axes do not establish stripe width or whether a pole
bears two plates. Measured stripe orientation spans the archived end points;
the physical paint can have a distinct centre or length. Matched poles use
the single shared real-cities crossing sign builder. Short curb fragments
follow corroborated mapped green edges without blocking the pedestrian route.
There is no additional geometry at 9072552: the views do not establish it.

The central two markings exceed the original compact class-render profiles.
[compile-aprons.py](compile-aprons.py) fits two tapered road-edge profiles on
the exact source centrelines, subtracting the archive renderer's own bevelled
ribbons, mapped sidewalks, green areas, parking and the sibling complement.
The retained triangles are passive supported pavement at the same elevation
and stock appearance, not a blanket asphalt overlay or regenerated road.
Earthworks, functional traffic signals and surveyed slopes are outside the
scope of these visual wings. The measured profile offsets are approximate.

[owners.ts](owners.ts) is the tiny static catalogue consumed even by cells
that contain only a clipped axis fragment. Only the listed owner actually
draws the reviewed paint, apron, curb or sign. The distant schematic layer
retains its independent axes. See the [area guide](../../area/README.md).

To check deterministic derived geometry (Python with Shapely 2.1) and test
source identity, exclusive ownership, supported paint, semantic ranges and LOD:

    python -B asset-packs/real-cities/perm/kondratovo/chunks/south-pedestrian-crossings/compile-aprons.py --check
    npx.cmd vitest run tests/unit/real-city-south-crossings.test.ts


## Approaches selected from the same September 2025 scene

[Kamskaya approach code](kamskaya-approaches.ts) uses the three stored
13565979 archive axis vertices as signed chainage and adds only offsets:
observed solid/dashed and paired white stripes, a short transverse stop
line, two near turn/straight paint shapes, and a separate farther straight
arrow. These are photographed passive markings, not a complete intersection
rule set. All paint remains on existing source or reviewed apron pavement.

Ordinary public footways use three distinct X-panel runs: the roadside lawn
edge, the commercial shop frontage and the Centralnaya apron. Each has
actual repeated posts, upper/lower horizontal stock and two metal diagonals.
Matching approaches end before the crossing rather than enclosing a site.
Short paired curb/footway shelves around two runs hold the guard physically
over the visible street surface on the same fixed plate. The visible
fragments do not assert a continuous fence or exact surveyed panel count.
The source/fitting receipts stay in [approach-evidence.ts](approach-evidence.ts).

All these details represent 15 September 2025. Nearby August 2023 viewpoints
do not independently resolve the same markings (their cameras primarily
show side drives or courtyards). No guessed historical continuation or
current-day claim is made. Cars, people, their movement, and archival
photographs are not part of the result.

The strip fragments and fittings have one 96 m game-cell owner based on
their midpoint. Static area and streamed mode share the same helper, so
no detail is duplicated in adjacent cells. Run
`npx.cmd vitest run tests/unit/real-city-kamskaya-approaches.test.ts tests/integration/real-cities-reviewed-crossing-ownership.test.ts`
to check real triangle support, no crossing intrusions, visible LOD budgets
and exactly matching full/stream geometry.

[Neighbouring Sadovoe Koltso corridor](../sadovoe-ring-corridor/README.md) supplies the independently reviewed walkway, side-drive mouth, street trees and fixtures across the same game owners.
