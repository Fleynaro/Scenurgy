# Studio asset preview

[Parent overview](../README.md)

Validates and prepares registered preview jobs and releases isolated preview scenes. A Studio preview is not a commit or a durable World object.

**Entry point:** [asset-preview-worker.ts](asset-preview-worker.ts). The Studio browser tests cover geometry, native rendering and cancellation; shared material assembly lives in the rendering branch.

The [shared renderer](asset-preview-renderer.ts) accepts either an isolated preview or multiple validated World projections with independent owner IDs and poses. One camera, light rig and immutable finish cache serve the entire group. The active Babylon submesh and face index identify the finish. Its local part key resolves inside the picked owner. The [camera fit](framing.ts) uses each corner's actual depth and the current aspect ratio. The [independent matrix check](../../../../tests/unit/preview-framing.test.ts) projects all eight corners over 160 views with Babylon.
