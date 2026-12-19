# Wardrobe

[All asset packs](../README.md) · [Public providers and outfits](wearables.ts) · [Geometry checks](../../tests/integration/assets/equipment-packs.test.ts)

Choose **City commuter** on a human for all six pieces or **Off duty** for the tee, trousers and trainers. Both presets expand into independent selections. Remove a jacket without changing the tee; swap the trainers for a boot from another provider. Each builder declares its controls and material defaults at source.

In [Outfit](../../apps/client/gallery/README.md#retained-outfit-body), **Remove** drops the selected provider, not the actor. While any layer remains, an unchanged body reuses its neutral rig and refits the remaining layers. The [installed-provider matrix](../../tests/integration/assets/retained-wardrobe.test.ts) checks the actual indexed skin draws before and after removing each piece.

- [City](city/README.md): skinned textiles, garment openings and footwear.
- [Gaiters](gaiters/README.md): open calf sleeves over exposed skin or trousers, with independent bindings and inlaid tape.
- [Travel](travel/README.md): a fitted daypack and shoulder straps.
- [Eyewear](eyewear/README.md): glasses with separate frame and lens surfaces.

The package imports only the SDK. Its registration surface is `@scenurgy/wardrobe-deprecated-pack/wearables`. No body implementation or gallery registry is involved. Fit inputs use metres in the body's bind frame, +X towards the wearer's left, +Y up, +Z forward. [Notions](notions.ts) holds the shared cloth finishes and geometry queries. Skin weights stay on the caller's rig. Rigid additions follow declared joints. The runtime namespaces individual surface ranges by item ID; material batches are not picking identities.

Run `npx vitest run tests/integration/assets/equipment-packs.test.ts` at the repository root. A five-view bind-pose review of the assembled City commuter human measured 49,572 / 24,175 / 7,384 triangles including the body at near / mid / far. These are reference samples, not ceilings for all morphologies or mobile performance claims. The tests inspect emitted triangle winding and pick ranges, not animated cloth collisions or optical visibility in World.

## Native Models review

Each card uses the registered, fitted body. The daypack is seen from behind, eyewear at eye level and footwear near the floor. These camera poses belong to the capture plan only; they do not pin a pose or replace the independent outfit controls.

![Passage • daypack · Fjord in the shared studio](travel/context-backpack.jpg)

[7 capture recipes](context-review.json) · 7 cards. The frames use Chromium and Babylon at 1536 × 864, HD, live lighting and the selected geometry LOD. The largest subject in this set has 43,356 triangles. The maximum observed scene draw count was 24. These are still-frame observations on a software GPU, not a device frame-rate guarantee.

From the repository root, pass a **new** output directory:

```sh
node tools/provider-fixtures/asset-review.mjs review-wardrobe asset-packs/wardrobe-deprecated/context-review.json
```

Inspect each resulting image before replacing the corresponding documentation image. The generated report records the actual camera, geometry and renderer settings. HD controls sampling and material detail independently from geometry. Only the HD captures in this section and the corresponding builder reviews use this setup. Documentation images are never model textures.
