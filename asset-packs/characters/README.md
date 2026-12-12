# Characters

[Asset packs](../README.md) · [SDK](../../packages/asset-sdk/README.md) · [Animation plan](../../docs/IMPLEMENTATION_PLAN.md#104-characters-animation-and-cameras)

The [human provider](human/README.md) owns a procedural adult figure. Its independent controls describe anatomy, hair and wardrobe. Consumers can keep one appearance while playing many poses. The pack owns local construction and motion data. Presentation owns the live Babylon instance. Durable World actions, navigation and NPC decisions remain outside this package.

An installed pack uses the same typed parameter domains for its gallery and worker. Example input for the parameter decoder is `{ height: 1.68, fat: 0.76, muscle: 0.88, hair: "bob", top: "jacket", shoes: "boots" }`. Every omitted property has a declared default. Invalid names and out-of-domain values fail at admission. Run `npm run test:unit -- human` from the repository root to exercise admission.

## Installation and preview

The [generation manifest](manifest.ts) preserves [1.0.0 recipes](retained/README.md) and supplies [characters 1.1.0](worker-assets.ts) through the standard installation. After catalog verification, open `characters:human` for `characters:Human` or a compatible unambiguous alias in the selected setting. The [public entry point](index.ts) exports the builder, parameter codec, palette, channel IDs and trusted link. No setting-specific solver branch is required.

Open `/models.html?model=characters%2Fhuman`. The [gallery](gallery.ts) provides ten editable figures. Use **Group** to narrow the controls. Inactive controls disappear while the draft retains their values. Removing scalp hair leaves the hair colour picker available whenever a beard still needs it. Select **Regenerate** to apply a draft. **Animate** offers live playback, face framing, saved expression mixes and independently adjustable channels. A pose is local to that preview. The normal settings file stores appearance and LOD only. No external model, photograph, texture download or service is required.

## Visual review

![The ten figures facing the camera, in preset order](figures.jpg)

[Inspect portraits](portraits.jpg) · [Compare the three detail levels](levels.jpg) · [View body poses](motion.jpg) · [View expression combinations](expressions.jpg)

These are captures of generated geometry in the Babylon gallery under the default studio lights. The [preset sheet](portraits.jpg) is a five-column, two-row atlas in gallery order. Keep it aligned when adding or reordering presets. To reproduce it, build each near preset, choose **Animate**, then **Face close-up** and **Save PNG**. Centre-crop the images to equal squares before tiling. These previews are visual review aids. The builder does not sample them.

The detail comparison uses Rowan, seed 1, neutral pose. Rows go from near to far. Columns show front, right, back, left and perspective. The values include the index, vertex, skin, motion and expression streams reported by the gallery.

| Detail | Vertices | Triangles | Buffer bytes |
| ------ | -------: | --------: | -----------: |
| Near   |   21,984 |    38,630 |    2,640,608 |
| Mid    |   10,438 |    17,810 |    1,207,752 |
| Far    |    4,041 |     6,736 |      474,836 |

The [motion sheet](motion.jpg) uses Rowan with playback paused at normalized times 0.36, 0.18, 0.19, 0.55, 0.49, 0.35, 0.51 and 0.40 in clip order. The [face study](expressions.jpg) uses the default human parameters. Its first nine tiles show neutral and the eight authored expressions. The last three demonstrate individual mouth and gaze controls.

## Scope and checks

The figure uses stylized proportions, sculpted hair sections and opaque PBR surfaces. A garment replaces covered skin during construction. Choose **None** for Top and Bottom and **Bare feet** for Footwear to remove all clothing. There is no secondary cloth or hair simulation. Extreme combinations of pose and build can intersect at shoulders, fingers or hair. The attachment and contact data describes the bind shape. Playback does not move a World entity.

The gallery reads the optional SDK rig. A compatible provider can supply different clips and channels through the same interfaces. Installation and validation stay at the pack boundary. For instance, an athletic figure with a ponytail and bare feet and a broad figure with a jacket and boots can use the same walking cycle. An appearance draft containing a live coefficient such as `jawOpen` fails validation. No pose control is sent to the builder.

Run `npm run test:builder -- --provider human` and `npx vitest run human gallery-rig asset-validation` for worker, geometry and playback checks. Run `npm run test:browser -- character.spec.ts` for the gallery workflow. The [browser check](../../tests/browser/character.spec.ts) observes real worker requests, tests combined motion and facial controls and saves screenshots. The [provider checks](../../tests/integration/assets/human.test.ts) also exercise an unrelated setting with a pinned installation, support probes and semantic hits.
