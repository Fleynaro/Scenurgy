# Static optical worker

[Parent optics service](../README.md) · [Vision contracts](../../../../docs/SEMANTIC_VISION_PLAN.md)


[installWorkerOptics](client.ts) installs an immutable numerical snapshot into a caller-owned [ComputePool](../../compute/README.md); the lease's ordered `query([{from,to}, ...], signal?)` returns the full captured stamp and privileged ray results. The caller supplies a separate live stamp function and positive complete-coverage boxes. Moving a blocker, changing coverage or replacing a session must advance that stamp even at unchanged World revision. The client checks it on both sides of the asynchronous batch. Cancellation, eviction, transport failure or a stale read exposes no blocker identity. Geometry acceptance or a returned optical hit does not grant an actor recognition, knowledge, or interaction authority.

The [wire contract](wire.ts) separates bounded metadata from private copies of exact-width SDK vertex, normal, index and UV streams. Caller buffers remain resident. Scope is 32 instances, 256 cells, 2,048 triangles, 128 KiB of metadata, 60 numerical buffers and 1 MiB of backing storage/transfer per installation. The [worker](kernel.ts) validates the SDK reference-LOD geometry and builds the index once. Repeated batches transfer only up to 64 pairs of endpoints. The reference floor of uncertainty, distance limit (1,000 m), attribution, 512 raw-hit cap and ordering apply to each ray. The worker yields to cancellation before and after the bounded build and every four rays. OpenTelemetry propagates separate install, batch and release spans through the existing worker transport.

A positive blocked receipt must name its exact original instance, batch, range
and triangle. The host checks that one indexed facet against its own detached
capture positions, indices, rigid pose and authorized terminal slot. It
compares the actual segment hit and distance inside the certified coverage
prefix. Missing, unrelated, transmissive or fabricated witnesses invalidate
the batch. The private facet is stripped before caller delivery. This retains
at most 1 MiB of extra numeric data under the install reservation, not another
BVH. A `Clear` receipt must also fit entirely inside the detached host coverage
envelope. A real gap downgrades that ray to `Unknown/CoverageGap` without
invalidating other covered samples. Host work is a bounded slab/interval check
over the existing boxes, not an occluder scan. Neither check independently
proves first hit, absence of an occluder or accumulated transmission.

One realm retains one capped index. A new install replaces it atomically. An obsolete token cannot query or release its replacement. Dispose revokes the client synchronously and requests an idempotent token-specific release; if release is rejected by a saturated pool, replacement or pool teardown clears the sole resident slot. There is no persistent cross-World cache, dynamic pose refit, multi-observer scheduler, actor disclosure API or on-thread retry after worker loss.

[Analytic and fault-injection checks](../../../../tests/integration/perception/README.md) exercise privileged attribution, transfer ownership, cancellation, altered worker replies and stale snapshots. [Chromium](../../../../tests/browser/optical-worker.spec.ts) runs the actual shared module worker on the same pane/opaque-patch geometry in development and production bundles. Run `npm run test:browser -- --grep "static optical batches"` for those transport cases.
