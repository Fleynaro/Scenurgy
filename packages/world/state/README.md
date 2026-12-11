# World state and transitions

[Parent module and public entry](../README.md)

Defines the event model, pure reducer, checked proposal representation and planar reservations. It does not own persisted browser archives or execute a generator.

**Start here:** [reducer.ts](reducer.ts). The parent guide links the public contracts and the relevant tests; external callers should use the package’s existing exports.

A trusted specialist can request the complete live asset and exclusive reservation inventory of its granted frame with `WorldView.occupancy`. The combined row limit fails closed on overflow. Older immutable snapshots retain their own inventory. Asset bounds transform all eight construction corners through the saved pose. If finite pose and recipe values overflow an intermediate rotation or translation, the affected axis conservatively spans every finite coordinate. Other measurable axes keep their exact extent. The [replay regression](../../../tests/integration/world/reservations.test.ts) exercises both rotation and translation overflow. A destroyed body keeps its historical binding while its exclusive claims remain protected.
