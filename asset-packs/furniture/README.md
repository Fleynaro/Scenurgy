# Indoor furniture

[Asset packs](../README.md) · [Builder requirements](AGENTS.md) · [Inventory](../../docs/INDOOR_OBJECTS_CATALOG.md)

The optional [Site connector](site-stock.ts) exposes seven independent offers: `furnish:WritingDesk`, `furnish:LeafTable`, `furnish:SpindleChair`, `furnish:Stool`, `furnish:PanelBed`, `furnish:LinenChest` and `furnish:Bookcase`. Local period, richness and palette drive the existing Workshop controls and the native support ports remain authoritative. See [furnishing a measured room](../levels/site/README.md).

The optional [silvered storage connector](site-mirror.ts) selects a
separate `furnish` 1.2.0 edition: the seven original offers plus a
[Dressing table](tables/dressing-table/README.md) with a closed drawer
bank (`site:Storage`). It varies joinery, drawer count, mirror width and
finish with the local palette, not a fixed era. Its opaque mirror glass
can share a material page with transmissive architectural glass. This is
an alternative to the tabletop edition, not an automatic upgrade. See the
[cold signed daylight check](../../tests/integration/settlement/site-glazing.test.ts).

Furniture owns independently configurable seating, bedding, work surfaces, storage, and room fixtures. The [versioned stock API](catalog/README.md) supplies physical construction evidence and a separate [Gallery](gallery.ts) projection. The pack is additive: historical recipes in the Interior pack retain their existing types and pins.

The [standalone joinery installations](world/README.md) support independently addressed moving stock in Models and dedicated Worlds. Their tilt, slide and lid controls do not modify historical signed Site offers or grant actor seating.

Start with [seating](seating/README.md). Each item's README documents its low-level controls, editable examples, actual LOD measures and generated screenshots. Selection in the Gallery is not approval to place that model in a World.

[Rest and sleep furniture](lounge/README.md) adds sofas, beds and light suspension frames.

[Tables and work surfaces](tables/README.md) includes desks, dining formats and other measured supports.

[Storage furniture](storage/README.md) covers independently configurable closed and open compartments.

[Room fittings](fittings/README.md) covers independent mounted or freestanding supports and accessories.

## Native Models review

The cards share one matte studio floor. The camera fits real indexed bounds; the floor is not part of any chair, joint, support or contact shape. Inspect upholstery under the key light: HD can resolve an extra band of yarn without subdividing the seat or changing its LOD.

![Rocking chair · Porch in the shared studio](seating/rocking-chair/context.jpg)

[50 capture recipes](context-review.json) · 50 cards. The frames use Chromium and Babylon at 1536 × 864, HD, live lighting and the selected geometry LOD. The largest subject in this set has 13,680 triangles. The maximum observed scene draw count was 6. These are still-frame observations on a software GPU, not a device frame-rate guarantee.

From the repository root, pass a **new** output directory:

```sh
node tools/provider-fixtures/asset-review.mjs review-furniture asset-packs/furniture/context-review.json
```

Inspect each resulting image before replacing the corresponding documentation image. The generated report records the actual camera, geometry and renderer settings. HD controls sampling and material detail independently from geometry. Only the HD captures in this section and the corresponding builder reviews use this setup. Documentation images are never model textures.
