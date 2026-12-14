# Shared prism geometry

[Parent module and public entry](../README.md)

Provides the exact lower-level prism emitter, surfaced streams and independent closed-topology readback shared by several settlement builders. No one named fixture owns or changes its rules.

**Start here:** [prism-mesh.ts](prism-mesh.ts). The parent guide links the public contracts and the relevant tests; external callers should use the package’s existing exports.

[Flush entrance readback](flush-entrance.ts) joins independently verified exterior support
and an interior aperture at an exact integer-millimetre threshold. It checks frame, orientation,
clear width, headroom and interior reach without referring to a particular shell or site. This is
a static seam check: the caller still owes the actual surface and solid proof from both builders.
See [perpendicular and perturbed boundary tests](../../../tests/integration/settlement/flush-entrance.test.ts).
