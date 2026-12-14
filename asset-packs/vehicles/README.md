# Vehicles

[Asset packs](../README.md) · [Automobiles](automobiles/README.md) · [Trucks](trucks/README.md) · [Fabrication](fabrication/README.md) · [Buses](buses/README.md) · [Trains](trains/README.md) · [Aircraft](aircraft/README.md) · [Model library](../../apps/client/gallery/README.md)

The workspace `@scenurgy/vehicles-pack` groups transport builders by family. Open **Vehicles → Modern car** in the model library to explore the [28 car presets](automobiles/showroom.jpg). The [automobile guide](automobiles/README.md) covers parameters, geometry, LODs and reproduction commands.

Open **Vehicles → Modular motorcycle** for [48 editable motorcycles](motorcycles/thumbnails.jpg), from wire-wheel singles to electric streamliners and passenger outfits. See the [motorcycle guide](motorcycles/README.md) for control groups, inspection paths, geometry costs and [three detail levels](motorcycles/levels.jpg).

Open **Vehicles → Modular truck** for [48 freight presets](trucks/thumbnails.jpg), from a short-wheelbase delivery van to a two-trailer road train. The [truck guide](trucks/README.md) covers body swaps, interior details, wheel and trailer fitting, material slots and [three levels of detail](trucks/levels.jpg).

Open **Vehicles → Civil aircraft** for [48 aircraft presets](aircraft/thumbnails.jpg). The [aircraft guide](aircraft/README.md) explains gear deployment, rotor layouts, cabin configuration and the inspection matrix.

Open **Vehicles → Passenger bus** for [48 bus presets](buses/thumbnails.jpg). The [bus guide](buses/README.md) covers section angles, floor and wheel clearance, passenger layouts and the cost of each representation.

Open **Vehicles → Modular train** for [48 editable examples](trains/thumbnails.jpg). The [rail guide](trains/README.md) shows how to place 29 types of stock, customize individual cars, follow a shared path, stream separate LODs and inspect real renders and batch costs.

See [Ships](ships/README.md) for marine hull lines, deckhouse access and rig controls.

All seven families support optional [Flight damage](fabrication/README.md#optional-flight-damage).
Enter **Flight mode** and select **Enable damage**. Flight starts safe even
if **Simulation → Destructible** was enabled beforehand. The
[windshield check](../../tests/browser/gallery-surface-damage.spec.ts) starts from ordinary
inspection and verifies the reset without changing saved settings or World assets.

## Geometry quality

**Geometry** controls the builder's curve samples within the selected distance. It does not change texture resolution, glazing material, body dimensions, number of wheels, doors, seats, supports or attachment points. Choose **Eco** for a lower polygon budget, **Standard** for the default counts, or **High** and **Ultra** for close views. The [vehicle card](fabrication/card.ts) reports the applied profile, including **Mid cap** or **Shared · Far**. A train can mix distances per car. Each build still obeys its original provider lease.

Near examples from the first preset in each family. Counts are triangles, not timing or device performance claims.

| Builder | Variable sections | Eco | Standard | High | Ultra |
| --- | --- | ---: | ---: | ---: | ---: |
| [Car](automobiles/wheels.ts) | Tyre, bead and rim barrel | 39,328 | 42,208 | 44,128 | 46,048 |
| [Motorcycle](motorcycles/README.md#geometry-quality-at-a-fixed-distance) | Screen and bead, mudguards, tyres, rounded shells, turned fittings | 24,916 | 30,692 | 37,516 | 45,532 |
| [Truck](fabrication/wheels.ts) | Exposed wheels and recessed twins | 40,546 | 43,922 | 46,290 | 48,658 |
| [Bus](fabrication/wheels.ts) | Tyres and rims in each articulated unit | 29,736 | 31,928 | 33,448 | 34,968 |
| [Train](trains/running-gear.ts) | Bogie discs, flanges and driven wheels | 17,480 | 18,728 | 21,224 | 23,720 |
| [Aircraft](aircraft/fuselage/skin.ts) | Pressure shell, glazing, matching frame rows and landing gear | 114,342 | 119,962 | 125,090 | 130,218 |
| [Ship](ships/mesh.ts) | Shared longitudinal stations on hull, deck and rails | 6,890 | 9,050 | 11,210 | 13,370 |

The [sampling helper](fabrication/curves.ts) requires explicit counts. This protects physical landmarks: tyre contact points land exactly on cardinal angles, the pane and its seal use matching rows, and a multihull deck meets both floats at the same stations. Deliberate folds, cut edges and low-cost Far geometry must not be globally subdivided. [Regression checks](../../tests/integration/assets/vehicle-geometry-quality.test.ts) compare owners, controls, normals, distance caps and triangle counts on the installed gallery cards.

## Surface inspection

[Physical finishes](fabrication/finishes.ts) keep paint and upholstery separate
from the construction material under them. The same steel roof, for instance,
can carry matte enamel or glossy clear coat. Use **Material quality** independently
of geometry LOD; [tier behaviour, costs and reproduction](fabrication/README.md#surface-inspection)
apply to the seven families.

![HD · Metallic red sedan, passenger glass, tyre and wheel](materials-hd/modern-car.jpg)

![HD · Weathered cab enamel and unpainted grille](materials-hd/modular-truck.jpg)

![HD · Oak hull, upright spars and teak deck](materials-hd/oak-bow.jpg)

## Adding a vehicle family

Create a sibling directory of [automobiles](automobiles/README.md). Keep its builder, parameters, materials, presets, preview images and tests for each level of detail associated with that family. Expose family-specific helpers through their own package subpath, as in `@scenurgy/vehicles-pack/automobiles`.

The client discovers the pack once through its [manifest](manifest.ts). Register the family's editor entries in the [gallery](gallery.ts) and its runtime providers in [worker assets](worker-assets.ts). Keep the [public exports](index.ts) unambiguous and load construction code only when the worker links the provider.

The installation ID and gallery prefix are `vehicles`. The [original car catalog](automobiles/catalog.ts) keeps its `automobiles` namespace and the same version and symbols so saved records still resolve to the same digest. When extending the catalog, retain the pinned edition for replay.
