# Characters

[Asset packs](../README.md) · [SDK](../../packages/asset-sdk/README.md) · [Animation plan](../../docs/IMPLEMENTATION_PLAN.md#104-characters-animation-and-cameras)

The [human provider](human/README.md) owns a procedural adult figure. Its independent controls describe anatomy, hair and wardrobe. Consumers can keep one appearance while playing many poses. The pack owns local construction and motion data. Presentation owns the live Babylon instance. Durable World actions, navigation and NPC decisions remain outside this package.

An installed pack uses the same typed parameter domains for its gallery and worker. Example input for the parameter decoder is `{ height: 1.68, fat: 0.76, muscle: 0.88, hair: "bob", top: "jacket", shoes: "boots" }`. Every omitted property has a declared default. Invalid names and out-of-domain values fail at admission. Run `npm run test:unit -- human` from the repository root to exercise admission.

## Installation and preview

The [generation manifest](manifest.ts) supplies [characters 1.0.0](worker-assets.ts) through the standard installation. After catalog verification, open `characters:human` for `characters:Human` or a compatible unambiguous alias in the selected setting. The [public entry point](index.ts) exports the builder, parameter codec, palette, channel IDs and trusted link. No setting-specific solver branch is required.

Open `/models.html?model=characters%2Fhuman`. The [gallery](gallery.ts) provides ten editable figures. Use **Group** to narrow the controls. Select **Regenerate** to apply a draft. **Animate** offers live playback, face framing, saved expression mixes and independently adjustable channels. A pose is local to that preview. The normal settings file stores appearance and LOD only. No external model, photograph, texture download or service is required.
