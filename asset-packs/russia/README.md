# Russia

[First-party packs](../README.md) · [Authoring rules](AGENTS.md) · [Asset SDK](../../packages/asset-sdk/README.md) · [Models](../../apps/client/gallery/README.md)

Open **Models → Russia** and select a builder category. Each builder represents a construction system, not a list of fixed replicas. Pick an example, edit the dimensions and finishes, and change the seed to vary repairs, glazing and other repeated details. The labels describe construction, not an attribution to a specific official design series.

Sealed window panes use the [same aperture projection](../buildings/surface.ts) as Buildings. Shops and stair landings can override residential glazing on the same elevation; mixed-use Historic and Civic-commercial facades expose separate ground and upper occupancies. Broken lights, transparent hall glass and damage inspections do not receive fictional rooms.

## Third-party asset data

The separate **[VAZ-2105 · Survey](automobiles/vaz-2105-survey/README.md)** uses
[matthew0451’s adapted model](https://sketchfab.com/3d-models/vaz-2105-bce15209fa0449deb88950c5965540eb),
[CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/). **Non-commercial only.**
See the [geometry license and list of changes](automobiles/vaz-2105-survey/LICENSE.md)
before sharing a build or exporting the car. This notice applies to that model,
not the independent automotive code or the original VAZ family.

## Families

- [ЗИЛ · ЗИС и ЗИЛ](automobiles/zil/README.md): regional trucks from split-screen cabs to late 6×4 haulage, tippers and fire appliances.

- [Automobiles / Автомобили](automobiles/README.md): [VAZ-2104 through VAZ-2107](automobiles/vaz-2105/README.md), one shared saloon and estate builder, and a separate front-drive [VAZ-2108 Samara](automobiles/vaz-2108/README.md) hatchback. Includes cockpit, engine compartment, boot, drive and damage fixtures.

- [Khrushchyovka / Хрущёвка](khrushchyovka/README.md): walk-up sections, stair strips, projecting balconies, panel, plaster or masonry finishes, flat or pitched roofs.
- [Brezhnevka / Брежневка](brezhnevka/README.md): taller lift blocks and towers with per-section offsets, projecting or recessed loggias, service roofs and shopfronts.
- [Stalinka / Сталинка](stalinka/README.md): masonry and plaster facades with ornamental bays, cornices, articulated corners and pitched roofs.
- [Izba / Деревянная изба](izba/README.md): crossed log tails, boarded timber or a masonry lower level, carved windows, shutters and editable roof settlement.
- [Historic urban house / Исторический городской дом](historic/README.md): merchant mansions, long institutional fronts and apartment houses with curved lights, balconies, domed corner oriels and separate condition controls.
- [Orthodox church / Православный храм](church/README.md): adjustable nave, apses, domes, belfries, arcades, stairways and connected compounds in **Sacred architecture**.
- [Saint Basil’s Cathedral / Покровский собор](saint-basil/README.md): a separately configurable landmark with polychrome crowns, belfry, porches and paired doors in **Sacred architecture**.
- [Shopping centre / Торговый центр](shopping-centre/README.md): district shops, bowed glazed entrances, multi-wing malls, modular tenant signs and loading bays in **Commercial buildings**.
- [Television tower / Телевышка](tv-tower/README.md): configurable steel lattices, concrete cores, service decks, beacons and antenna arrays in **Communications**.
- [Theatre / Театр](theatre/README.md): composable porticoes, vestibules, stagehouse volumes and articulated entrances in **Public buildings**.
- [Urban civic and commercial buildings / Городские общественно-деловые здания](civic-commercial/README.md): office, administration and hotel volumes assembled from adjustable podiums, loggias, arcades, punched lights and curtain walls in **Public and commercial buildings**.
- [Skyscrapers / Небоскрёбы](skyscrapers/README.md): one to three towers with curved, rotating or displaced floor plates, glass curtains, oval recesses, roof cuts, crowns and a shared podium in **Public and commercial buildings**.

## Integration boundary

The [public package](index.ts) exports the operation catalog and typed providers. [Models discovery](gallery.ts) consumes editable cards separately. No site rule, archived world pin or vector generator is modified. Installing these providers in a simulation requires an explicit host registration and verified contracts; this pack does not silently populate cities.

1. Each family declares its own part vocabulary, parameter domains, physical substrates and deterministic survey. Shared [field constructors](fields.ts) describe _controls_, not building styles.
2. [Wall coordinates](elevation.ts) convert horizontal offset, elevation and outward depth into right-handed metres. A local +Z pane normal always faces outdoors. The [shared Buildings entry point](../buildings/architecture.ts) provides the same measured construction, support, pane and mechanism logic used by first-party architecture. Material batches keep the original semantic ranges.
3. The [provider lifecycle](provider.ts) prepares a signed, bounded recipe across three geometry levels and builds only the requested level. It honours cancellation, site bounds, the SDK's record limits and drawing budgets. Projections exceeding an SDK limit are not silently coarsened. The static support contract is not a claim of runtime navigation or damage in a saved World.
4. The [Models projection](architecture.ts) uses one already-culled survey. It adds intrinsic tint by paint lot, pane keys, real leaf controls where declared, and optional inspection-only fracture responses for actual physical components. Only the builder may nominate closed occupied cores. Terrain, lighting and material quality belong to the shared [Babylon display](../../apps/client/gallery/rendering/README.md).
