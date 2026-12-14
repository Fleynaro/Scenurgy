# Buildings

[First-party packs](../README.md) · [Pack requirements](AGENTS.md) · [Asset SDK](../../packages/asset-sdk/README.md) · [Model library](../../apps/client/gallery/README.md)

The workspace `@scenurgy/buildings-pack` groups procedural building families. Each family owns its builder, parameters, tests, editor controls and preview images. Site planning, occupants, furniture and rendering remain separate.

## Families

- [Houses](houses/README.md) builds private homes with optional wings and empty interiors. Open **Buildings → Houses** in the model library to try the [16 presets](houses/thumbnails.jpg).
- [Apartment buildings](apartments/README.md) builds multi-unit housing from street blocks to twisting towers. Open **Buildings → Apartments** to edit the [36 presets](apartments/thumbnails.jpg) and inspect [empty floor plans](apartments/sections.jpg).
- [Commercial buildings](commercial/README.md) builds offices, trading halls and public buildings with optional stepped podiums, skybridges and empty interiors. Open **Buildings → Commercial** for [36 presets](commercial/thumbnails.jpg), [111 controls](commercial/controls.md) and [floor sections](commercial/sections.jpg).
- [Industrial buildings](industrial/README.md) builds mills, depots, hangars, factories and multi-hall plants. Open **Buildings → Industrial** for [36 presets](industrial/thumbnails.jpg), [127 controls](industrial/controls.md) and [floor sections](industrial/sections.jpg).

The renderer-independent [architecture subpath](architecture.ts) shares the building survey compiler, pane identity, entrance mechanism and opt-in damage profiles with [regional housing](../russia/README.md). A caller may provide its own type and finish vocabulary; Buildings uses the original vocabulary by default.

## Registration and compatibility

The client discovers the [installation](manifest.ts) and the [gallery](gallery.ts) once per pack. The [worker manifest](worker-assets.ts) links each exact catalog pin to its providers. The [package root](index.ts) exports the current catalog and named operations. Family-specific imports use a subpath such as `@scenurgy/buildings-pack/houses/parameters`.

Housing uses the type `buildings:House` and operation `buildings:houses`. The [edition mapping](houses/symbols.ts) retains the original `houses:residential` operation for worlds pinned to the Houses 1.0 and 1.1 catalogs. The variation key remains stable. The [gallery card](houses/gallery.ts) accepts the previous `houses/residential` key for bookmarks, favorites and settings. New exports use `buildings/houses`.

Run `npm run test:builder -- --provider house` for entrance and glazing probes. The [integration suite](../../tests/integration/assets/house.test.ts) checks exact catalog digests, worker discovery, cold replay, geometry and resource rejection. The [browser suite](../../tests/browser/house.spec.ts) exercises the picker, cutaways and migration of saved settings.

Buildings 1.1 adds `buildings:ApartmentBuilding` with `buildings:apartments`. The unchanged 1.0 catalog remains installed for replay and does not expose the new provider. Both use the same Houses operation and variation key. The [apartment design controls](apartments/parameters.ts) live in this pack, independently of World planning.

[Static construction](construction.ts) compiles storey-based surveys into stable part and surface records, support and entry contracts, contact boxes and measured LOD budgets. The apartment operation supplies its unchanged physical stock and appearance roles to this shared compiler.

Buildings 1.2 publishes the `buildings:CommercialBuilding` type and `buildings:commercial` operation. Edition 1.1 retains both residential operations and their original catalog digest. The [commercial registry tests](../../tests/integration/assets/commercial.test.ts) cover catalog resolution and cold reconstruction.

Buildings 1.3 adds `buildings:IndustrialBuilding` with `buildings:industrial`. The 1.2 edition retains its commercial and residential operations. Run `npm run test:builder -- --provider industrial` for cold reconstruction, openings, transfers and edition checks. See the [industrial review](industrial/verification.md) for three-level costs, captures and resource limits.

## Use in a generated world

The [Vector World building catalog](../generation/resolver/README.md) adapts these
same native housing, apartment, commercial and industrial families. It maps a requested
class, scoped styles, seed and measured parcel dimensions to the ordinary editable
controls. A completed building reports its native bounds and effective parameters; the
generator owns fit and placement while Models can still inspect every family independently.
