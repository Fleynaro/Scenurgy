# Spatial contracts

[Parent module and public entry](../README.md)

Defines frame-aware shape, planar, polygon and grid contracts. Builders and collision engines interpret or verify these values in their own layers.

**Start here:** [shape.ts](shape.ts). The parent guide links the public contracts and the relevant tests; external callers should use the package’s existing exports.

[Reading an admitted sparse field](field-read.ts) returns scalar extrema at an explicitly
named point or over every cell overlapping a positive-area rectangle. Coordinates are
canonical metres in the inherited frame; the caller binds frame, channel and scope. A point
on a cell edge addresses the cell beginning there. Mere edge contact does not extend a rectangle
into a neighbour. Omitted or out-of-bounds data is unknown, never zero; a work ceiling stops
the read before sampling. No dense map, protected-space policy or fixture-specific dispatch is
part of this utility. [Independent field oracles](../../../tests/property/spatial-field-read.test.ts)
exercise signed extents, decimal faces and sparse coverage.

[Binary coordinates](polygon.ts) expose the same finite-number lattice to admission and
[exact boundary predicates](../../spatial-solver/geometry/README.md). The integer encodes
the binary64 input in units of 2⁻¹⁰⁷⁴. This is a temporary computation value. The original
canonical request, units and serialization remain unchanged.
