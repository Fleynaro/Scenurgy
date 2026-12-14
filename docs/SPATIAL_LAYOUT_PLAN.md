# Scenurgy — Vector layout, coordinates and spatial verification

[Documentation](README.md) · [Vector World architecture](VECTOR_WORLD_GENERATION_PLAN.md) · [Contracts](../asset-packs/generation/contracts.ts)

## 1. Goal and limits

Use explicit geometric primitives and scoped values to express spatial
requirements. A point can pin a class, a path can align a corridor or connect
settlements, a polygon can define a biome or bound a quantity. A document may
also be empty: seed-stable macro cells determine local defaults without a
scan of the whole map. No unbounded relation query or arbitrary formal proof is
needed for normal play space generation. Receipt and gameplay authority are
separate from this spatial plan.

## 2. Geometry and coordinates

### Canonical input units

Use right-handed metres: X and Z lie on a plan, Y points up, yaw in radians
rotates forward +Z toward +X. Editing UIs may present degrees, but need to
normalize before admission. Validate and quantize vector coordinates to
millimetres before topology checking. Do not use UI pixels, formatted strings,
or browser draw order as geometry. Keep Float64 world positions; project into
local typed geometry before handing a frame to Babylon.

A page is a half-open 128 m square whose index uses floor division. At X
−128.001 m, −128 m, −0.001 m, 0 m, 127.999 m and 128 m the corresponding X
indices are −2, −1, −1, 0, 0 and 1. Render-origin changes do not change owner.
Interior floors share the same XZ frame; an integer storey is not a second
horizontal coordinate system. Moving frames and physical traversal between
frames require separate executable mechanics.

### Source topology and footprints

Open polyline lengths and simple polygon interiors are explicitly measured.
Topology tests must distinguish boundary coincidence, tangency and true
interior overlap, including when ordinary floating multiplication loses a
millimetre-scale determinant. AABB is a broad-phase accelerator, never
sufficient proof of containment for concave regions. Rotational and
LOD-dependent footprints are measured, not pin position plus estimated box.
Authority conflicts identify the authored sources and reject incompatible hard
claims; absent context remains unset, not zero.

## 3. Spatial domains

- **Terrain:** deterministic global knots, water-aware grade, actual triangle
  interpolation, canonical channels and a dug aperture for a cave. Compare
  neighboring normals, heights, material coordinates and the water channel
  at their shared edge.
- **Urban:** determine regions and graph stations before local streets,
  approaches, parcels and buildings. A bridge must have actual connection
  paths, dry approaches and adequate clearance; a shared XY crossing is not a
  transfer. Measured stock footprint and access decide placement.
- **Interior:** put actual doors, walls, joined corridors, floor and stair
  geometry before placing items. Use native ports and contact checks. A cave
  in the landscape and interior cave-style module do not imply an automatic
  connection. Report incompatible room outlines, entrances or elevations.

A director's minimal two-bank request is a single river stroke, two city
polygons with different local eras, and a short road across the river.
Use measured approach and underside geometry to prove the two settlements
join, rather than checking an annotated edge in a debug map.

## 4. Local demand and ownership

Compile source bounds once per admitted revision. Sample nearby cells
deterministically from signed coordinates and seed. Choose one canonical ID
and owner for each occurrence or directed section; overlap and off-window
owners can contribute only when their actual geometry reaches the active
window. Owner links are one hop, not cycles that recursively load more pages.
Keep area quotas once per source across page requests, instead of copying
a quota into each chunk. Reject out-of-budget work explicitly and leave the
last successful frame active.

Shared seams come from absolute lattice knots, signed station IDs or verified
matching port endpoints; neither worker sequence nor rescheduling may alter
them. Do not rebuild distant source geometry merely because a view origin
changes. Cancellation, resource retention, stale results and readiness are
covered in the [editor guide](../apps/client/generation/README.md).

## 7. Implementation scope and regression gates

| Gate | Evidence |
| --- | --- |
| SL01–SL02 Request and coordinates | Exact supported shapes at large signed coordinates; invalid topology; metre/radian agreement; explicit context zero. |
| SL03–SL04 Placement and ownership | Rotated and concave fixture, exact pin, area quota across pages, signed border, matching IDs through LOD, independent measured geometry. |
| SL05–SL06 Join and terrain | Native dry/raised crossings, simulated path discontinuity negative control, real cave mouth beneath adjacent terrain, exact edges. |
| SL07–SL08 Locality and determinism | Only demanded windows, seed-only urban discovery far from origin, differently ordered demand, no duplicates, stale reply denied and controlled cancellation. |
| SL09–SL10 Observed presentation | Actual load/edit/generate and Babylon Flight, readiness at the loaded frontier, budget refusal without partial-frame replacement. |

[Focused tests](TESTING_PLAN.md#9-subsystem-coverage-and-executable-scenarios)
and the [generation acceptance matrix](VECTOR_WORLD_GENERATION_PLAN.md#fixed-acceptance-matrix-independent-of-implementation-presets)
name runnable oracles and current limits. SL labels are verification topics,
not promises that every terrain, shape or traversal family is implemented.

## 8. Critical issues and deliberately deferred complexity

There is no infinite GPU horizon, hidden authoring relationship language, or
arbitrary volume search. A finite viewport, address and geometry budgets, and
explicit physical feature limits protect responsiveness. Record measured
module support, blocked paths, and mobile data separately. Do not infer a
playable/authoritative world from visible or measured geometry alone.
