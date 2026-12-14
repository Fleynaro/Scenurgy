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

## Entering the ground

A point with role `cave` denotes the **start** of the open approach. The optional
yaw rotates +Z towards +X in radians; the exact XZ origin is not moved to the
nearest grid point. A cave polygon asks for one placement of the whole portal and
chamber in it. Each placement has at most 64 geometric trials. Authored points
precede areas; synthetic cave regions are optional. Obstructed fixed portals return
a source-specific conflict. An exhausted area search is a budget failure, not
evidence of mathematical impossibility.

The physical leaf is Nature's [graded gallery](../../nature/landscape/caves/README.md).
The supported envelope is **16 m wide × 40 m long**. Height is the provider's vault,
not an authored height. The 16 m launch descends 4.7 m, then the buried 24 m drops
a further 1.1 m. The dry collar starts at +7 m or above. The generator reserves the
whole support prism, checks roads, water, pins and other excavations, removes
soil inside the outer rim and zips its actual lattice vertices to the arch, ramp and
shoulders. The extra rock above the chamber remains; this is one blind gallery,
not a route between separate maps. One shared physical tessellation across display
tiers avoids mismatched seam topology inside the tunnel.

Interior and rim triangles clip into each page that receives them. Local position,
normal and color streams retain per-range **collar, approach, arch, vault, floor and
endwall** attribution. `groundAt` reports the apron/walking strip across the cut,
then the upper land above the buried section. For an underground query, inspect
the actual multi-surface triangles instead of treating a height field as a volume.
Each cave contribution carries its world-space `x`, `y`, `z` and `yaw` in params.

The focused test joins separately generated pages west/east of zero at different
visual tiers. It cancels opposite half-edges, shoots 477 vertical probes across
three travel lanes, and checks low and eye-height rays along both inclines, with
the forward rays hitting the 40 m terminal wall. It separately checks 120 rotated
sub-grid anchors and explicit wet/road conflicts. This is geometric evidence, not
an assertion about simulated character movement or collision response.
