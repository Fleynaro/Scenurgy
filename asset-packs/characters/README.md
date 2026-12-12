# Characters

[Asset packs](../README.md) · [SDK](../../packages/asset-sdk/README.md) · [Animation plan](../../docs/IMPLEMENTATION_PLAN.md#104-characters-animation-and-cameras)

The [human provider](human/README.md) owns a procedural adult figure. Its independent controls describe anatomy, hair and wardrobe. Consumers can keep one appearance while playing many poses. The pack owns local construction and motion data. Presentation owns the live Babylon instance. Durable World actions, navigation and NPC decisions remain outside this package.

An installed pack uses the same typed parameter domains for its gallery and worker. Example input for the parameter decoder is `{ height: 1.68, fat: 0.76, muscle: 0.88, hair: "bob", top: "jacket", shoes: "boots" }`. Every omitted property has a declared default. Invalid names and out-of-domain values fail at admission. Run `npm run test:unit -- human` from the repository root to exercise admission.
