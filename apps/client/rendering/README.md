# Shared browser rendering

[Browser client](../README.md) · [Asset SDK](../../../packages/asset-sdk/README.md)

These modules turn independently checked geometry and controls into Babylon
views. They own presentation state, not planning, collisions or World
writes. The [world editor](../generation/README.md) and
[Asset Browser](../gallery/README.md) supply their own scene bindings.

[Material batching](material-batches.ts) reorders accepted triangle indices
under a bounded palette while retaining the inverse part mapping. For
projected assets, [finish batching](finish-batches.ts) combines local streams
of one owner's opaque finish before transfer. It keeps individual surface
ranges for picking and leaves an oversize replacement unmerged.
[Static surface inspection](static-surfaces/README.md) is available for
bounded finite surface sets in tile-local or frame-local coordinates.
[Atmosphere](atmosphere/README.md) supplies the visual sky, shadow and water
lease independently of geometry and runtime physics.

[Shared flight](flight/README.md) borrows an existing render scene and
selects from the exact native triangle range or thin-instance transform.
The current view supplies its own streaming, selection and camera
release policy.

## Adaptive provider levels

[Camera measurement](camera-density.ts) projects the eight transformed
reference corners using the actual camera and drawing buffers.
[Detail selection](detail-choice.ts) chooses only admitted visual levels
under a bounded tolerance. [Detail stream](detail-stream.ts) stages bounded
geometry alongside the active owner and swaps only verified complete
replacements. Invalid draw mapping, unrecognized surfaces and unavailable
levels are observable failures, not faked picks or edits to the model.
