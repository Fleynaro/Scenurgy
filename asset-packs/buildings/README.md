# Buildings

[First-party packs](../README.md) · [Pack requirements](AGENTS.md) · [Asset SDK](../../packages/asset-sdk/README.md) · [Model library](../../apps/client/gallery/README.md)

The workspace `@scenurgy/buildings-pack` groups procedural building families. Each family owns its builder, parameters, tests, editor controls and preview images. Site planning, occupants, furniture and rendering remain separate.

For the main building families each intact sealed facade opening carries its [occupancy and a deterministic chart](surface.ts). Commercial uses follow the `purpose` pin, not the preset name. Houses and apartments use residential rooms, and industrial panes use service spaces. This shared projection adds no meshes, physical rooms or colliders. Actual interiors, see-through glazing and damage inspections take precedence.

## Families

- [Permanent circus](circus/README.md) includes an optional walkable ring, terraces and dressing rooms.

- [Houses](houses/README.md) builds private homes with optional wings and empty interiors. Open **Buildings → Houses** in the model library to try the [16 presets](houses/thumbnails.jpg).
- [Merchant frontage](merchant/README.md) supplies period shop houses, coaching inns and independent stalls for the world generator. These are exterior assets, not additional house presets or gallery cards.
- [Masonry hilltown](masonry-town/README.md) builds tiled compact dwellings, raised public loggias and graded shaded courts for medieval exterior scenes.
- [Apartment buildings](apartments/README.md) builds multi-unit housing from street blocks to twisting towers. Open **Buildings → Apartments** to edit the [36 presets](apartments/thumbnails.jpg) and inspect [empty floor plans](apartments/sections.jpg).
- [Commercial buildings](commercial/README.md) builds offices, museums and public buildings, including open trading passages and neighbourhood sports halls. Open **Buildings → Commercial** for [40 presets](commercial/thumbnails.jpg), [125 controls](commercial/controls.md) and [floor sections](commercial/sections.jpg).
- [Industrial buildings](industrial/README.md) builds mills, depots, hangars, factories and multi-hall plants. Open **Buildings → Industrial** for [36 presets](industrial/thumbnails.jpg), [127 controls](industrial/controls.md) and [floor sections](industrial/sections.jpg).
- [Thermal station](thermal/README.md) assembles power halls, stack and cooling yards as an independent site.
- [Refinery](refinery/README.md) combines process rows, vessel courts and separately mounted industrial halls around a service loop.

The renderer-independent [architecture subpath](architecture.ts) shares the building survey compiler, pane identity, entrance mechanism and opt-in damage profiles with [regional housing](../russia/README.md). A caller may provide its own type and finish vocabulary; Buildings uses the original vocabulary by default.

## Registration and compatibility

The client discovers the [installation](manifest.ts) and the [gallery](gallery.ts) once per pack. The [worker manifest](worker-assets.ts) links each exact catalog pin to its providers. The [package root](index.ts) exports the current catalog and named operations. Family-specific imports use a subpath such as `@scenurgy/buildings-pack/houses/parameters`.

Housing uses the type `buildings:House` and operation `buildings:houses`. The [edition mapping](houses/symbols.ts) retains the original `houses:residential` operation for worlds pinned to the Houses 1.0 and 1.1 catalogs. The variation key remains stable. The [gallery card](houses/gallery.ts) accepts the previous `houses/residential` key for bookmarks, favorites and settings. New exports use `buildings/houses`.

Run `npm run test:builder -- --provider house` for entrance and glazing probes. The [integration suite](../../tests/integration/assets/house.test.ts) checks exact catalog digests, worker discovery, cold replay, geometry and resource rejection. The [browser suite](../../tests/browser/house.spec.ts) exercises the picker, cutaways and migration of saved settings.

Buildings 1.1 adds `buildings:ApartmentBuilding` with `buildings:apartments`. The unchanged 1.0 catalog remains installed for replay and does not expose the new provider. Both use the same Houses operation and variation key. The [apartment design controls](apartments/parameters.ts) live in this pack, independently of World planning.

[Static construction](construction.ts) compiles storey-based surveys into stable part and surface records, support and entry contracts, contact boxes and measured LOD budgets. The apartment operation supplies its unchanged physical stock and appearance roles to this shared compiler.

Buildings 1.2 publishes the `buildings:CommercialBuilding` type and `buildings:commercial` operation. Edition 1.1 retains both residential operations and their original catalog digest. The [commercial registry tests](../../tests/integration/assets/commercial.test.ts) cover catalog resolution and cold reconstruction.

Buildings 1.3 adds `buildings:IndustrialBuilding` with `buildings:industrial`. The 1.2 edition retains its commercial and residential operations. Run `npm run test:builder -- --provider industrial` for cold reconstruction, openings, transfers and edition checks. See the [industrial review](industrial/verification.md) for three-level costs, captures and resource limits.

Buildings 1.4 appends the parts for the open market passage and neighbourhood sports hall. These are public programmes of the commercial builder, not new operators. The [worker integration test](../../tests/integration/assets/buildings-urban-edition.test.ts) compares the original 1.3 industrial catalog against its published digest, then builds the new assemblies through the 1.4 operation.

## Use in a generated world

The [Vector World building catalog](../generation/resolver/README.md) adapts these
same native housing, apartment, commercial and industrial families. It maps a requested
class, scoped styles, seed and measured parcel dimensions to the ordinary editable
controls. A completed building reports its native bounds and effective parameters; the
generator owns fit and placement while Models can still inspect every family independently.

