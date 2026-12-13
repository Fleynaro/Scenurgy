# Base construction geometry

[Base pack](../README.md) · [SDK geometry contract](../../../packages/asset-sdk/geometry.ts)

[Beveled box](beveled-box.ts) produces an original rounded rectangular solid for structural stock, smooth trimmed panels and bounding LOD variants. Dimensions are full positive extents in metres. Bevel radius ranges from zero to half the smallest dimension. `steps` sets the number of segments across each corner band. A zero radius uses six independent quad faces and sharp normals. The box's right-handed local origin is its centre, and the optional rigid pose places it in the asset frame.

For nonzero radius the mesh samples six congruent cube-face grids with matching edge stations. Each raw sample `p` is clamped to the inner core `c`, inset by the radius. The outer point is `c + r * (p - c) / |p - c|`. This is the boundary of the Minkowski sum of the core and the radius sphere. The radial vector supplies smooth bevel normals. Surface samples agree on shared edges and corners. A zero-width core axis deduplicates its middle station, so a radius equal to half the shortest side still builds valid faces. The vertices on different faces remain separately indexed for stable batch winding and attribute seams.

The caller owns the emitted buffers. Each batch binds every triangle to the declared material slot, with triplanar scale in metres. Triangle and byte limits are checked before allocating the arrays. This module does not declare material appearance, physical capacity, collider approximation, independent parts or fracture policy. The calling provider decides those contracts and supplies the same persistent slot and pose at each level. The [independent oracle](../../../tests/unit/beveled-box.test.ts) measures closed seams, rounded-surface distance, contact extents, winding and buffer budget. Run `npm exec vitest run tests/unit/beveled-box.test.ts`.

`beveledBoxVolume` uses the analytic sum of the inset core, six face slabs, edge cylinders and corner sphere. Furniture providers use the resulting cubic metres for density and inertia inputs independent of mesh refinement.

## Gallery reference

![Beveled box: actual Models capture](gallery-reference.jpg)

Default editable preview rendered in Chromium/SwiftShader (`/models.html?model=base%2Fbeveled-box`): 588 display triangles. This is reference imagery, not a mobile measurement.

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Beveled box · Machined block**

![Beveled box, Machined block, rendered in the asset inspector](../previews/hd/beveled-box.jpg)
