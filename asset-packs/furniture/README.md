# Indoor furniture

[Asset packs](../README.md) · [Builder requirements](AGENTS.md) · [Inventory](../../docs/INDOOR_OBJECTS_CATALOG.md)

Furniture owns independently configurable seating, bedding, work surfaces, storage, and room fixtures. The [versioned stock API](catalog/README.md) supplies physical construction evidence and a separate [Gallery](gallery.ts) projection. The pack is additive: historical recipes in the Interior pack retain their existing types and pins.

Models supports independently addressed tilt, slide and lid controls on compatible furniture. These controls move the built geometry without regenerating it. Actor seating and Vector World interaction are not claimed.

Start with [seating](seating/README.md). Each item's README documents its low-level controls, editable examples, actual LOD measures and generated screenshots. Selection in the Gallery is not approval to place that model in a World.

[Rest and sleep furniture](lounge/README.md) adds sofas, beds and light suspension frames.

[Tables and work surfaces](tables/README.md) includes desks, dining formats and other measured supports.

[Storage furniture](storage/README.md) covers independently configurable closed and open compartments.

[Room fittings](fittings/README.md) covers independent mounted or freestanding supports and accessories.

## Geometry inspection

In Models select **Near**, keep the material setting fixed, then switch
**Geometry** between Eco, Standard, High and Ultra. Eco uses simpler turns
and edge rolls; Standard is the ordinary build. Mid, Far and pinned World
geometry do not change. This control never replaces the design dials.

- Upholstered pads with broad seats gain a recessed cloth join in the
  cushion itself. Vertical side panels do not get a seat seam.
- Rolled circular and elliptical edges keep their support planes. Turned
  posts gain shoulders at the two beads without moving the foot or top.
  Broad discs use 16 / 32 / 48 / 72 stations; shafts use 8 / 12 / 16 / 20.
- Before cutting High or Ultra stock, the workshop counts the exact faces.
  If an edit exceeds the 48,000-triangle lease, it uses the next affordable
  tier across the entire piece. **Geometry (budget limit)** reports the
  fallback. No drawer, handle, support or control is sacrificed.

First preset in Models, Near, subject triangles only:

| Article | Eco | Standard | High | Ultra |
| --- | ---: | ---: | ---: | ---: |
| Armchair | 1,280 | 3,168 | 5,648 | 9,264 |
| Pedestal table | 928 | 2,752 | 6,720 | 12,032 |
| Sofa | 1,824 | 4,656 | 11,936 | 21,088 |

The Duchess canopy bed, Victorian crib and Apothecary dresser currently
step down from Ultra to High. Run
`npm exec vitest run tests/integration/assets/furniture-geometry-quality.test.ts`
to check tier costs, cuts, surface ownership and live controls.

### Close-up comparison

Each Babylon/Chromium pair uses one camera, the first preset, Near LOD, HD
materials and the same studio lighting. Compare the outline, edge highlights
and the fabric join where it wraps around the cushion.

| Standard | Ultra |
| --- | --- |
| ![armchair · standard](../../docs/geometry-quality/furniture/armchair-standard.jpg) | ![armchair · ultra](../../docs/geometry-quality/furniture/armchair-ultra.jpg) |
| ![pedestal table · standard](../../docs/geometry-quality/furniture/pedestal-table-standard.jpg) | ![pedestal table · ultra](../../docs/geometry-quality/furniture/pedestal-table-ultra.jpg) |

| Article | Geometry | Triangles | Geometry bytes | Subject draws | Scene draws |
| --- | --- | ---: | ---: | ---: | ---: |
| armchair | standard | 3168 | 74784 | 5 | 6 |
| armchair | ultra | 9264 | 196032 | 5 | 6 |
| pedestal table | standard | 2752 | 61632 | 3 | 4 |
| pedestal table | ultra | 12032 | 240192 | 3 | 4 |

These are stills, not frame-time estimates. Reproduce the [1024 × 576 views](../../docs/geometry-quality/furniture/plan.json) in a new output directory:

```sh
SCENURGY_REVIEW_WIDTH=1024 SCENURGY_REVIEW_SCOPED=1 node tools/provider-fixtures/asset-review.mjs review-furniture-geometry docs/geometry-quality/furniture/plan.json
```

## Material inspection

Wood and inset faces use physically scaled timber. **Grain / weave contrast** changes
pigment, roughness and relief together without changing pitch, colour selection,
polish or geometry. Set it to zero for a smooth swatch. Fittings use brushed metal;
a transmitting pane remains distinct from an opaque silver-backed mirror.
[Material quality](../../apps/client/gallery/rendering/README.md#physical-stock-for-built-surfaces)
controls sampling independently of LOD. Existing textile detail is omitted at Far.

![HD · Vertical grain on spindles and horizontal seat slats](../../docs/materials-hd/rocking-chair.jpg)

[Reproduce these HD material views](../../docs/materials-hd/README.md) · 1024 × 576, independent of the catalogue review below.

## Native Models review

The cards share one matte studio floor. The camera fits real indexed bounds; the floor is not part of any chair, joint, support or contact shape. Inspect upholstery under the key light: HD can resolve an extra band of yarn without subdividing the seat or changing its LOD.

![Rocking chair · Porch in the shared studio](seating/rocking-chair/context.jpg)

[50 capture recipes](context-review.json) · 50 cards. The frames use Chromium and Babylon at 1536 × 864, HD, live lighting and the selected geometry LOD. The largest subject in this set has 13,680 triangles. The maximum observed scene draw count was 6. These are still-frame observations on a software GPU, not a device frame-rate guarantee.

From the repository root, pass a **new** output directory:

```sh
node tools/provider-fixtures/asset-review.mjs review-furniture asset-packs/furniture/context-review.json
```

Inspect each resulting image before replacing the corresponding documentation image. The generated report records the actual camera, geometry and renderer settings. HD controls sampling and material detail independently from geometry. Only the HD captures in this section and the corresponding builder reviews use this setup. Documentation images are never model textures.
