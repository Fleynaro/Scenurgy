# Star Wars setting pack

[First-party asset packs](../README.md) · [Setting content](../../docs/adr/0002-setting-content-and-first-generator.md)

## Builder categories

- [City](city/README.md): a fixed Coruscant district, separate tower and civic rotunda workshops, terrain and Temple exterior.
- [Ground vehicles](vehicles/README.md): separately configurable surface vehicles.
- [Spacecraft](spacecraft/README.md): ship and station builders, plus their private exterior helpers.
- [Fleet guide and orbital worlds](spacecraft/battle/README.md): era, faction, duty, flight eligibility, references and art controls.
- [Characters](characters/README.md): independent animated previews; access to private stock is local.
- [Equipment](equipment/README.md): independent wearable pieces and outfit presets.
- [Levels](levels/README.md): architecture assembled from independent hall and walkway builders.
- [Mustafar](levels/mustafar/README.md): a connected mining site, independent rooms and fittings, exterior decks and lava terrain.
- [Props](props/README.md): standalone objects including the [console](props/console/README.md) and [modular lightsabers](props/lightsabers/README.md).
- [Shared geometry and material inspection](shared/README.md): pack-local utilities, material rules and reproducible HD views.

The [Jedi Temple modules](levels/jedi-temple/README.md) include independently adjustable rooms and corridors and a connected, multi-storey layout under **Model library → Star Wars → Levels**. The standalone modules expose native passage mouths for compatible Levels corridors and custom layouts. Edition 1.17.0 adds their semantic vocabulary without replacing any saved provider recipe.

[Classic stormtrooper](equipment/classic/README.md) and [Polar patrol](equipment/patrol/README.md) add independently fitted cosmetic pieces through the [wearable provider entry point](wearables.ts), separate from the ship catalog.

The [Characters catalog](characters/README.md) contains complete native articulated Models previews, including Phase I Draa. It is separate from signed World providers and independently fitted equipment.

Choose **Model library → Star Wars → Imperial Star Destroyer** or open `/models.html?model=star-wars%2Fstar-destroyer`. **Imperial fleet** starts with the 1,600 m hull and fully open hangar. Compare **Sealed hangar** from underneath, then turn to the stern and choose **Silent running** to see the unlit drives. The [three presets](spacecraft/ships/star-destroyer/gallery.ts) share the same seed so the panel layout stays fixed. [Length, door travel, panel density and lighting](spacecraft/ships/star-destroyer/parameters.ts)

Within `star-wars:galaxy` the pack provides four capital ships of type `star-wars:Cruiser`, a light freighter of type `star-wars:Freighter`, a transport of type `star-wars:Gunship`, a repeatable `star-wars:Frigate` design and a station of type `star-wars:BattleStation`. Each class owns its geometry and bindings. The shared exterior adapter handles versioned assignments, budgets and deterministic worker jobs. [Exterior adapter](spacecraft/shared/exterior.ts) · [Manifest and retained editions](worker-assets.ts)

| Gallery model                                                          | Design pin                | Provider operation            | First edition |
| ---------------------------------------------------------------------- | ------------------------- | ----------------------------- | ------------- |
| [Arclight cruiser](spacecraft/ships/cruiser/README.md)                 | `star-wars:arclight-v1`   | `star-wars:arclightCruiser`   | 1.0.0         |
| [Venator-class Star Destroyer](spacecraft/ships/venator/README.md)     | `star-wars:venator-v1`    | `star-wars:venatorCruiser`    | 1.1.0         |
| [Invisible Hand](spacecraft/ships/invisible-hand/README.md)            | `star-wars:providence-v1` | `star-wars:providenceCruiser` | 1.2.0         |
| [Millennium Falcon](spacecraft/ships/millennium-falcon/README.md)      | `star-wars:yt-1300-v1`    | `star-wars:yt1300Freighter`   | 1.3.0         |
| [Death Star](spacecraft/stations/death-star/README.md)                 | `star-wars:death-star-v1` | `star-wars:deathStarStation`  | 1.4.0         |
| [Republic Gunship LAAT/i](spacecraft/ships/laat/README.md)             | `star-wars:laat-v1`       | `star-wars:laatGunship`       | 1.5.0         |
| [Munificent-class star frigate](spacecraft/ships/munificent/README.md) | `star-wars:munificent-v1` | `star-wars:munificentFrigate` | 1.6.0         |
| [Imperial Star Destroyer](spacecraft/ships/star-destroyer/README.md)   | `star-wars:imperial-v1`   | `star-wars:imperialCruiser`   | 1.7.0         |

