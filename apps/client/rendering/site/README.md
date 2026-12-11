# Survey viewport

[Rendering](../README.md) · [Construction stock](../../../../asset-packs/settlement/site/geometry/README.md) · [Worker projection](../../compute/site/README.md)

The player uploads completed material batches through [openSiteView](index.ts). Each Babylon mesh retains its source triangle table, and picking looks up the actual hit's owner and local part. A directional light, hemispheric fill and a static shadow map share the scene. The backdrop only receives shadows. Metre-space [surface detail](surface-detail.ts) adds filtered grain to exposed soil, timber and water. All finishes, native buffers, input listeners, resize observation and render loop belong to the returned lease.

Drag to orbit, scroll or pinch to zoom, and right-drag to pan. The canonical side and top views use orthographic projection. Object framing uses the extents of the emitted stock. Asset IDs, camera focus and row-strip order have independent lifetimes.
