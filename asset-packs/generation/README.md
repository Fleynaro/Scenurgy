# Vector World asset pack

This pack implements Scenurgy’s world generator from
[versioned vector maps](../../docs/VECTOR_WORLD_GENERATION_PLAN.md).
It reuses native asset providers, but generating a preview does not grant
authority to write a saved World.

The cold `@scenurgy/generation-pack/authoring` API validates a versioned
vector document without loading geometry providers. Coordinates are metres
rounded to the nearest millimetre; area and line topology is checked with
exact integer predicates. Pages are 128 m half-open squares, including
negative coordinates. Unknown kinds, extra fields and irreconcilable
instructions fail with source-attributed issues instead of silently
dropping demands. Density and style axes preserve the difference between
an unset value and zero. The same cold API is used by the visual editor before starting geometry workers.

Run the [focused authoring checks](../../tests/unit/vector-authoring.test.ts)
with `npx vitest run tests/unit/vector-authoring.test.ts`. See the
[editor guide and native Babylon screenshots](../../apps/client/generation/README.md)
for the actual preview path. Desktop Chromium captures are not a mobile benchmark.

The execution entry, `@scenurgy/generation-pack`, can generate actual
terrain, water, fitted native caves, planted cover, native streets and
buildings, furnished interiors, and exact placements. Open a single
`openVectorGeneration(map)` for multiple signed page jobs per revision.
Its `page({ page, lod }, signal)` result is observer-only. Callers that
transfer geometry must snapshot buffers first if a resolver may reuse them.
`./providers` exposes the [native class catalog](resolver/README.md).
The public path also accepts a separate trusted provider catalog for
substitution tests; unknown or pinned impossible stock is diagnosed.
The [urban](urban/README.md), [terrain](terrain/README.md), and [interior](interiors/README.md) notes document their independent gates. Shape or asset combinations outside
the admitted vocabulary report source-attributed diagnostics.

A district drawn without a city derives a buildable region from that same
polygon. Districts wholly inside an authored city only refine its context.
A district crossing a different hard zoning boundary reports both sources
instead of building the same space twice.


### Surveyed road continuation

For a drawn road use **Road continuation** in the line inspector, at the
first vertex, last vertex, or both. The existing Line.continuation value
round-trips with the map. A road without this choice keeps normal routing;
rivers keep their independent existing choices and budget.

An optional road extension starts at the unchanged authored vertex and
continues in its outgoing direction. It must reach a nearby town's actual
motor network or a real receiving road, verifying both sections through
the native signed street planner. It adds no stub when it cannot fit. The
planner keeps signed pins, hard corridors, sensitive land and wet ground
clear, limits cut and fill, and uses a continuous native shoulder where
the countryside does not need two footways. No authored vertex is moved.

See the [native Editor road gates](../../tests/integration/vector/editor-road-continuation.test.ts)
for rotated strokes, modern Russian and US maps, medieval stock and a
blocked lake case. The road and river admission limits are independent.


### Native roads beyond the drawn world

A selected pair of seeded towns can share an additional complete road
across an intervening field or forest, not only on immediately adjacent
macro stations. This is part of default exterior generation even without
a drawn road. The signed pair has one address and one surveyed route,
reevaluated lazily in any requesting window. Finite candidate work and a
small revision-local cache replace any world-scale connectivity pass.

Normal neighbouring macro roads, signed land/roads and existing bridges
retain priority. The optional country route has a motor shoulder rather
than two urban footways, uses the applicable regional and era materials,
and only appears when it can clear the measured terrain and actually
attach to both receiving street graphs. It currently looks for dry,
modestly graded passes; it will not invent a bridge into a dam or lake.
No promise is made that all towns or all settlements share a single
continent-wide component.

The [default native tests](../../tests/integration/vector/rural-road-defaults.test.ts)
sample complete km-scale roadway meshes across signed native owners, on
modern US and medieval Russian maps and through a mixed-history scope.
Three owner packets are regenerated in reverse order.

## Exterior observer survey

