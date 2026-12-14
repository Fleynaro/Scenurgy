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

## Adding a vehicle family

Create a sibling directory of [automobiles](automobiles/README.md). Keep its builder, parameters, materials, presets, preview images and tests for each level of detail associated with that family. Expose family-specific helpers through their own package subpath, as in `@scenurgy/vehicles-pack/automobiles`.

The client discovers the pack once through its [manifest](manifest.ts). Register the family's editor entries in the [gallery](gallery.ts) and its runtime providers in [worker assets](worker-assets.ts). Keep the [public exports](index.ts) unambiguous and load construction code only when the worker links the provider.

The installation ID and gallery prefix are `vehicles`. The [original car catalog](automobiles/catalog.ts) keeps its `automobiles` namespace and the same version and symbols so saved records still resolve to the same digest. When extending the catalog, retain the pinned edition for replay.

## Semantic site supply

The [site module](site.ts) offers six stationary transport roles through the
settlement provider contract. An abstract `move:Freight` role with
`move:use.Road` selects a rigid lorry; with `move:use.Rail` it selects a
boxcar. `move:Transit` permits a public bus or tram, and private passenger
transport spans cars and aircraft. The joint solver chooses among eligible
offers with the local style, dry available area, exclusions, front approach
and relations. It must reserve the full berth, even for an aircraft painted
into a single coarse map cell. A constrained use may fail rather than
silently substituting a different mode.

[Ground contacts](site-support.ts) use the actual indexed native tyre, landing
gear or rail-wheel surfaces at both resident levels. The visible stand and its
markings or physical gauge and sleepers share the vehicle's owner. The site
worker preserves family feature slots, native paint, glass and rigid collision
faces; its near/far tiers use native LOD1/LOD2, not the dashboard-rich gallery
LOD0. A passenger path to a stand does not certify a continuous railway,
taxiway, scheduled service or moving traffic. The [World integration tests](../../tests/integration/assets/site-native.test.ts)
exercise committed roles, replay, worker transfer and incompatible demands.
