# Wardrobe

[All asset packs](../README.md) · [Public providers and outfits](wearables.ts) · [Geometry checks](../../tests/integration/assets/equipment-packs.test.ts)

Choose **City commuter** on a human for all six pieces or **Off duty** for the tee, trousers and trainers. Both presets expand into independent selections. Remove a jacket without changing the tee; swap the trainers for a boot from another provider. Each builder declares its controls and material defaults at source.

- [City](city/README.md): skinned textiles, garment openings and footwear.
- [Gaiters](gaiters/README.md): open calf sleeves over exposed skin or trousers, with independent bindings and inlaid tape.
- [Travel](travel/README.md): a fitted daypack and shoulder straps.
- [Eyewear](eyewear/README.md): glasses with separate frame and lens surfaces.

The package imports only the SDK. Its registration surface is `@scenurgy/wardrobe-pack/wearables`. No body implementation or gallery registry is involved. Fit inputs use metres in the body's bind frame, +X towards the wearer's left, +Y up, +Z forward. [Notions](notions.ts) holds the shared cloth finishes and geometry queries. Skin weights stay on the caller's rig. Rigid additions follow declared joints. The runtime namespaces individual surface ranges by item ID; material batches are not picking identities.

Run `npx vitest run tests/integration/assets/equipment-packs.test.ts` at the repository root. A five-view bind-pose review of the assembled City commuter human measured 49,572 / 24,175 / 7,384 triangles including the body at near / mid / far. These are reference samples, not ceilings for all morphologies or mobile performance claims. The tests inspect emitted triangle winding and pick ranges, not animated cloth collisions or optical visibility in World.
