# Studio asset preview

[Parent overview](../README.md)

Validates and prepares registered preview jobs and releases isolated preview scenes. A Studio preview is not a commit or a durable World object.

**Entry point:** [asset-preview-worker.ts](asset-preview-worker.ts). The Studio browser tests cover geometry, native rendering and cancellation; shared material assembly lives in the rendering branch.

The [shared renderer](asset-preview-renderer.ts) accepts either an isolated preview or multiple validated World projections with independent owner IDs and poses. One camera, light rig and immutable finish cache serve the entire group. The active Babylon submesh and face index identify the finish. Its local part key resolves inside the picked owner. The [camera fit](framing.ts) uses each corner's actual depth and the current aspect ratio. The [independent matrix check](../../../../tests/unit/preview-framing.test.ts) projects all eight corners over 160 views with Babylon.

[Display leases](display-lease.ts) install the complete pick table, caster list and render meshes for one owner. Shared finishes belong to the scene. A lease releases its private geometry, transform and multi-material wrappers. Failure during upload rolls back that lease only. The committed group may provide [live visual demand](../../rendering/README.md#adaptive-provider-levels). When a representation changes, the renderer invalidates the cached shadow pass and defers picking until the replacement has painted. Studio keeps its explicitly selected level. The distant inspection floor is presentation geometry only.

The player's free camera borrows the same scene and drives the existing LOD queue from its own projected pixel density. [Hit readback](inspection.ts) is shared by orbit and flight. It follows the current face partition and actual material submesh to identify the selected part, even when several placed pieces share the same local part names. In flight its highlight encloses the selected owner's transformed bounds.
