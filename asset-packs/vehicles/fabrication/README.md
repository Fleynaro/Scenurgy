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

## Live lighting

In **Models → Interact**, use the **lighting** groups after construction.
The [circuit inventory](light-circuits.ts) uses part types, occurrence paths
and exact finishes. [Projection](lighting.ts) resolves the rated palette even
when the recipe starts cold. Only controls supported by actual surfaces at
this LOD are published. Doors, mirrors and other moving assemblies keep their
own motion domains; no regenerated geometry or World recipe edits on input.

- Road vehicles: dim the headlight clusters, running or fog lamps, tail/brake
  and reverse lights, left/right signals and dashboard independently where
  fitted. Tail and braking share a lens bank on cars, so lower the same
  slider for a running light or raise it for braking. The car's clear reverse
  optic no longer shares the amber signal's switch. Trucks carry their rear
  circuits through trailers. Buses also separate route, cabin and step lamps.
- Rail stock: projectors and separately installed upper lamps, rear markers,
  instrument, route, passenger, table and door lights. Large consists bank up
  to 128 owners per circuit. A freight wagon with no lit parts gets none.
- Aircraft: navigation, strobes, beacon, taxi, cabin and display power.
  Watercraft: continuously adjustable port and starboard practicals.
- The contextual stage has **at most two real light sources**. A stationary
  forward road cluster uses one directed beam per side, even with a ten-cell
  matrix. A moving assembly, dashboard, marker or tail lamp uses its own
  emissive surface, not a floating point light. Neutral inspection shows
  the surface without the stage. Fractions control brightness, not traffic
  logic, blink timing, an electrical circuit simulator or vehicle physics.

See the [worker and runtime checks](../../../tests/integration/assets/vehicle-lighting.test.ts)
and [native browser exercise](../../../tests/browser/gallery-interactions.spec.ts).

## Occupied road trials

[Road frame](road-frame.ts) records wheel centres and occupancy from the actual
construction in metres, not nominal seat counts or material batch bounds.
[Trial installation](road-trial.ts) applies a single source-to-chassis translation
to a copy of the visual model, its hinges and practical light locations before
binding. The chassis then faces +Z with the origin on the road, centred under
the hull. Raw Models cards keep their original, potentially asymmetric origins.
Call `centerRoadVehicle` before `vehicleChassis` on an intact Mid or Near
assembly without Flight fracture data. A second call does nothing.

A grounded twin tyre pair shares one support and compression stroke. Each axle
carries an explicit steering fraction; rolling stock follows the kingpin and
vertical travel, while a brake caliper can translate and steer but never spins.
Paint wear, broken lights, separated aprons, bent hubs and yielding cab leaves
operate on named stock in the same centred frame. These are collision responses,
not a second simulation of fracture fragments. The
[road tests](../../../tests/integration/assets/heavy-drive.test.ts) exercise
steering, hand contact, seated crew, front impacts and repairs.
