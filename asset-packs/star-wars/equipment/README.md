# Star Wars equipment

[Star Wars pack](../README.md) · [Wearables entry point](../wearables.ts)

[Classic stormtrooper](classic/README.md) and [Polar patrol](patrol/README.md) supply independently fitted cosmetic pieces. Outfit presets are lists of existing wearable IDs; neither the category nor its path changes those IDs.

## Native Models review

The studio is inherited from the fitted body. These are the individual editable providers on that wearer, not a merged costume or a separate geometry copy. The diagnostic camera is selected by attachment region; the ordinary Models view still fits the whole outfit.

![Patrol • panoramic helmet · Polar patrol in the shared studio](patrol/context-helmet.jpg)

[19 capture recipes](context-review.json) · 19 cards. The frames use Chromium and Babylon at 1536 × 864, HD, live lighting and the selected geometry LOD. The largest subject in this set has 44,316 triangles. The maximum observed scene draw count was 32. These are still-frame observations on a software GPU, not a device frame-rate guarantee.

From the repository root, pass a **new** output directory:

```sh
node tools/provider-fixtures/asset-review.mjs review-star-wars asset-packs/star-wars/equipment/context-review.json
```

Inspect each resulting image before replacing the corresponding documentation image. The generated report records the actual camera, geometry and renderer settings. HD controls sampling and material detail independently from geometry. Only the HD captures in this section and the corresponding builder reviews use this setup. Documentation images are never model textures.
