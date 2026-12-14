# Indoor props

[Pack guide](../README.md) · [Indoor inventory and scope](../../docs/INDOOR_OBJECTS_CATALOG.md) · [Builder requirements](AGENTS.md)

This pack owns loose and mounted indoor objects distinct from room-scale furniture. The model library discovers the pack's trusted Gallery entry. Per-item presets are ordinary editable assignments; parts, materials, styles and eras do not select separate engines. These builders may expose independently inspectable construction evidence, but the Gallery entry does not grant World placement.

## Kitchen

[Kettle](kitchen/kettle/README.md) · [Saucepan](kitchen/saucepan/README.md) · [Frying pan](kitchen/frying-pan/README.md) · [Stockpot](kitchen/stockpot/README.md) · [Colander](kitchen/colander/README.md) · [Cutting board](kitchen/cutting-board/README.md) · [Rolling pin](kitchen/rolling-pin/README.md) · [Whisk](kitchen/whisk/README.md) · [Ladle](kitchen/ladle/README.md) · [Grater](kitchen/grater/README.md)

Each item folder records defaults, parts, geometry budgets, actual generated images and a reproducible viewer link. `npm exec vitest run tests/integration/assets/homewares.test.ts` checks the registered construction contracts and held-out combinations.

## Additional categories

[Tableware](tableware/README.md) · [Electronics](electronics/README.md) · [Workshop](workshop/README.md) · [Appliances](appliances/README.md)

[Housekeeping](housekeeping/README.md) · [Bathroom](bath/README.md)

[Lighting](lighting/README.md)

[Decor](decor/README.md) · [Soft goods](soft-goods/README.md)

[Office objects](office/README.md)

## Material inspection

A tool or kettle can mix moulded polymer, rolled metal, timber, rubber and glass
in one model. Ceramics and enamel retain their own polish, a sponge uses a
separate cut-cell treatment, and practical lamps keep their original emission.
[Material quality](../../apps/client/gallery/rendering/README.md#physical-stock-for-built-surfaces)
changes eligible surfaces without rebuilding geometry. Labels, mirrors and
botanical details retain their own finishes, not a coat of housing material.

![HD · Enamel, timber and metal on the kettle](../../docs/materials-hd/kettle.jpg)

![HD · Radio housing, grille and dial detail](../../docs/materials-hd/radio.jpg)

[Reproduce these HD material views](../../docs/materials-hd/README.md) · 1024 × 576, independent of the catalogue review below.

## Native Models review

Tableware, workshop stock and soft goods share the same matte studio. Flat objects are viewed more steeply than tall ones. Wall and ceiling fittings omit the horizontal receiver. Look up into the pendant to see its lenses. A powered fixture contributes one live preview light at the centre of the indexed emitting surfaces, with intensity scaled by the square of its uniform scale. Decorative LEDs and appliance displays do not light the set. Switch brightness to zero to check the unlit finish.

![Kettle · Lagoon enamel in the shared studio](kitchen/kettle/context.jpg)

[100 capture recipes](context-review.json) · 100 cards. The frames use Chromium and Babylon at 1536 × 864, HD, live lighting and the selected geometry LOD. The largest subject in this set has 11,080 triangles. The maximum observed scene draw count was 9. These are still-frame observations on a software GPU, not a device frame-rate guarantee.

From the repository root, pass a **new** output directory:

```sh
node tools/provider-fixtures/asset-review.mjs review-indoor-props asset-packs/indoor-props/context-review.json
```

Inspect each resulting image before replacing the corresponding documentation image. The generated report records the actual camera, geometry and renderer settings. HD controls sampling and material detail independently from geometry. Only the HD captures in this section and the corresponding builder reviews use this setup. Documentation images are never model textures.
