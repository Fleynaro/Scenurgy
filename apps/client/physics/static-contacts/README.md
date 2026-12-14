# Static indexed collision lease

[Parent: physics adapters](../README.md) · [Grounded movement](../traversal/README.md) · [Native contract](../../../../docs/PHYSICS_PLAN.md) · [Native tests](../../../../tests/integration/physics/static-contacts.test.ts)

[This adapter](index.ts) installs a complete, small set of static, frame-space collision meshes into a caller-owned, already enabled right-handed Havok V2 scene. It does **not** generate geometry, select placement, construct physics from visible triangles, decide which space has been surveyed, or authorize generation. Never treat the convex hull of occupied chunks or the AABB of drawn meshes as evidence that a missing chunk is empty.

## Inputs and ownership

- An independent host supplies `{frame, epoch, tick, covered, pins}`. Its coverage assertion means every solid affecting that entire convex local metre box is accounted for by the pins. Execution must be fenced to the corresponding World, branch and accepted resources; these are not permissions provided by arbitrary user JSON. A change of pin, placement, coverage or membership requires a new epoch.
- [retainedStaticContactPin](source.ts) extracts an owner, frame and collision digest from the authoritative, already checked `Asset.Bind`. The current adapter accepts a single static solid mesh with identity root/part/collider/instance placement in frame metres. It rejects compounds, moved assets, and other contracts instead of guessing a transform. Another provider can independently use the same content-address scheme.
- Candidate data are `{owner, frame, collision:{positions,indices}}` per owner. All arrays are copied under byte/count caps **before the first await**. XYZ floats, index range, triangle area, complete membership and distinct owner names are checked. The adapter hashes size/type-qualified, little-endian position and index buffers exactly like [the shared mesh witness](../../../../packages/asset-sdk/README.md). Mathematically equivalent triangles in a different index width or order cannot replace the exact sealed bytes. Other encodings such as terrain STC1 require their own pinned decoder.
- `activateStaticContacts(scene,grant,candidates,latest,{signal,observation})` rechecks the live stamp after hashing and installation. A stale return or exception gives no coverage. The activated lease exposes counts, `current()` for the [ray](../physical-ray.ts)/[capsule](../capsule-sweep.ts)/[controller](../traversal/README.md), and idempotent `dispose()`. Only native body-to-owner **lookup** is exposed, not a mutable attribution map.

Native allocation happens after all hashes pass. A nonvisible scratch mesh supplies only the witnessed vertices, is disposed immediately, and is not the actual body root. Each native solid has its own identity root. The isolated lease refuses existing native bodies and drops coverage if the backend or body membership changes; it never destroys an unrelated body. A revoked lease must be rebuilt. The host owns the scene, must not mutate the accepted body transforms or shapes in place, and must dispose dependent movement queries and the lease **before** the scene. Render-only meshes can coexist. Activation is a bounded local upload, not an independent proof of physical performance on mobile, continuous route support, or safe streaming of arbitrary distant regions.

The [native tests](../../../../tests/integration/physics/static-contacts.test.ts)
check independently sealed bytes, stale or invalid contact data, bounded
queries and backend lease release.
