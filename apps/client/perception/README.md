# Static optical queries

[Client](../README.md) · [Vision contracts](../../../docs/SEMANTIC_VISION_PLAN.md#52-narrow-phase-bounded-surface-sample-rays) · [Asset SDK](../../../packages/asset-sdk/README.md) · [Integration cases](../../../tests/integration/perception/README.md)

[createStaticOpticalRays](static-rays.ts) is a renderer-free, privileged reference query over one immutable, scoped static snapshot. Supply a World, timeline, frame, revision, sampled tick, and epoch that changes whenever poses, geometry, coverage or session changes. The host certifies each covered box contains **all** optical surfaces, not merely the current target or a union bounding box. A changed stamp yields unknown. A ray is a closed eye-to-point segment in right-handed metres (+Y up); a clear path does not claim that its endpoint is a surface or identify anything to an actor.

[Capture](geometry.ts) validates actual built indexed triangles and their prepared part/slot ranges, transforms them into a common frame and detaches optical data. Only finest zero-deviation LOD is admitted. Explicitly declared, verified planar thin-sheet slots transmit; other transmissive shapes are unresolved. Opaque material and approved ignored surfaces do not consult the shader or collider. Limits: 256 instances, 50,000 triangles, 32 MiB source buffer budget, 512 coverage boxes and a ±100 km local frame. An invalid capture is rejected rather than installed.

[A median-split BVH](patch-index.ts) prunes triangle candidates. [Segment tests](intersections.ts) intersect actual two-sided triangles and the separately certified coverage intervals. Distances order crossings; a tessellation seam counts once for the same instance/slot, not once per triangle. Distinct interfaces closer than 0.1 µm, near-origin hits, and coplanar ambiguity return unknown. A proven opaque crossing before a coverage gap blocks the ray; a gap before a decisive crossing does not. Raw-hit and work caps never yield transparent truncation. The optional OpenTelemetry observer receives only aggregate counters and classified outcomes.

Run `npm exec vitest run tests/integration/perception`. This first slice does not implement mutable optical cells, registered actor sensors, general object recognition, participating media, refraction, alpha masks, or the actor-facing perception API. No new World state is stored.

## Shared worker execution

[Optical work counters](work.ts) report cumulative calls within one realm in the latest `scenurgy.optics.work` User Timing mark. Snapshot creation, private packing, the three submit actions, triangle capture and actual casts are counted separately, including work whose result is later refused or cancelled. The page and each worker have separate totals. Only numeric counters are published, once per uninterrupted slice; neither rendering nor elapsed time advances them. Diagnostics are not a coverage or successful-delivery receipt.

[The worker adapter](worker/README.md) retains a bounded static index in the shared ComputePool, accepts ordered ray batches, and revokes obsolete evidence on changed capture, cancellation or realm eviction.

[On-demand surface observation](surface-observation.ts) projects a 3 × 3 perspective field from a synthetic eye, groups exposed samples by physical slot and direction, applies the observer's incident-light and sample thresholds, and emits only generic or explicitly authorized appearance descriptions. A terminal opaque hit now reports the transmission arriving at that surface; its outgoing transmission remains zero. Older records without an incident fraction can only confirm direct opaque visibility. Partial coverage stays partial and stale eyes receive no historical identities. This is sampled visible appearance, not a semantic object classifier, true-ID query or automatic change to actor knowledge. The [player sensor](../player/perception/README.md) consumes the service on a real generated surface.

## Moving mechanisms

[prepareMechanismOptics](mechanism-rays.ts) is a pure host adapter, not an actor
sensor. It accepts independently checked exact meshes, optical slots, and
trusted mechanism ownership. It retains one static reference index without the
controlled surfaces. An authorized owner/part sample contributes a bounded
rigid moving overlay; one ray hit stream merges both indexes before shared
coverage, transparency and budget checks. Repeated rays reuse the sampled
overlay. Retire sampled queries when the World/timeline/frame/revision/tick or
coverage epoch changes. Missing/duplicated poses or non-rigid motion never
produce a clear result. Levels gameplay must separately install and certify an
optical occurrence projection and coverage before exposing this to a sensor;
the gallery or collision view does not supply that authority.
