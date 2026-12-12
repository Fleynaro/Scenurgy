# Free column

![Independently generated column](column.jpg)

[Room parameters](../controls.ts) · [Generator](index.ts) · [Northern Hall](../README.md)

Models: `theed-palace-column`. Call `buildPalaceComponent("column", lod)` or position `appendPalaceColumn` in a local frame. `height` sets the spring, `pierRadius` the shaft radius and `facets` its cross-section resolution. `shaftColor`, `trimColor`, `polish`, `veinStrength` and `seed` control the independent shaft and collar finishes.

A room repeats `columns` per row, with `lanes` selecting no free row, one or two. `laneOffset` scales paired spacing with width. `engaged` controls wall relief separately. Shaft tessellation and capital ornament simplify with distance; contact and lamp mounting positions remain independent of rendered detail.
