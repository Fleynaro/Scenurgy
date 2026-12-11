# Star Wars setting pack

[First-party asset packs](../README.md) · [Venator-class Star Destroyer](venator/README.md) · [Arclight cruiser](cruiser/README.md) · [Setting content](../../docs/adr/0002-setting-content-and-first-generator.md)

The pack includes two independent procedural capital ships. [Venator](venator/README.md) has twin bridge decks, a tapered dorsal hangar and eight drives. [Arclight](cruiser/README.md) has a split prow, one island and a variable drive count. Their [common exterior adapter](exterior.ts) handles versioned assignments, budgets and deterministic worker jobs. Each class owns its geometry.

The current 1.1.0 edition registers both ships. A retained 1.0.0 installation only links Arclight so an older save still resolves its original recipe and geometry byte for byte. The new design is `star-wars:venator-v1` and the corresponding operation is `star-wars:venatorCruiser`.
The [manifest](worker-assets.ts) declares the host setting `star-wars:galaxy`, the `cruiser` type alias and the repeatable `star-wars:arclight-v1` design edition. The cruiser, its operation and its material and part vocabulary are eligible within that setting.

The [committed asset worker](../../apps/client/assets/committed/worker-asset-registry.ts) checks the installed manifest's version and digest before loading the [provider implementation](index.ts). The worker follows the common registration contract. Unrelated editions can read their own manifests without loading cruiser geometry. Given that registry, call `registry.open("cruiser", "star-wars:arclightCruiser", { setting: starWarsSetting })`. The [SDK operation](../../packages/asset-sdk/README.md) prepares a sealed recipe and rebuilds the requested geometry level from it. The provider generates local metre-space geometry directly from its parameters and seed. Changes to the model that affect an existing recipe need a new pack edition so retained worlds can select their original implementation.

## Model library

Choose **Model library → Star Wars → Venator-class Star Destroyer** or open `/models.html?model=star-wars%2Fvenator`. The [Venator presets](venator/gallery.ts) include the weathered Republic fleet carrier, a cleaner scarlet exterior and the open-hangar configuration. See the [six orthographic views](venator/views.jpg) and run `npm run test:builder -- --provider venator`.

Choose **Model library → Vehicles → Arclight cruiser** or open `/models.html?model=star-wars%2Farclight-cruiser`. The [gallery entry](gallery.ts) exposes the [controls and three presets](cruiser/gallery.ts) to the shared worker. Try opening the flight bay, changing the drive count or applying a different livery. Each regeneration runs the same checked operation the pack exports.

Run `npx vitest run tests/integration/assets/arclight-catalog.test.ts tests/unit/pack-gallery.test.ts` to verify [setting eligibility and manifest pins](../../tests/integration/assets/arclight-catalog.test.ts) and [reproducible editable previews](../../tests/unit/pack-gallery.test.ts). The [builder documentation](cruiser/README.md) covers model construction, geometric limits and visual fixtures.