Version 1.13.0 adds the [Invisible Hand’s Main Hangar](levels/invisible-hand/main-hangar-scene/README.md), linked Eta-2, droid and equipment providers, and separately reusable static Vulture and MTT previews. Version 1.12.0 adds the [Invisible Hand’s General’s Quarters, corridors and turbolifts](levels/invisible-hand/README.md) and their connected Observation Route. Version 1.11.0 adds [observation deck components](levels/invisible-hand/kit/README.md) and four independently linked [furnishings](props/invisible-hand/README.md). Version 1.10.0 adds [Theed furniture](props/theed-palace/README.md), [four palace interiors](levels/naboo/theed-palace/interiors/README.md) and the [composed Theed Royal Palace](levels/naboo/theed-palace/README.md). Version 1.9.0 adds the independent [Naboo Royal Starship](spacecraft/ships/naboo-royal-starship/README.md) and [Naboo N-1 Starfighter](spacecraft/ships/naboo-n1-starfighter/README.md), both reusable in the [Theed Palace hangar](levels/naboo/theed-palace/hangar/README.md). Version 1.8.0 adds separate walkway and console operations; the complete hall remains an isolated Models assembly. Version 1.7.0 introduces the Imperial Star Destroyer and is retained unchanged. Version 1.6.0 adds the frigate. Version 1.5.0 retains the gunship, the station from 1.4.0 and all four ships from 1.3.0. Version 1.2.0 links the three cruisers, 1.1.0 links Arclight and Venator, and 1.0.0 links Arclight alone. The catalog tests rebuild each earlier ship and the station from a sealed recipe in a fresh registry and compare the original manifest, recipe and distant-LOD buffer digests. [Compatibility fixtures](../../tests/integration/assets/arclight-catalog.test.ts)

Both Star Destroyers use the existing cruiser type. Resolve `imperial`, `imperial-star-destroyer` or `Imperial Star Destroyer` as a design to select the Imperial class, or `venator` to select the Republic carrier. Each accepts multiple instances. The two operations reject each other's design pins. Open the Imperial operation with `registry.open("cruiser", "star-wars:imperialCruiser", { setting: starWarsSetting })`.

The `munificent`, `laat/i`, `providence` and `yt-1300` design aliases identify repeatable classes. Looking up `Invisible Hand` or `Millennium Falcon` as a subject resolves `star-wars:invisible-hand` or `star-wars:millennium-falcon` with its corresponding design. The model library previews the exterior locally. The host owns World identity, placement and continuity.

The [committed asset worker](../../apps/client/assets/committed/worker-asset-registry.ts) checks the installed manifest's version and digest before loading the [provider implementation](index.ts). The worker follows the common registration contract. Unrelated settings can read their own manifests without loading ship geometry. For example, call `registry.open("freighter", "star-wars:yt1300Freighter", { setting: starWarsSetting })` for a YT-1300. Opening the same operation as a cruiser fails. The [SDK operation](../../packages/asset-sdk/README.md) prepares a sealed recipe and rebuilds the requested geometry level from it. The provider generates local metre-space geometry directly from its parameters and seed. Changes to the model that affect an existing recipe need a new pack edition so retained worlds can select their original implementation.

## What if another class supplies frigates?

The [worker registry](../../apps/client/assets/committed/worker-asset-registry.ts) resolves `registry.discover("frigate", { setting: starWarsSetting })` through the catalog. A second eligible provider would advertise the same output in a new pinned manifest and link its own operation. An explicit `star-wars:munificent-v1` pin still selects that design. This uses the same mechanism as the three cruiser classes. A frigate request cannot select a cruiser or borrow the operation in the Atlas setting.