For the default exterior catalog, use
`session.page({ page: { x: -2, z: 0 }, lod: 2, horizon: true }, signal)`
to plan a 256 m sector. Its lower corner must be an even signed page on
both axes. Use floor division for negative coordinates. Each covered
128 m page emits one survey batch including terrain, optional water and
optional skyline. The last positive-boundary sector may be truncated.
The sector shares the native absolute street graph, reservations, land
and recipe axes. Surface index runs carry occurrence IDs for foreground
deduplication. This is an approximate presentation projection, not an
alternative simulation or a placement proof. Never admit a survey as
native geometry for interaction, collision or persistence.

Use a separate `page({ page: centre, lod: 2, apron: 5 })` request for the
coarser outer relief (or `apron: 3` for Compact). Its unaligned centre is
the observer page, **not** the sector lower corner. The inner hole is the
corresponding populated square, so never mix these two radii or centres.
The result only provides terrain and optional water. See the
[editor policy](../../apps/client/generation/README.md#distant-survey).

A tapered facade keeps a single quad per side. If any facade in the batch
changes width, `courseWidth` supplies one float per vertex: the local width
divided by the width at ground level. Interpolate `u * courseWidth` and
`courseWidth` separately, then divide them in the fragment shader. Leave
`v` linear in elevation. Otherwise the diagonal of the trapezoid bends the
window columns, or the upper floors shrink vertically. Solid stock uses
unit widths; pages with no taper omit the channel entirely. See the
[measured course tests](../../tests/unit/vector-window-courses.test.ts).

In the ordinary house profile, `v=0` is the top of the native plinth.
Its solid strip starts below that datum; clip repeated glazing at floor
zero, including minified pixels that straddle the join. The old roof shape
starts above the same set of storeys and their foundation. This reuses the
existing facade UV and does not add a draw, floor, vertex attribute, or
material. It aligns row elevations, not the horizontal joinery of an
individual entrance or an interior contact. Other native facade profiles
keep their old grade-relative charts. At extreme minification the common
filter can also discard an old contribution from below floor zero on
those profiles; there is no physical storey there.

### Russian walk-up entrance cores

The default distant survey does not draw a window over the solid ground-floor
stair cores of automatically planned Russian Khrushchyovka fronts. The regional
recipe checks the native doorway axes before reducing them to an evenly spaced
course. A disjoint negative tag on the existing four front vertices carries
the section count, the original window periods and the core width. Packing
rounds inward. The renderer subtracts only the overlap of those real solid
cores with the existing ground-storey glazing. It adds no door drawing,
surface, texture, draw or vertex channel, and does not move neighboring
windows or change the upper storeys.

The native aperture, porch, geometry LODs and physical materials stay
authoritative. Publication still displaces the whole distant occurrence
when the native owner arrives. The ordinary House atlas below is unrelated
and retains its opt-in tag range. The [no-env entrance gate](../../tests/integration/vector/russian-panel-horizon-entry.test.ts)
covers the signed River town house and a rotated brick panel court, the
unchanged ordinary House scope, transport validation and draw footprint.
In the matched River town Horizon/Standard view the two incorrect façade
marks disappeared without changing the 419,442-byte survey packet or
changing the sampled adjacent and upper pane pixels.

### Local street apertures

Ordinary Near/Mid pages may enrich the primary Russian Brezhnevka frontage
after the canonical Far building has passed lot reservation, orientation
and terrain fit. The [late street lease](core/street-fronts.ts) preserves the
exact native bounds and old parameters, admits only the existing low-storey
window cuts, and has bounded per-page template work. The native worker
provides the existing exact wire budget, including sky, metadata and its
colour-channel flags. Added wire cost is capped at 48 KiB per page; a denied
variant reuses the already built original page without another placement
or projection. Callers without a wire admission stay on canonical stock.
Set `openVectorGeneration(map, { brezhnevkaStreetRelief: false })`
for the canonical baseline. Far, cropped off-window owners, surveys, exact
authored pins and other providers are unchanged. See the
[lay-out and packet regression](../../tests/integration/vector/russian-brezhnevka-world-front.test.ts).

### Experimental distant entrance rows (opt-in)

The native House façade exposes a shared clear-run survey before geometry.
A caller may pass `{ horizonEntries: true }` to `openVectorGeneration` to
include two optional doorway/balcony rows on straight House fronts only.
Normal editor jobs keep their legacy packet and shaders. This does not
change distance selection, map serialization, native asset poses or the
draw topology. The renderer separately opts in for the current WebGL scene.

A signed Horizon owner keeps up to 64 frontages, one linear RGBA8 record
of nine texels each. The header stores the version, two row modes and old
page-local repeat count; each row stores doorway span, two free runs, and
two pairs of count/width bytes. Modes are missing, exact, or guard-only.
A negative index in the existing course-width stream is legal only on
its untapered front. Legacy restores the old width of one and unchanged
UVs; malformed records are rejected at packet admission, not sampled.
Top-level scene caps include retained plus staging atlases. See the
[renderer documentation](../../apps/client/generation/README.md) and
[CPU contract tests](../../tests/unit/horizon-entry-atlas.test.ts).

### Medieval trade fronts

Use `context: { era: "medieval", tradition: "timber-merchant" }` with
an inhabited area and ordinary roads. [Trade frontages](urban/README.md#timber-streets)
occupy dry, level approaches; they do not start a historical town from an
isolated appearance setting. [Stock eligibility](resolver/README.md#period-restrictions)
is independent of architectural style. [Examples and limits](../../docs/MEDIEVAL_SETTLEMENTS_HANDOFF.md).


### Compact lower walk-up guards

`core/street-guards.ts` runs only after the signed foreground and its prior
Brezhnevka recess lease are accepted. It considers at most four native private
primary walk-ups that actually have lower open posts. One candidate can append
one steel draw at most (672 triangles, 40 KiB of new backing), without replacing
or repacking any previously admitted mesh, texture or soil alias. The existing
worker checks the actual outgoing packet including sky and channel flags against
the same absolute limit and 48 KiB allowance, both from the already accepted
presentation and the original canonical page. A failed gate returns the already
accepted presentation exactly; the rail cannot evict an accepted recess.
Cropped/offscreen owners, Far, authored pins and nonregional material stay stock.
`khrushchyovkaStreetGuards: false` on the in-process page session provides an
offline A/B control and is not part of authored-map data.
The [rail construction](../russia/khrushchyovka/README.md) includes actual steel,
unchanged entries and geometry/transport regressions.

### Bounded river continuation

The optional editor [river continuation](../../apps/client/generation/README.md#continue-a-drawn-river)
passes a single direction flag on an exterior river. [Source completion](core/river-continuation.ts)
compiles it once, after authored road completion and before native terrain
or reservations. The generated tails have their own spatial index and do
not suppress previously inferred macro water. The construction uses the
seed, signed source geometry, real swept clearance and the existing sediment,
water, optics and terrain mesh path. The default has no new source or output.


### Outlets from an authored town without a road

A modern, roadless town drawn in the Editor can earn one public country
outlet. The survey chooses an existing motor junction or terminal with
room for a new approaching leg on the town's facing side. It looks for a
real nearby seeded settlement and its receiving streets. Neither end is
given a nominal point just because it is inside a polygon. A native
network check certifies both ends; dry width, grading, explicitly zoned
lots, reserved uses and any roads given by the Editor remain prior constraints. A hill, lake,
unavailable exit or lack of a safe independent destination still means
no road.

Only the supported, bounded small-town approach is surveyed. For a large
receiver, just the facing neighbourhood is inspected. Existing macro
town pairs and explicit continuations keep their policy and coordinates.
This optional road cannot replace an existing town approach, and a
conflicting optional outlet yields in stable source order. It is resolved
lazily in signed world space, not added to the authored export.

[Native controls](../../tests/integration/vector/authored-town-exits.test.ts)
cover two differently placed Russian towns and a US non-connection,
including retained endpoints, receiving pavement, reverse owner order,
and rejection of a lake through the proposed course.
