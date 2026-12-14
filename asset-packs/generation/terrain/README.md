# Vector terrain

This is an observed, page-local geometry source for [Vector World](../README.md), **not**
a new World save or a request to the original site planner. The map is metric XZ, +Y up.
The caller supplies the same intersecting features and bounded halo for every job.

## Relief and water

- A fixed 4 m absolute lattice defines support at every visual tier. A 128 m page uses
  32 × 32 cells; each cell shares its high-X/low-Z to low-X/high-Z diagonal with
  `groundAt`. Heights are rounded to Float32 **before** interpolation. One stencil sample
  outside the page on every side prevents normal seams. Final positions are local to page min.
- Smooth signed noise, independent domain warps, high-frequency subsidiary ridges and low
  valleys are keyed to world coordinates. Mountain and field polygons modify the elevation
  field independently of tree cover. Dry town and surface-road centres grade at +5 m.
  Feathering happens outside the parcel and beyond the full road width plus shoulders.
- A lake uses its polygon, a river its line swept by half the **full** width in metres
  (default 18, minimum 8). Negative signed distance is water. The bank is affine within
  6 m of shore, wider than one lattice diagonal. A wet/dry face therefore shares its
  height-zero contour with the interpolated wet field. `waterAt` returns zero when wet
  and undefined when dry; `wetDistance` is positive on land and +Infinity without sources.
  This is a still-water stage and sampled bed, not fluid dynamics or survey-accurate
  sub-grid shore geometry. Narrow sub-cell details of a polygon can be smoothed.
- Only the wetted polygon of each triangle is emitted. Ground, deposited sediment, rock,
  high snow and vegetation pigments are linear multipliers; lighting and reflections belong
  to the observer. Typed buffers are new per page, with no detached module cache.
- A job touches the nearby authored/derived edges, not the area inside their bounding boxes.
  The maximum uncut soil is 2,048 triangles. Each wet face yields at most two water triangles.
  Work is linear in page knots × active feature edges before broad-phase pruning.

Run `npm exec -- vitest run tests/integration/vector-terrain.test.ts`. The checks read
the actual indexed surfaces at signed boundaries and independently interpolate random
interiors, including an oblique river meeting a lake and a road that must not dam it.
This slice alone is neither a camera/render validation nor a playable traversal claim.
