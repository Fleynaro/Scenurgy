# Modular motorcycle

[Vehicles](../README.md) · [Construction requirements](../AGENTS.md)

[Controls](parameters.ts) and [layout](layout.ts) form the geometric admission
stage. The schema lists every range, default, option, unit and quantisation.
Inactive choices persist in recipes. The input is a sparse assignment, not a
style label: a long fork can share a step-through frame, an electric drive
can carry a passenger pod, and a retro tank can use modern cast wheels.

The frame is right-handed, +Y up, +Z forward, origin halfway between the two
main road contacts. All distances before uniform scaling are metres except
explicit millimetre fields. The layout reserves both wheel discs, a 400 mm
drive bay and 40 mm of running clearance at either end. Steering reach is
vertical travel times the tangent of rake. If the head would fall behind its
minimum setback from the axle midpoint, the requested pitch expands. The
same lower-bound policy holds for the seat, head height and tail platform.
The optional third contact and pod move outside the luggage and power unit.
These are static layout constraints, not swept steering or riding physics.

Run `npx vitest run tests/unit/motorcycle-layout.test.ts` to reproduce the
[256 independent combinations and invalid input tests](../../../tests/unit/motorcycle-layout.test.ts).
Layout requires constant work and no vertex allocation. This first checkpoint
does not yet register geometry, a gallery entry, or an interactive vehicle.
