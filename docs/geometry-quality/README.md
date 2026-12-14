# Geometry quality reviews

[Project](../../README.md) · [Device and geometry quality policy](../../asset-packs/AGENTS.md#10-device-budgets-and-geometry-quality)

The Models toolbar reports **LOD** (distance), **Geometry** (mesh budget), and
**Rendering quality** (material and shading) independently. A builder can keep
the same geometry for more than one setting. Fine measurements belong to a
specific fixed camera, material quality and configuration, not an entire pack.
The presence of an adjustable card does not imply richer detail in every
subassembly or at Far.

`node node_modules/vite-node/vite-node.mjs tools/gallery-geometry-audit.ts`
lists the installed adjustable and fixed cards by pack without building them.
Use it to find unreviewed candidates; it does not prove quality, runtime
behavior or speed. Review at the intended viewing distance. Work on visible
silhouettes and fitted components before raising tessellation across a whole
model.

## Native comparison sets

- [Household objects](indoor-props/README.md)
- [Motorcycle windshield and pressed trim](../../asset-packs/vehicles/motorcycles/README.md)
- [Y-wing instrument banks](../../asset-packs/star-wars/spacecraft/ships/y-wing/README.md) and [X-wing pilot station](../../asset-packs/star-wars/spacecraft/ships/x-wing/README.md)
- [Broadside casing and trim](../../asset-packs/star-wars/props/invisible-hand/broadside-deck/station/README.md)
- [Jedi Temple cargo case](../../asset-packs/star-wars/levels/jedi-temple/hangar/cargo-case/README.md#inspection-geometry)
- [Cast and formed utility stock](../../asset-packs/utilities/README.md)

## Catalogue pass: hard surfaces

The discovery snapshot before this pass exposed Geometry on 177 of 432 cards.
The added cards cover three Broadside displays, the Jedi Temple cargo case and
hangar pendant, and eight Utilities fixtures. Standard or Eco keeps low-cost
representations; the close-up paths refine contours and authored components.
The remaining fixed cards are candidates for visual review, not confirmed
defects. A low triangle count alone doesn't make a model a candidate.

## Catalogue pass: streets, transit, public spaces and Theed

Geometry is exposed on 221 of 432 Models cards after this pass, up from 190.
The new cohort comprises 9 Streetscape cards, 8 Transit Fixtures cards,
8 Public Space cards and 6 standalone Theed Palace furnishings.

- [Street lamp with pressed canopy and prismatic diffuser](../../asset-packs/streetscape/construction/README.md#inspection-geometry)
- [Station and harbour fittings](../../asset-packs/transit-fixtures/README.md)
- [Public plaza fixtures and curved fountain streams](../../asset-packs/public-space/README.md)
- [Theed Palace furniture, vessels and lamps](../../asset-packs/star-wars/props/theed-palace/README.md)

These settings refine close inspection. Standard and distant profiles stay
stable, and native signed physical recipes are unchanged. Exact capture
costs are fixture-specific; linked moving surfaces can add retained draws
even if the provider's material batch count is unchanged.
