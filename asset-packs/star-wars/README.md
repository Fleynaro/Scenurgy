# Star Wars setting pack

[First-party asset packs](../README.md) · [Arclight cruiser](cruiser/README.md) · [Setting content](../../docs/adr/0002-setting-content-and-first-generator.md)

This pack supplies the Arclight, an original procedural capital ship. The [manifest](worker-assets.ts) declares the host setting `star-wars:galaxy`, the `cruiser` type alias and the repeatable `star-wars:arclight-v1` design edition. The cruiser, its operation and its material and part vocabulary are eligible within that setting.

The [committed asset worker](../../apps/client/assets/committed/worker-asset-registry.ts) checks the installed manifest's version and digest before loading the [provider implementation](index.ts). The worker follows the common registration contract. Unrelated editions can read their own manifests without loading cruiser geometry. Given that registry, call `registry.open("cruiser", "star-wars:arclightCruiser", { setting: starWarsSetting })`. The [SDK operation](../../packages/asset-sdk/README.md) prepares a sealed recipe and rebuilds the requested geometry level from it. The provider generates local metre-space geometry directly from its parameters and seed. Changes to the model that affect an existing recipe need a new pack edition so retained worlds can select their original implementation.

## Model library

Choose **Model library → Vehicles → Arclight cruiser** or open `/models.html?model=star-wars%2Farclight-cruiser`. The [gallery entry](gallery.ts) exposes the [controls and three presets](cruiser/gallery.ts) to the shared worker. Try opening the flight bay, changing the drive count or applying a different livery. Each regeneration runs the same checked operation the pack exports.

Run `npx vitest run tests/integration/assets/arclight-catalog.test.ts tests/unit/pack-gallery.test.ts` to verify [setting eligibility and manifest pins](../../tests/integration/assets/arclight-catalog.test.ts) and [reproducible editable previews](../../tests/unit/pack-gallery.test.ts). The [builder documentation](cruiser/README.md) covers model construction, geometric limits and visual fixtures.
