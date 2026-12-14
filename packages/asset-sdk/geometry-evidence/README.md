# Indexed geometry measurements

[Asset SDK](../README.md)

These helpers operate on final indexed mesh buffers in a bounded, local
half-millimetre frame:

- [Mesh](mesh.ts) decodes exact lattice triangles and tests occupied height or
  clearance volumes.
- [Coverage](coverage.ts) verifies a whole coplanar rectangle from actual
  triangle coverage using rational comparisons.
- [Strip](strip.ts) checks physical support and free passage separately.
- [Joint](joint.ts) checks two independently measured mouths and their required
  support on both sides.

A successful geometric witness is not pathfinding, native physics readiness
or proof of a gameplay transition.
