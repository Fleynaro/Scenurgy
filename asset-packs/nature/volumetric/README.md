# Subtractive rock volumes and physical terrain entrances

[Nature pack](../README.md) · [Spatial layout](../../../docs/SPATIAL_LAYOUT_PLAN.md) · [T09 / G09](../../../docs/STAGE_1_WORLD_GENERATOR_PLAN.md#8-verification-fixtures-and-oracles)

![Exterior of the terraced subtraction example](subtractive-volume.jpg)

Gallery `/models.html?model=nature%2Fsubtractive-volume`, first preset, perspective, Day light, grid off. Chromium/SwiftShader **Save PNG**, centre crop to JPEG (1,856 triangles). This view shows the outside, not evidence of tunnel clearance.

This is **geometry**, not a semantic rule, path planner, scene-specific builder, or prefab cave. One owner composes the exterior substrate and interior voids into one solid. Removing material from a cliff therefore removes its actual render and contact surfaces. Changing a named location or a set of authored constraints does not require a new algorithm. Nothing here authorizes edits, chooses a habitat, mutates the World, or declares G09 complete.

## Contract

- [Volume, profile and limits](contract.ts). Supply a durable frame, a separately pinned authoritative source digest, an origin in signed frame millimetres, **one cell scale** (125, 250, 500, 1000 or 2000 mm), and dimensions in lattice cells. Dimensions are at most 32 on each axis and 8,192 cells overall. Origin coordinates must be multiples of 125 mm and the whole site must lie within ±128 m on each frame axis for exact Float32 readback. The input is a finite complete local solid field, **not** an unbounded terrain height texture. Each (X,Z) substrate column supplies its initial count of occupied Y cells; unknown is not air.
- Subtract the union of at most 32 total void/protection half-open 3-D cell boxes. No overwrite priority: overlapping voids commute, but an intersecting protection makes this exact assignment ineligible, and an incomplete protection survey is unknown. Field samples, openings, protected roofs or retained foundations are data. Other producers may propose them; this pack never scans or edits neighboring cells. The origin addresses native support and visible geometry alike.
- A `TerrainPortal` asks for one cardinal gate plane, travel direction, exterior/interior lengths, floor plane, transverse cell start, width and headroom in cells. These are explicit constraints, not a portal ID or self-declared adjacency. The complete positive rectangle must fit, including both jambs. No route is inferred for a different actor, arbitrary rotated or curvilinear tunnel, ramp or ladder.

## Materialization and independent evidence

1. [SubtractiveVolumeBuilder](builder.ts) is a stateless CPU class. It emits exactly one outward quad per **exposed** cell face of the post-cut field, including the external top, cliff mouth, underside of the cover and occupied floor. No triangles between adjacent solid cells; no giant collider hull filling the opening. Exterior border faces close this _finite_ domain; do not stream neighboring tiles by leaving those closed faces in place. Render normals are hard per face on one stable rock slot with metre-scale triplanar coordinates. Contact vertices are welded independently and use the opposite valid face diagonal. There is no GPU, World or common mutable builder state. The material slot is a binding, not a finished PBR rock look.
2. [Readback](readback.ts) measures each actual stream separately. Decode frame metres without snapping, validate unit square winding and complementary triangle coverage, reject duplicates, bad shading normals, unused vertices and off-grid surfaces. Integrate signed crossings along every X row to **recover the enclosed solid**, then check every reconstructed boundary on _all three_ axes. The result must also agree with the independently supplied current materialization grant. A sealed collider cannot borrow an open visible mouth.
3. [Portal verification](portal.ts) reads the recovered volume. Every transverse cell over the requested walking sweep needs continuous native ground below and empty body space above. The exterior approach must see sky, the interior must have actual solid cover, and both jambs and the lintel must surround an open face at the same gate with no step. Report world-space floor, gate plane, width, headroom, length and minimum solid thickness above the interior. An upper void can reduce cover without deleting the separating solid. These facts are bounded to the submitted geometry; no other object, slope, actor, dynamic fluid or destination is silently attested.
   The optional [measured walk](portal.ts) exposes its two supported frame-millimetre endpoints.
   Another provider can try a [physical join](../../../packages/generation/spatial/routes/README.md)
   at one end, but still needs a common grant and independent floor/clearance proof in both streams.
4. Bounds are checked before allocating. Surface work is capped at 4,096 quads (or a lower caller budget) and 32 boxes. Memory and work depend on the bounded local cells, box intersections and exposed surface, not world area. Optional cancellation throws; optional low-cardinality OpenTelemetry callbacks classify build and verification without logging geometry or creating authority. `Built` does not imply `Verified`; `Rejected` excludes only this assignment, while unknown inputs and budget exhaustion do not prove infeasibility.

## A continuous void boundary

[traceVoidBoundary](implicit.ts) is a separate **numerical primitive** for
[bounded scalar fields](../../../docs/STAGE_1_WORLD_GENERATOR_PLAN.md#dungeons-caves-and-terrain-openings).
It does not replace the voxel grant, admit a site, allocate identities,
install materials or supply contacts. The caller owns the field, grant,
feature attribution and LOD. A closed output does **not** establish
routing, safe cover or protection of an adjacent slab.

Supply a finite local metre box (±128 m), positive cell counts, origin and
axis spacings in eighths of a metre (0.125–4 m spacings), and a pure signed
density function. Negative means air. Union of voids uses the minimum.
The function runs locally, never as executable code from a wire packet.
A sample can be null; non-finite values and magnitudes over one million
are also unknown. Every crop needs a one-point halo on each side, even
outside the active box. Use the same lattice phase, spacing and field for
neighbours. Missing halo is not permission to cap an opening with rock.

[Extraction](tetrahedra.ts) uses all six monotone tetrahedra about the
minimum-to-maximum diagonal. A lattice edge is addressed by its lower
endpoint and one of seven increasing directions. The crossing is stored
once; each adjacent tetrahedron uses the same index. A zero sample counts
as rock. Quantize the linear fraction in 1/512 steps and keep it strictly
inside the edge, displacing a tied crossing **towards air** by one step.
This avoids zero-area faces even at a lattice-aligned floor, with at most
one such step of edge displacement. This is **not** a bound on continuous
field error: geometry narrower than a cell may disappear. The positions
are binary-exact in Float32 throughout the admitted frame. A face points
from rock to air; the shading normals come from interpolated halo
differences, falling back to the directed edge at a singularity.

Budgets: 96 cells per axis, 65,536 in total, 120,000 samples including
halo and up to 32,768 triangles / 65,535 vertices. A caller can reduce the
face cap. Raw scratch is bounded by 22 bytes per lattice sample, 24 per
allocated vertex and 6 per allocated triangle, plus constant-size work
arrays. The result owns only the populated prefixes copied into exact,
independently transferable buffers. Empty space or solid rock can both
produce zero faces. Bad input, unavailable samples and exhaustion return
different outcomes; an abort throws and never returns part of a contour.
Volume diagnostics use the existing build operation, with no sample data.

Run `npm exec -- vitest run tests/integration/nature/void-boundary.test.ts`.
[Checks](../../../tests/integration/nature/void-boundary.test.ts) include
all 256 corner signs, subnormal ties, an oblique plane, a saddle and an
offset spherical cavity. The sphere is split along each of three axes:
an independent half-edge census requires opposite cut directions,
bit-identical positions and matching gradients. The tests also remove halo
data, exhaust the exact face budget, abort during sampling and rebuild
after transfer. These are geometry tests, not a release claim for a cave,
a collider, flight or a phone.

## Reproduce and scope

Run `npm exec -- vitest run tests/integration/nature/terrain-portal.test.ts`. The [native and adversarial fixtures](../../../tests/integration/nature/terrain-portal.test.ts) cover all four cardinal directions, alternative openings, stacked spaces with a real intervening slab, cap-only contact corruption, damaged floors/rims, stale grants and protected ground. Havok sweeps one upright capsule **continuously** from outdoors into the same coordinate system and back, then blocks the identical start and route on the sealed geometry. [Browser inspection](../../../tests/browser/terrain-portal.spec.ts) uploads the real pack mesh and checks the back wall and roof by triangle pick; capture the four sides, exterior, mouth and interior using `npm run test:browser -- --grep "real subtractive terrain mouth"`. Inspection lighting is deliberately neutral, not a production material baseline.

This first strict voxel edition supplies a reusable hollow-solid and opening contract. It does **not** yet supply a naturalistic smooth cave surface, multi-LOD tile ring, global tunnel routing, full dungeon topology or a guaranteed stair connecting stacked spaces. Public semantic registration/selection, authorizing a terrain change at F11, runtime streaming/replay and the full P07/P10 fixtures are separate release work.

[Room and passage topology](topology/README.md) measures the supported graph of a closed, flat section from both actual streams using the shared [boundary readback](boundary.ts). It detects independent room cycles and physically hidden bypasses; it does not turn an exterior mouth certificate into a whole-level route proof.

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Subtractive rock · Rock arch**

![Subtractive rock, Rock arch, rendered in the asset inspector](../previews/hd/subtractive-volume.jpg)
