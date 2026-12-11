# Exact local triangle surveys

[Client composition](../README.md) · [Spatial contracts](../../../docs/SPATIAL_LAYOUT_PLAN.md)

These are geometry tools, not semantic rules or terrain recipes. A caller supplies final indexed
Float32 positions, an explicit shared frame and its own candidate profile. The survey never chooses
an entity, changes a World, runs physics, rounds a coordinate or accepts a builder's labels as proof.

- [Physical access providers](access/README.md): independently join supported paving or a finite spanning deck to the same complete land/water survey. Both receive frame-space dimensions, never a scene or role label.
- [Mesh reader and clearance](route-mesh.ts): validate a bounded indexed stream and express its
  triangles in anchor-relative, exact half-millimetre ticks. Clip triangles against an axis-aligned
  clearance prism with integer homogeneous coordinates; a wall of zero thickness still matters. The same clipper can certify a closed XZ patch is level or never exceeds a specified elevation, including edges of neighboring slopes.
- [Planar coverage](route-coverage.ts): prove an entire oriented rectangular patch using the union
  of actual coplanar, correctly wound triangles. Merely touching an edge or adding duplicate areas
  does not fill a hole. Work is bounded per stream and per overlapping planar candidate set.

The [hall route](../hall/route.ts) supplies its own treads, turns and clearance policy. Other
compositions may choose different planes or volumes without importing any hall-specific design.
Callers interpret `Missing`, `Budget`, and invalid mesh evidence separately from infeasibility.
The [hall adversarial tests](../../../tests/integration/hall/hall-route.test.ts) include wrong winding,
nonintegral handoffs between faces, tangent caps and missing support. Run `npx vitest run tests/integration/hall/hall-route.test.ts`.

The [compatible client export](mesh-witness.ts) delegates to the [shared mesh witness](../../../packages/generation/spatial/mesh-witness.ts), which snapshots validated position, normal and index
buffers as little-endian digests under an explicit capacity bound. Production material
coordinates and part mappings remain part of the sealed layer. Both finite assemblers can
reuse the encoder without sharing a fixture version, snapshot, or native collision handle.
