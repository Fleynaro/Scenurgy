# First-party asset packs

[Engine root](../README.md) · [Asset SDK](../packages/asset-sdk/README.md) · [Vector world generation](generation/README.md)

The [pack organization guide](ORGANIZATION.md) defines module ownership, public entry points and compatibility rules for new and updated builders.

The [model library](../apps/client/gallery/README.md) discovers trusted pack-owned Gallery entries. Each builder owns its typed parameter examples. The [Buildings](buildings/README.md), [Furniture](furniture/README.md), [Nature](nature/README.md), [Star Wars](star-wars/README.md) and [Vehicles](vehicles/README.md) guides describe their models and inspection workflows. Keep optional preview imports outside the generation registry.

These workspaces own reusable procedural content and authored resources. Engine code consumes the public SDK and registers only explicitly authorized pack exports. Packs do not depend on a live World, client view or renderer. The [base pack](base/README.md) supplies reusable geometry rather than preview models.

The [Vehicles pack](vehicles/README.md) groups transport builders by family. Its first family, [automobiles](vehicles/automobiles/README.md), supplies a configurable modern road vehicle. Its [28 examples](vehicles/automobiles/showroom.jpg) cover nine body profiles with independent trim, lighting, tyre, cabin and paint controls. It has no setting restriction once admitted.

The [Star Wars pack](star-wars/README.md) supplies four configurable capital ships of type `star-wars:Cruiser`. [Arclight](star-wars/spacecraft/ships/cruiser/README.md) has a split prow, [Venator](star-wars/spacecraft/ships/venator/README.md) has twin bridges, and the Providence-class [Invisible Hand](star-wars/spacecraft/ships/invisible-hand/README.md) has a lateral hangar beneath a tall command spire. The [Millennium Falcon](star-wars/spacecraft/ships/millennium-falcon/README.md) uses the YT-1300 design of type `star-wars:Freighter`. The [LAAT/i](star-wars/spacecraft/ships/laat/README.md) supplies a configurable troop transport of type `star-wars:Gunship`. The [Munificent-class star frigate](star-wars/spacecraft/ships/munificent/README.md) introduces `star-wars:Frigate` with variable transverse wings and paired fins. The [Imperial Star Destroyer](star-wars/spacecraft/ships/star-destroyer/README.md) has a single command tower above its wedge-shaped hull and a hangar opening on the underside. All seven ships serve both the model library and the runtime registry.

The [Death Star](star-wars/spacecraft/stations/death-star/README.md) adds a separate `star-wars:BattleStation` type to the same setting. Its two sliders vary the construction front and the dish position independently.

The [Cosmos pack](cosmos/README.md) supplies planets, rings, asteroids, comets, stars, star sky, galaxies, nebulae and editable space layouts in the Asset Browser. Ready-made space examples open without terrain or World mutation.

The [nature pack](nature/README.md) owns deterministic environment construction. Its first terrain kernel samples frame-space relief independently of chunk completion order.

The [settlement pack](settlement/README.md) owns bounded single-frame ground-route alignment, including full-width protected areas and fixed approach headings.

## Registering a contributor

Individual assets supply typed builder inputs, generated geometry and model
examples. A builder can be used in the Asset Browser independently of the world
generator. To make it available to the world generator, provide a typed offer
in the [generation resolver](generation/resolver/README.md). Register compatible
classes and validate the generated footprint and representation. A runtime
request string never becomes an import path. The planner determines placement;
a provider builds the requested local object.

The [Buildings pack](buildings/README.md) groups architectural builders. [Houses](buildings/houses/README.md) owns the private house parameter schema and construction geometry, including independent style weights.

The [Russia pack](russia/README.md) supplies regional housing systems with editable construction, ageing and renovations. Its Models cards and standalone SDK operations do not install city planning rules.

The [Characters pack](characters/README.md) owns a continuous adult body and face schema with independent clothing choices. Motion and facial controls apply to a live preview instance.

The [Wardrobe pack](wardrobe/README.md) adds independent everyday wearables. The [Star Wars patrol pack](star-wars/equipment/patrol/README.md) uses the same equipment contract for helmet and armour fitting, including compatible blended bodies.

The [Atmosphere pack](atmosphere/README.md) supplies a read-only, time-seekable observer field. Unlike a physical builder it cannot manufacture a weather observation, contact surface or placement fact.

The [Animations pack](animations/README.md) owns procedural movement. Its examples use the Asset Browser and the current actor rig. A motion provider can be installed independently of any specific geometry builder.

The [Imported Animation Clips](animations-clips/README.md) pack hosts licensed captured and authored motion as composable clips for the same Studio human, independently from the procedural Animations pack.

- [Animals](animals/README.md): procedural skinned anatomy, local clothing and rigged Gallery studies.
  [Levels](levels/README.md) owns multistorey shell layout: authored port relationships and aggregate room demand share one metre-based spatial search.

- [Indoor props](indoor-props/README.md): reusable, editable household objects with item-level geometry and render evidence.

- [Furniture](furniture/README.md): room-scale fittings with composable construction and separate versioned providers.

- [Routes](routes/README.md): metric route frames, checked endpoints, and [bridge and viaduct builders](routes/bridges/README.md).

- [Streetscape](streetscape/README.md): modular roadside fittings, including [fences and gates](streetscape/fence/README.md).

- [public-space](public-space/README.md): editable civic landmarks and park, play and sport objects.

- [transit-fixtures](transit-fixtures/README.md): independent station, passenger, garage and harbor objects.

- [Utilities](utilities/README.md): individual public-service fittings, access points and housings.
- [Rural stock](rural-stock/README.md): standalone supplies and small structures for working countryside.