The [registry tests](../../tests/integration/assets/arclight-catalog.test.ts) exercise a 741.375 m unmarked frigate with tall fins and the named Death Star in the same pack. The [gallery checks](../../tests/unit/pack-gallery.test.ts) resize a 947 m hull with independent wing, fin and lighting changes. These are isolated asset operations. They leave fleet composition, placement and continuity to the host and cover only the pack-level portion of the [Vector World design](../../docs/VECTOR_WORLD_GENERATION_PLAN.md).

## Model library

Choose **Model library → Star Wars → Munificent-class star frigate** or open `/models.html?model=star-wars%2Fmunificent`. Inspect the 825 m ship from above for the split bow and from the side for the paired fins. **Banking Clan** extends the wings and uses ochre markings. **Silent picket** shortens the wings and fins and switches off the running lights. Run `npm run test:builder -- --provider munificent` for the four geometry cases. [Frigate controls](spacecraft/ships/munificent/gallery.ts) · [Camera exports](../../tests/browser/munificent.spec.ts)

Open `/models.html?model=star-wars%2Flaat-gunship` or choose **Model library → Star Wars → Republic Gunship LAAT/i**. **Republic transport** shows the 17.69 m crimson ship with the troop bay open. **Cobalt patrol** closes the doors. **Field medevac** removes the side pods on a shorter ochre airframe. The lowercase `laat/i` alias resolves the repeatable design in the setting, and `registry.open("gunship", "star-wars:laatGunship", { setting: starWarsSetting })` opens its worker operation. [Gunship controls and presets](spacecraft/ships/laat/gallery.ts)

Choose **Model library → Star Wars → Death Star** or open `/models.html?model=star-wars%2Fdeath-star`. [Inspect the three variants](spacecraft/stations/death-star/README.md) and combine an unfinished hull with any dish height. Run `npm run test:builder -- --provider death-star` for the geometry and replay checks.

Open `/models.html?model=star-wars%2Fmillennium-falcon` or choose **Model library → Star Wars → Millennium Falcon**. The 34.75 m freighter starts with worn paint and a round dish. **Blue refit** replaces the antenna with a rectangular one and reduces surface wear. **Silent runner** dims the drive and switches off navigation lights. Try adjusting the angle from the side and comparing wear at a fixed panel density. Run `npm run test:builder -- --provider millennium-falcon` for the four headless checks. [YT-1300 presets](spacecraft/ships/millennium-falcon/gallery.ts)

Open `/models.html?model=star-wars%2Finvisible-hand` or choose **Model library → Star Wars → Invisible Hand**. The flagship preset shows a 1,088 m hull with its lateral hangar open. **Blockade stripes** exposes half the bay between blue and yellow markings. **Graphite patrol** closes the doors and dims the drives. Run `npm run test:builder -- --provider invisible-hand` to exercise the geometry through the registry. [Providence presets](spacecraft/ships/invisible-hand/gallery.ts)

Choose **Model library → Star Wars → Venator-class Star Destroyer** or open `/models.html?model=star-wars%2Fvenator`. The [Venator presets](levels/venator/installation/index.ts) include the weathered Republic fleet carrier, a cleaner scarlet exterior and the open-hangar configuration. See the [current HD refit](spacecraft/ships/venator/refit-flight.jpg) and [service belt close-up](spacecraft/ships/venator/refit-belt.jpg). Run `npm run test:builder -- --provider venator`.

Choose **Model library → Vehicles → Arclight cruiser** or open `/models.html?model=star-wars%2Farclight-cruiser`. The [gallery entry](gallery.ts) exposes the [controls and three presets](spacecraft/ships/cruiser/gallery.ts) to the shared worker. Try opening the flight bay, changing the drive count or applying a different livery. Each regeneration runs the same checked operation the pack exports.

Run `npx vitest run tests/integration/assets/arclight-catalog.test.ts tests/unit/pack-gallery.test.ts` to verify [setting eligibility and manifest pins](../../tests/integration/assets/arclight-catalog.test.ts) and [reproducible editable previews](../../tests/unit/pack-gallery.test.ts). The [builder documentation](spacecraft/ships/cruiser/README.md) covers model construction, geometric limits and visual fixtures.
