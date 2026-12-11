# Static optical queries

[Client](../README.md) · [Vision contracts](../../../docs/SEMANTIC_VISION_PLAN.md#52-narrow-phase-bounded-surface-sample-rays) · [Asset SDK](../../../packages/asset-sdk/README.md) · [Integration cases](../../../tests/integration/perception/README.md)

[createStaticOpticalRays](static-rays.ts) is a renderer-free, privileged reference query over one immutable, scoped static snapshot. Supply a World, timeline, frame, revision, sampled tick, and epoch that changes whenever poses, geometry, coverage or session changes. The host certifies each covered box contains **all** optical surfaces, not merely the current target or a union bounding box. A changed stamp yields unknown. A ray is a closed eye-to-point segment in right-handed metres (+Y up); a clear path does not claim that its endpoint is a surface or identify anything to an actor.

[Capture](geometry.ts) validates actual built indexed triangles and their prepared part/slot ranges, transforms them into a common frame and detaches optical data. Only finest zero-deviation LOD is admitted. Explicitly declared, verified planar thin-sheet slots transmit; other transmissive shapes are unresolved. Opaque material and approved ignored surfaces do not consult the shader or collider. Limits: 256 instances, 50,000 triangles, 32 MiB source buffer budget, 512 coverage boxes and a ±100 km local frame. An invalid capture is rejected rather than installed.

[A median-split BVH](patch-index.ts) prunes triangle candidates. [Segment tests](intersections.ts) intersect actual two-sided triangles and the separately certified coverage intervals. Distances order crossings; a tessellation seam counts once for the same instance/slot, not once per triangle. Distinct interfaces closer than 0.1 µm, near-origin hits, and coplanar ambiguity return unknown. A proven opaque crossing before a coverage gap blocks the ray; a gap before a decisive crossing does not. Raw-hit and work caps never yield transparent truncation. The optional OpenTelemetry observer receives only aggregate counters and classified outcomes.

Run `npm exec vitest run tests/integration/perception`. This first slice does not implement mutable optical cells, partial-visibility sampling, registered sensors, recognition, appearance disclosure, participating media, refraction, alpha masks, or the actor-facing perception API. No new World state is stored.

## Shared worker execution

[The worker adapter](worker/README.md) retains a bounded static index in the shared ComputePool, accepts ordered ray batches, and revokes obsolete evidence on changed capture, cancellation or realm eviction.
