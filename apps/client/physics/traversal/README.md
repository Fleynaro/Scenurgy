# Grounded traversal in a static frame

[Parent: native physics adapters](../README.md) · [Physics contract](../../../../docs/PHYSICS_PLAN.md) · [Native acceptance cases](../../../../tests/integration/physics/grounded-traversal.test.ts tests/integration/physics/grounded-seams.test.ts)

[The controller](index.ts) consumes normalized X/Z movement in fixed host ticks. It owns **one native query capsule**, not a simulated dynamic body. The host supplies already activated, independently checked solid bodies, ownership attribution and a complete local coverage certificate for its current right-handed metre frame. A reconstructed World mesh, render bounds or a saved pose alone is not this certificate. No DOM input, clock, renderer, collider activation, checkpoint persistence or World writes live here.

## Acquire, move, restore

Choose an actor [profile](support.ts), call `createGroundedTraversal(scene, currentDomain, profile, observation?)`, then:

1. `reset(stamp, proposedCentre)` places the actor over actual nearby upward support. The proposed centre must be at or slightly above standing height: for a level floor at zero, height 1.8 m and skin 0.02 m, `[x, 1.0, z]` can settle to `[x, 0.92, z]`. The complete downward adjustment must be clear. A request to pop out of a floor or snap from another storey fails.
2. `step(stamp, [axisX, axisZ])` consumes exactly one bounded input tick. Use the host’s fixed update/input policy, **not** an unbounded elapsed-time multiplier. A diagonal does not move faster. Only `Moved` means an advance; `Idle` means no input rather than renewed readiness. A rejected substep retains the last accepted pose unchanged.
3. `snapshot()` returns the last immutable pose, not proof it is still resident. After binding the matching World/checkpoint to a new native domain, call `restore(newStamp, oldPose)`: the frame must match and both support and clearance are checked anew. A changed epoch cannot reuse a previous walking lease by calling `step` alone. The host must separately authenticate save lineage, World and catalog.
4. `dispose()` releases the native shape exactly once, before the scene or plugin is retired. A supplied OpenTelemetry observation records a bounded summary of completed moves, blocked attempts and incomplete attempts. No spans or per-coordinate logs are created on each tick.

## What a step verifies

The [native floor query](../physical-ray.ts) finds attributed support under the current centre, midpoint and destination. Its normal and the measured height transition must fit the configured rise/run. On a plane with unit normal Y component `n.y`, an upright lower spherical cap stands `r * (1 / n.y - 1)` higher than the level-floor approximation. Each of the two centre segments then executes the [native capsule sweep](../capsule-sweep.ts), including start overlap, conservative Float32 extents and full-volume residency. State is committed once, after the final stamp fence. The longest ordinary stride is half a capsule radius. Optional discrete flights are described below. An obstruction, excessive grade, observed gap or abrupt ledge holds position; unknown coverage, precision, ownership or a changed stamp is independently reported as `Incomplete`.

A successful placement or completed tick keeps the last support query’s **nominal height** privately, not its result. Before moving, the controller casts that identical vertical segment at the current XZ against the fresh native snapshot. This matters on welded triangle seams: changing only the search height can select a different face normal at exactly the same point and spuriously change the cap lift. A different support owner or a measured change outside the existing precision budget still blocks motion. Neither a held step nor a failed placement can change the pose or the probe height. A restore performs a new placement, not a reuse of that internal query.

This is local conservative exploration, **not** a universal route/support proof or a navigation solver. Floor support is sampled, so a narrow gap between probes can be missed. No continuous support or actor-footprint coverage can be inferred for an arbitrary mesh. A steep edge, discontinuous stair or low headroom can hold a move; the controller does not slide, jump, fall, push moving bodies or infer a ramp. The host owns streaming, camera integration, input scheduling, actors and persistent progress.

Run `npm exec -- vitest run tests/integration/physics/grounded-traversal.test.ts tests/integration/physics/grounded-seams.test.ts`. The test restores two independently generated and oriented passages, walks in both directions against their actual Havok triangles, and checks ledges, slope, precision, coverage, lifecycle and stale observations. This is not a claim about browser controls, mobile performance or a complete six-room dungeon.

### Optional measured flights

Pass the trusted host's [straight-flight measurements](flights.ts) as the
fifth controller argument. Ordinary clients still cannot climb ledges. This
is a separate discrete step, not a relaxed slope test: one bound lower
floor, a different bound tread owner, directed X or Z, uniform rise
(50–200 mm) and going (200–400 mm), at most eight flights and 64 risers in
the entire lease. These limits bound query work, not universal walkability.

Before placing or restoring, the same native scene must return matching
support across each tread's front, middle and back and permit **both**
directions of every upright sweep. Plant just inside each leading edge:
a radius-350 mm capsule at the middle of a 312.5 mm tread can overlap the
next nosing. A held directional input toward the flight must fund the
entire lift and swing at the ordinary per-tick rate. The grounded pose
stays planted until the stride can commit as one atomic change. Actors do
not snap laterally. Every new plant checks the actual transverse position,
fresh body ownership and head clearance; descending reverses the swing
then lowers. Interrupted input, failed checks or changing direction cannot
transfer credit to the next stride.

[Native controls](../../../../tests/integration/physics/grounded-flights.test.ts)
exercise both directions, an independently rotated installation, no opt-in,
a physical cap, a lowered flight, owner changes and interrupted input.
These discrete stances are not animated feet or a general navigation mesh.

For a host-approved change of projection, `adopt` requires the nominated
centre and existing support owner to match a fresh native observation
**before** mutating the controller. It never accepts the full downward spawn
search as a valid rebase. The host must establish both source and translation;
see [site carry](../../rendering/site/frontier-contact.ts) and the
[paired-scene regression](../../../../tests/integration/assets/site-carry.test.ts).
