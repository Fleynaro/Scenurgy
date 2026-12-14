# Settlement planning kernels

## Module map

- [Standalone stock in Models](builders/site/README.md#operating-the-stock-in-models): operate the tent leaves, draw the well bucket, switch the lantern and adjust the skiff rig. Includes HD browser captures.

- [Optional named bridge authority](specialists/site/README.md#distinct-bridges-on-one-river): resolves separate crossing territories and entrance pairs on one watercourse. The stock deployment is not changed.

- [Semantic vocabulary and rules](semantics/README.md): Defines what access obligations follow from typed membership and observations; neither searches for nor constructs a physical solution.

- [Shared prism geometry](geometry/README.md): Provides the exact lower-level prism emitter, surfaced streams and independent closed-topology readback shared by several settlement builders. No one named fixture owns or changes its rules.
- [Transport building kernels](infrastructure/README.md): Builds or plans surveyed straight ground approaches and level paving. This scope does not supply a full street network, driver or town layout.
- [Parcel and frontage evidence](parcels/README.md): Checks a surveyed closed ground footprint, setback and actual access interface while preserving explicit obstacles. Publication and ownership belong to World composition.

[Parcel frontage binding](parcels/parcel-approach.md) verifies the full-width join of an actual surveyed ground strip to one measured entrance before publication.

[Straight hall stair](hall-stair/README.md) emits and measures a real 16-rise concave flight and landing; neither its renderer nor its collider substitutes a ramp.

[Stage 1 bounded transport planning](../../docs/STAGE_1_WORLD_GENERATOR_PLAN.md) · [Public API](index.ts) · [Independent tests](../../tests/integration/settlement/ground-approach.test.ts)

[Surveyed parcel siting](parcels/parcel.md) verifies a closed, ground-supported rectangle and its frontage port against a complete water/manual exclusion survey. The [parcel API](parcels/parcel-site.ts) measures full-footprint relief and exact Euclidean setback; a site is not yet a house or road.

[Level paving](infrastructure/level-pavement.ts) materializes one already surveyed axis-aligned dry rectangle, not a route
planner. The caller supplies signed integer millimetres in a local frame, the actual ground-contact level and positive thickness.
A bounded, exactly representable placement yields a solid stone strip with six read-back faces in _both_ independent streams;
unsupported or inexact dimensions return no geometry. It neither chooses terrain nor grants occupancy. See the
[pavement corruption fixtures](../../tests/integration/settlement/level-pavement.test.ts).

[Ground approach planning](infrastructure/ground-approach.ts) finds a shortest certified centreline on one finite cardinal lattice in one frame. The survey specifies millimetre stations, a shared interval, linear elevation along each edge and a pin including the protected-area snapshot. Centreline travel is equally priced by horizontal length; the first and final segment headings are hard. Actual rise and fall must fit the grade ceiling. Full-width square-capped segments must not even touch a protected rectangle. There is no smoothing, widening, excavation or hidden bridge.

A known route wins over shorter speculative routes. A missing height only yields `Unknown` if an optimistic route exists but no fully known route does. Even an optimistic route need not be constructible. `NoGridRoute` rules out paths in this discrete graph, **not** continuous world-space routes or other modes. Search shares one expansion quota across both passes; all validation and temporary storage have independent hard bounds. One optional OpenTelemetry observation records the terminal classification and expansion count, never a span per station.

This is an early T08 feasibility kernel, not a registered road builder. It does not join separate vertical levels, plan junctions or bridges, certify cross-slope/physical support, mutate reservations, materialize a road, or imply character traversal readiness.

The [gable cottage builder](cottage/README.md) constructs a pinned single-storey shell with real open door and window volumes. Its checker reads the final render and collision solids independently; outdoor support and native body activation are separate responsibilities.

[Two-storey hall shell](hall-shell/README.md) builds and independently checks two levels, a cut-through stairwell, a west entrance and a separate ground-level storage bay in both render and contact geometry. It supplies the structure, not a stair or a traversal receipt.

[Straight crossing deck](crossing-deck/README.md) builds the timber deck, guardrails, bracing and masonry end seats of one 28 m level crossing. Its verifier measures both actual surface streams; a separate site survey and a route witness must establish that this bridge reaches two suitable banks.

[Surveyed site construction](site/README.md) couples terrain, permitted stock placement, frontage, reservations and transport over one bounded cell survey.

## Builder gallery

The pack's [optional viewer module](gallery.ts) exposes 18 individual [site stock forms](builders/site/gallery.ts), the [surveyed site](site/gallery.ts), [pavement](infrastructure/gallery.ts) and four fixed construction editions. Open a stock entry to rebuild its footprint, fabrication period, finish, seed or detail where the selected form supports them. A site preset runs the bounded terrain and placement solver before constructing the survey. Its inputs and examples belong to the viewer.

The [cottage](cottage/gallery.ts), [hall](hall-shell/gallery.ts), [stair](hall-stair/gallery.ts) and [crossing](crossing-deck/gallery.ts) entries can show the complete edition, one material group or its welded contact mesh. Site previews retain the original metre coordinates, part attribution and linear vertex colours. The [gallery tests](../../tests/unit/settlement-gallery.test.ts) construct every example and compare emitted stock facets with the production survey output.

[Registration](manifest.ts) exposes lazy contributions to the [installed pack registry](../../packages/generation/planning/README.md). [Specialists](specialists/README.md) translate admitted obligations and independently check evidence. [Builders](builders/README.md) own physical outputs. [Inspection](inspection.ts) exposes declarations for a verified edition.

[Road structures](transport/README.md) build measured-level and inclined native deck stock.
