# Star Wars setting pack

[First-party asset packs](../README.md) · [Setting content](../../docs/adr/0002-setting-content-and-first-generator.md)

Three independent procedural capital ships produce `star-wars:Cruiser` within `star-wars:galaxy`. Each class owns its geometry and bindings. The shared exterior adapter handles versioned assignments, budgets and deterministic worker jobs. [Exterior adapter](exterior.ts) · [Manifest and retained editions](worker-assets.ts)

| Gallery model                                     | Design pin                | Provider operation            | First edition |
| ------------------------------------------------- | ------------------------- | ----------------------------- | ------------- |
| [Arclight cruiser](cruiser/README.md)             | `star-wars:arclight-v1`   | `star-wars:arclightCruiser`   | 1.0.0         |
| [Venator-class Star Destroyer](venator/README.md) | `star-wars:venator-v1`    | `star-wars:venatorCruiser`    | 1.1.0         |
| [Invisible Hand](invisible-hand/README.md)        | `star-wars:providence-v1` | `star-wars:providenceCruiser` | 1.2.0         |

Version 1.2.0 links all three operations. An installation pinned to 1.1.0 links Arclight and Venator. Version 1.0.0 links Arclight alone. The catalog tests rebuild each earlier ship from a sealed recipe in a fresh registry and compare the original manifest, recipe and distant-LOD buffer digests. [Compatibility fixtures](../../tests/integration/assets/arclight-catalog.test.ts)

The `providence` design alias identifies the repeatable carrier/destroyer class. Looking up `Invisible Hand` as a subject resolves `star-wars:invisible-hand` with that class as its design. Opening the model library previews the flagship locally. World identity and placement belong to the host.

The [committed asset worker](../../apps/client/assets/committed/worker-asset-registry.ts) checks the installed manifest's version and digest before loading the [provider implementation](index.ts). The worker follows the common registration contract. Unrelated editions can read their own manifests without loading cruiser geometry. Given that registry, call `registry.open("cruiser", "star-wars:arclightCruiser", { setting: starWarsSetting })`. The [SDK operation](../../packages/asset-sdk/README.md) prepares a sealed recipe and rebuilds the requested geometry level from it. The provider generates local metre-space geometry directly from its parameters and seed. Changes to the model that affect an existing recipe need a new pack edition so retained worlds can select their original implementation.

## Model library

Open `/models.html?model=star-wars%2Finvisible-hand` or choose **Model library → Star Wars → Invisible Hand**. The flagship preset shows a 1,088 m hull with its lateral hangar open. **Blockade stripes** exposes half the bay between blue and yellow markings. **Graphite patrol** closes the doors and dims the drives. Run `npm run test:builder -- --provider invisible-hand` to exercise the geometry through the registry. [Providence presets](invisible-hand/gallery.ts)

Choose **Model library → Star Wars → Venator-class Star Destroyer** or open `/models.html?model=star-wars%2Fvenator`. The [Venator presets](venator/gallery.ts) include the weathered Republic fleet carrier, a cleaner scarlet exterior and the open-hangar configuration. See the [six orthographic views](venator/views.jpg) and run `npm run test:builder -- --provider venator`.

Choose **Model library → Vehicles → Arclight cruiser** or open `/models.html?model=star-wars%2Farclight-cruiser`. The [gallery entry](gallery.ts) exposes the [controls and three presets](cruiser/gallery.ts) to the shared worker. Try opening the flight bay, changing the drive count or applying a different livery. Each regeneration runs the same checked operation the pack exports.

Run `npx vitest run tests/integration/assets/arclight-catalog.test.ts tests/unit/pack-gallery.test.ts` to verify [setting eligibility and manifest pins](../../tests/integration/assets/arclight-catalog.test.ts) and [reproducible editable previews](../../tests/unit/pack-gallery.test.ts). The [builder documentation](cruiser/README.md) covers model construction, geometric limits and visual fixtures.
