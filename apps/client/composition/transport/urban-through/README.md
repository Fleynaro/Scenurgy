# Through crossing above an occupied district outlet

The [opt-in edition](../../site/urban-overpass.edition.ts) accepts one
reviewed `routethrough:connect` after the first signed Site survey. A straight
local upper route connects **two pre-existing** paved ends over the original
street that serves a populated district. It is not two independent appends:
if either approach fails, no span, ramp, bearing or new entity is published.
The earlier ungrounded urban overpass and single-approach route are still
separate, exact readers. Standard receives no new operation.

## Authoring and custody

1. Open `urbanThroughSite()` and `urbanThroughGeneration()` with
   `urbanThroughCatalog`. Generate the settlement through ordinary
   `siteDraft` / `World.Generate` under that lock. The district must already
   have a real occupied block and a dry outlet.
2. Supply [the through demand](contract.ts) to `urbanThroughDraft` at
   revision 1. It takes the existing lower station (X,Z), lower axis
   (0 = X, 1 = Z), minimum lower width/headroom/half-reach, upper
   width/headroom, span/rise/slab depth in mm and a maximum grade for
   **each** approach (50–150 parts per thousand). The caller cannot supply
   endpoint poses, a builder ID, terrain edits or geometry.
3. [The receiver](index.ts) checks support and vertical clearance along
   the retained arm all the way to the signed outlet. It nominates the
   nearest inward-facing free paved end on each side. An intervening
   cross-street, bend, wet cell or exclusion is not a grant to skip ahead.
   One native Routes deck and both real bearing blocks are measured once
   per pass. [Each approach](../native-ground-link-geometry.ts) must join
   the matching deck cut and its own original Float32 rim without rounding.
   The indexed draw and solid streams must both satisfy bedding, outside
   clearance, exact grade and level contact. Opposing cut planes bound
   every indexed vertex of both wedges, the span and its bearings.
4. `reviewUrbanThrough` proposes the canonical command for the current
   snapshot only. Submit through the shared generation host. F11 reopens
   the occupied source, then atomically publishes one entity and one
   five-part route binding (`deck`, `bearing.first`, `bearing.last`,
   `grounded.first`, `grounded.last`). The old lower road and both
   stubs remain parts of the old terrain owner. `restoreUrbanThrough`
   re-admits the original request and repeats the measurements against
   the authenticated first survey; it cannot issue a replacement.

## Physical evidence and limits

![Measured profile of the restored through crossing over the original road](urban-through-51191.png)

The CPU section projects indexed vertices from the restored seed 51191 route
and from the retained pavement. The lower clearance detail is at 1:1 scale.
This is a geometry diagnostic, not a Babylon screenshot.

The [World tests](../../../../../tests/integration/spatial/urban-through-world.test.ts)
reopen both captured journals on child timelines. They retain the exact
plot, landing, contact and outlet page hashes, test near/far lanes, kerbs,
footways and landings on the original signed collectors, and use separate
Havok worlds for indexed draw and contact. At three lateral offsets they
check both approaches and deck, sweep the upper route in both directions,
then check the old road underneath and its full local run toward the outlet.

| Seed  | Lower axis | Apartments + shops | Original collector lane / footway (m) | Through width (m) | Horizontal rim-to-rim (m) | Ramp grades (‰) |
| ----- | ---------- | ------------------ | ------------------------------------- | ----------------- | ------------------------- | --------------- |
| 51191 | X          | 7 + 3              | 3.25 / 1.13                           | 3.00              | 94.554                    | 101.77 / 128.10 |
| 827   | Z          | 4 + 2              | 2.80 / 1.33                           | 2.50              | 89.301                    | 108.92 / 137.50 |

The bridge spans 16 m with a 4.50 m upper surface. Actual lower clearance
is 3.955 m, not 4 m: the retained pavement is 45 mm above the dry bed.
A 115‰ limit fits the first ramp but fails the second. An occupied second
approach, an empty district and missing native ground on only one approach
also fail independently.

This is one bounded, cardinal, constant-width through connection on a
flat dry local survey. The ramps are closed supported wedges, not elevated
traffic lanes with space beneath them. The unchanged exterior collectors
have sidewalks; the upper stock is a single continuous paved strip, not
a new pair of lanes or sidewalks. There are no turning movements, traffic,
remote edits, land reshaping or arbitrary interchange guarantees.

## Ask for the connection without naming a station

[reviewThroughEnvelope](discover.ts) is a bounded read-only Director
helper on this same edition, not a new operation or an authority source.
It takes the exact physical requirements above. Omit `station` and/or
`lowerAxis` to search along existing occupied public outlets. Supply
`spanMm` as an exact span or an inclusive pair; if omitted the existing
8–24 m stock in 2 m steps is eligible. Explicit station, orientation,
width, headroom, grade ceiling and other bounds always remain hard. Bad
or unrecognised fields fail rather than becoming default offers.

The scan starts at genuine signed road ports serving occupied blocks,
not names, preset coordinates, stroke order or the nearest empty tile.
It follows continuous level approaches and nominates opposed free ends.
Each candidate pair needs independently measured native and visible
pavement collars. Options are ranked by their steeper approach using
the original Float32 rims. Ties use shorter span, lower axis, X, Z.
The rank cannot waive a support, clearance, census or grade check.

There is one shared limit of eight nominated pairs and nine exact
reviews (optionally less), not a fresh allowance for every arm. An
overflow returns `BudgetExceeded`, never a claim that nothing can fit.
`NoVerifiedMatch` means no candidate passed the exact receiver. No
world write or hidden fallback happens in either case. A success returns
the selection and the already reviewed **exact** command. Submit only
that command via the normal host if approved. A stale source, later
head or inherited child cannot start a new discovery against the old
snapshot. Cold readback never re-ranks.

[Discovery tests](../../../../../tests/integration/spatial/urban-through-discovery.test.ts)
show that the first survey above, without a station or axis pin, accepts
a 12 m span after rejecting a 10 m span. A different Z-directed outlet
with four independent feeder strokes and two opposed pairs selects
`[12,14]` (108.92‰ on both ramps) over the earlier `[12,7]` (137.50‰).
With the latter station explicitly pinned, 145‰ works and 125‰ fails
even though the other pair would fit. Both successful cold worlds retain
their surveyed plots, landings and signed collector footways. The tests
read both new grades directly from the indexed draw and contact vertices.