## Close inspection: profiled joinery

All four **Buildings** cards accept Geometry separately from distance LOD
and material quality. In Models choose **Near** and compare **Standard**,
**High** and **Ultra**. Eco and Standard share the original surveyed stock.
Mid and Far always use their existing distance geometry, including on Ultra.
The selection is for Models and its flight inspection, not a new World recipe.

[Joinery](inspection.ts) works in member-local metres after the section cut.
High eases frame arrises, slopes the outer half of the sill and rounds the grip.
Ultra forms a stepped glazing bead, a drip lip and three tangent chords per
handrail quadrant. +Z faces out of the elevation; yaw and stair slope come
from the survey. Each section remains a closed solid inside the existing
contact box. The finish, surface slot and owner remain the same; no extra
glass sheet, handrail entity, doorway collision, light or draw is inserted.
When damage is on, the private survey uses the requested tier before mapping
fracture ranges. As usual, damage omits decorative room illusions on glass.

The preflight reserves at most 6 MiB above the original conservative 32-bit
index budget and stays within the 64 MiB Models limit. If needed, the inspector
reports the actual fallback: profile only members centred within 12 m or
4 m above grade, then use original stock. All 124 installed presets admitted
Near Ultra sections; one large commercial preset used the 12 m cap. All 372
Standard/Near, Ultra/Mid and Ultra/Far comparisons matched the preceding stock
buffers, surface metadata and mechanisms. These are desktop measurements,
not device timing claims.

| First preset    | Near Standard → High → Ultra triangles | Near Standard → Ultra buffer bytes | Material batches | Far triangles |
| --------------- | -------------------------------------: | ---------------------------------: | ---------------: | ------------: |
| Alpine lodge    |               13,404 → 15,560 → 19,296 |                  723,960 → 963,696 |               17 |         3,344 |
| Amber Avenue    |              44,828 → 65,280 → 105,856 |              2,420,712 → 5,349,792 |               12 |         6,618 |
| Helix Exchange  |              59,072 → 89,564 → 150,548 |              3,176,544 → 7,627,512 |               10 |         6,244 |
| Copper Junction |               34,412 → 39,796 → 49,492 |              1,843,272 → 2,456,952 |               15 |         9,334 |

Regression: `npx vitest run tests/integration/assets/buildings-joinery.test.ts tests/integration/assets/buildings-entrance-mechanisms.test.ts`.

### Babylon close-up check

Alpine lodge, seed 41017, Near, HD materials, landscape context, studio
light at intensity 1, grid off, 920 × 640. Both pairs show the existing
stock under the same light. Camera tuples are local eye XYZ, target XYZ
(metres), vertical field of view (radians). Wood still uses the existing
material projection; a new grain direction per timber was not added here.

| Detail        | Standard                                                 | Ultra                                                                       |
| ------------- | -------------------------------------------------------- | --------------------------------------------------------------------------- |
| Balcony grip  | ![Rectangular stock](previews/joinery/standard-rail.jpg) | ![Rolled upper edge](previews/joinery/ultra-rail.jpg)                       |
| Sash and sill | ![Flat window rail](previews/joinery/standard-sash.jpg)  | ![Rebated sash, glazing bar and drip edge](previews/joinery/ultra-sash.jpg) |

- Balcony: `[-3.09,4.91,8.58, -2.16,4.48,7.55, 0.46]`
- Sash: `[-1.95,1.63,6.39, -2.663,1.243,5.7, 0.50]`

### Live architectural lighting

All four Models families publish addressable brightness banks for installed
entrance/porch lamps, architectural strips, signal beacons and other real
light stock, independently of the existing door controls. The path starts
with `lighting` and the surveyed fixture type. The normalized target runs
from off to the installed, weathered rating. A fully failed bank, unlit trim
or a soffit sharing light-coloured paint is not rewired as a lamp. These are
emissive surfaces, not additional point lights or a power-grid simulation.
See [the integration checks](../../tests/integration/assets/built-emitter-banks.test.ts).

## Occupied neighbourhoods

An explicit vector pin such as `{ "classId":"commercial", "params":{"interior":true,
"purpose":"office","width":30,"depth":22,"floors":3} }` uses the ordinary
[resolver](../generation/resolver/buildings.ts) in the generation worker. Each
[registered projection](gallery.ts) runs its own decoded survey with real
openings and the normal seeded choices, then [binds stock](resident.ts) to
the emitted semantic ranges. [Houses](houses/README.md), [apartments](apartments/README.md),
[commercial](commercial/README.md) and [industrial](industrial/README.md)
document individual layout controls. Explicit unfinished frames and occupancy
conflict. Omitting the pin retains the ordinary street cost policy.

[Closed decks](apartments/interior/tiles.ts) preserve the floor plan's voids.
The bounded sweep can leave a narrow sloped rim of visual triangles next to
the facade. Only upright prisms provide walking support. Distance tiers omit
fittings then window trim while keeping actor contact and damage geometry
for occupied routes. Cost scales with occupied floors and facade bays.
Large towers can exceed page admission, even at Far. The [replay](../../tests/integration/vector/occupied-stock.test.ts)
compares all contacts across tiers, measures buffers, crosses thresholds,
ascends the first flight and damages room walls. It does not certify every
possible seed or an end-to-end route between every pair of rooms.
