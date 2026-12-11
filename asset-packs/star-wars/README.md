# Star Wars setting pack

[First-party asset packs](../README.md) · [Setting content](../../docs/adr/0002-setting-content-and-first-generator.md)

Within `star-wars:galaxy` the pack provides three capital ships of type `star-wars:Cruiser`, a light freighter of type `star-wars:Freighter`, a transport of type `star-wars:Gunship` and a station of type `star-wars:BattleStation`. Each class owns its geometry and bindings. The shared exterior adapter handles versioned assignments, budgets and deterministic worker jobs. [Exterior adapter](exterior.ts) · [Manifest and retained editions](worker-assets.ts)

| Gallery model                                     | Design pin                | Provider operation            | First edition |
| ------------------------------------------------- | ------------------------- | ----------------------------- | ------------- |
| [Arclight cruiser](cruiser/README.md)             | `star-wars:arclight-v1`   | `star-wars:arclightCruiser`   | 1.0.0         |
| [Venator-class Star Destroyer](venator/README.md) | `star-wars:venator-v1`    | `star-wars:venatorCruiser`    | 1.1.0         |
| [Invisible Hand](invisible-hand/README.md)        | `star-wars:providence-v1` | `star-wars:providenceCruiser` | 1.2.0         |
| [Millennium Falcon](millennium-falcon/README.md)  | `star-wars:yt-1300-v1`    | `star-wars:yt1300Freighter`   | 1.3.0         |
| [Death Star](death-star/README.md)                | `star-wars:death-star-v1` | `star-wars:deathStarStation`  | 1.4.0         |
| [Republic Gunship LAAT/i](laat/README.md)         | `star-wars:laat-v1`       | `star-wars:laatGunship`       | 1.5.0         |

Version 1.5.0 adds the gunship. Version 1.4.0 adds the station. Version 1.3.0 retains all four ships. Version 1.2.0 links the three cruisers, 1.1.0 links Arclight and Venator, and 1.0.0 links Arclight alone. The catalog tests rebuild each earlier ship from a sealed recipe in a fresh registry and compare the original manifest, recipe and distant-LOD buffer digests. [Compatibility fixtures](../../tests/integration/assets/arclight-catalog.test.ts)

The `providence` and `yt-1300` design aliases identify repeatable classes. Looking up `Invisible Hand` or `Millennium Falcon` as a subject resolves `star-wars:invisible-hand` or `star-wars:millennium-falcon` with its corresponding design. The model library previews the exterior locally. The host owns World identity, placement and continuity.

The [committed asset worker](../../apps/client/assets/committed/worker-asset-registry.ts) checks the installed manifest's version and digest before loading the [provider implementation](index.ts). The worker follows the common registration contract. Unrelated settings can read their own manifests without loading ship geometry. For example, call `registry.open("freighter", "star-wars:yt1300Freighter", { setting: starWarsSetting })` for a YT-1300. Opening the same operation as a cruiser fails. The [SDK operation](../../packages/asset-sdk/README.md) prepares a sealed recipe and rebuilds the requested geometry level from it. The provider generates local metre-space geometry directly from its parameters and seed. Changes to the model that affect an existing recipe need a new pack edition so retained worlds can select their original implementation.

## Model library

Open `/models.html?model=star-wars%2Flaat-gunship` or choose **Model library → Star Wars → Republic Gunship LAAT/i**. **Republic transport** shows the 17.69 m crimson ship with the troop bay open. **Cobalt patrol** closes the doors. **Field medevac** removes the side pods on a shorter ochre airframe. The lowercase `laat/i` alias resolves the repeatable design in the setting, and `registry.open("gunship", "star-wars:laatGunship", { setting: starWarsSetting })` opens its worker operation. [Gunship controls and presets](laat/gallery.ts)

Choose **Model library → Star Wars → Death Star** or open `/models.html?model=star-wars%2Fdeath-star`. [Inspect the three variants](death-star/README.md) and combine an unfinished hull with any dish height. Run `npm run test:builder -- --provider death-star` for the geometry and replay checks.

Open `/models.html?model=star-wars%2Fmillennium-falcon` or choose **Model library → Star Wars → Millennium Falcon**. The 34.75 m freighter starts with worn paint and a round dish. **Blue refit** replaces the antenna with a rectangular one and reduces surface wear. **Silent runner** dims the drive and switches off navigation lights. Try adjusting the angle from the side and comparing wear at a fixed panel density. Run `npm run test:builder -- --provider millennium-falcon` for the four headless checks. [YT-1300 presets](millennium-falcon/gallery.ts)

Open `/models.html?model=star-wars%2Finvisible-hand` or choose **Model library → Star Wars → Invisible Hand**. The flagship preset shows a 1,088 m hull with its lateral hangar open. **Blockade stripes** exposes half the bay between blue and yellow markings. **Graphite patrol** closes the doors and dims the drives. Run `npm run test:builder -- --provider invisible-hand` to exercise the geometry through the registry. [Providence presets](invisible-hand/gallery.ts)

Choose **Model library → Star Wars → Venator-class Star Destroyer** or open `/models.html?model=star-wars%2Fvenator`. The [Venator presets](venator/gallery.ts) include the weathered Republic fleet carrier, a cleaner scarlet exterior and the open-hangar configuration. See the [six orthographic views](venator/views.jpg) and run `npm run test:builder -- --provider venator`.

Choose **Model library → Vehicles → Arclight cruiser** or open `/models.html?model=star-wars%2Farclight-cruiser`. The [gallery entry](gallery.ts) exposes the [controls and three presets](cruiser/gallery.ts) to the shared worker. Try opening the flight bay, changing the drive count or applying a different livery. Each regeneration runs the same checked operation the pack exports.

Run `npx vitest run tests/integration/assets/arclight-catalog.test.ts tests/unit/pack-gallery.test.ts` to verify [setting eligibility and manifest pins](../../tests/integration/assets/arclight-catalog.test.ts) and [reproducible editable previews](../../tests/unit/pack-gallery.test.ts). The [builder documentation](cruiser/README.md) covers model construction, geometric limits and visual fixtures.
