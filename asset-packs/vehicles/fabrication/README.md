# Road vehicle fabrication

[Vehicles](../README.md) · [Trucks](../trucks/README.md) · [Buses](../buses/README.md)

These private mathematical helpers have no catalog, policy or worker of their own. [Rigid frames](frame.ts) transform local XYZ metres into a chain of vehicles. The [panel writer](panels.ts) counts the requested LOD, tests its budget and fills one indexed stream per active finish. Each surface run retains its part address. The [wheel lathe](wheels.ts) samples the circumference from the top, preserving the exact road tangent even on coarse representations. Its host owns the twin spacer, shoulder inset, support records and material mapping.

The truck adapter retains the original v1 20 mm spacer and its own material names. Run the [truck fixtures](../../../tests/integration/assets/truck.test.ts) and [bus layout checks](../../../tests/unit/bus-layout.test.ts) when changing the shared frame or section mathematics. The SDK still owns final admission.

The [inspector field factories](fields.ts) preserve the same range, colour,
toggle and literal choice descriptors for road builders. They contain no
parameter defaults or knowledge of a particular vehicle family.

## Optional Flight damage

The [Gallery adapter](../gallery.ts) exposes **Simulation → Destructible** for
cars, motorcycles, trucks, buses, trains, aircraft and ships. It defaults to
off, including when reading legacy settings. It is not a World recipe pin.
No fracture data, damage draws or extra vertices are produced for dry models.

The [stock catalogue](fracture-stock.ts) resolves the original builder's
physical substance, not a paint name. Ship skin and aircraft finish overrides
are resolved using their own construction functions. [Surface projection](fracture.ts)
preserves the exact vertex and index buffers. Only a part sharing multiple
substrates gets additional damage-local range addresses. Keep glass out of the
carrier graph: a windshield can shed transparent shards without taking its frame
with it. Wheel supports use actual axle occurrences; the effect scale of a train
is one leading unit, not the end-to-end span of its consist.

For new families, supply a bounded material lookup, main frame and carrier
selectors, then check the [real Gallery fixtures](../../../tests/integration/assets/vehicle-fracture.test.ts).
These are local visual responses in the model viewer, not driving, railroad or
World physics. Optional parts absent in a coarse LOD cannot be hit independently.
