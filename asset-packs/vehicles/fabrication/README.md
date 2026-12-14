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

## Surface inspection

The [finish resolver](finishes.ts) takes the same physical stock selection as
the builder, then applies explicit outer layers. A side window and a
silver-backed mirror are not interchangeable. Seat upholstery can be woven or
coated leather; painted steel, machined metal, moulded trim and rubber keep
separate responses. Try **Shell stock** on a vessel or **Surface finish** on an
aircraft. Neither an RGB match nor the preset name selects the material.
The wear frequency remains independent of the factory finish. No environment
colour, lamp halo, reflection or shadow is baked into the surface.

- **Eco:** omit the procedural hard-surface field. Base paint, existing clear
  finish, explicit panel weathering and basic filtered cloth remain active.
- **Standard:** add material-specific pigment and roughness modulation in
  object metres. It follows the part, not the camera or a world-space grid.
- **HD:** add local normal relief and higher-frequency grain; woven surfaces
  resolve interlaced yarn at close range.
- **Ultra HD:** add a finer filtered band on hard surfaces. Cloth uses the HD
  weave. Grazing or distant microdetail fades instead of aliasing. On devices
  without standard derivatives the hard-surface field is not installed.

The first, middle and last presets of each family were checked at three LODs
(63 comparisons). Geometry streams, surface ownership, optical values, control
manifests and batch counts matched the untextured projection. The table is
for **preset 0** before motion partitioning. The last column is the additional
Near GPU attribute size for cloth, not part of the transport payload. The
rest-position attribute is shared by all quality tiers of that mesh.

| Family | Triangles Near / Mid / Far | Near batches | Near cloth bytes |
| --- | ---: | ---: | ---: |
| Automobile | 42,208 / 17,400 / 6,946 | 25 | 0 |
| Motorcycle | 30,692 / 12,840 / 5,352 | 22 | 2,880 |
| Truck | 43,922 / 14,260 / 5,186 | 25 | 43,776 |
| Bus | 31,928 / 14,416 / 5,162 | 26 | 9,360 |
| Train | 18,728 / 7,464 / 2,304 | 22 | 3,456 |
| Aircraft | 119,962 / 22,272 / 6,708 | 19 | 1,216,512 |
| Ship | 9,050 / 3,252 / 476 | 16 | 816 |

On the aircraft the 45,056-triangle seat bank accounts for 1.16 MiB at Near,
50,688 bytes at Mid and zero at Far. No per-vehicle image or new render pass
is required. Extra metadata charges for these first-preset Near mesh lists
range from 922 to 1,400 bytes using the Vector packet estimator. This is not
a measurement of frame rate, total GPU memory or mobile performance.

The [additional HD views](../README.md#surface-inspection) are independent of
the existing catalogue review. To recapture at 1024 × 576 in Chromium from
the repository root, choose a fresh output directory:

```sh
SCENURGY_REVIEW_SCOPED=1 SCENURGY_REVIEW_WIDTH=1024 \
  node tools/provider-fixtures/asset-review.mjs review-vehicle-hd asset-packs/vehicles/materials-hd/plan.json
```

Change only `quality` in a copy of the [plan](../materials-hd/plan.json) for a
matched comparison. The oak bow is preset 4, not the cost-table vessel.
