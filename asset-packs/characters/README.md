# Characters

[Asset packs](../README.md) · [SDK](../../packages/asset-sdk/README.md) · [Animation plan](../../docs/IMPLEMENTATION_PLAN.md#104-characters-animation-and-cameras)

The [human provider](human/README.md) owns an editable adult figure. In the active Studio-based edition, two independently authored base forms are [registered into the existing anatomy charts](human/base/REGISTRATION.md). The same controls still describe anatomy, hair and wardrobe. Consumers can keep one appearance while playing many poses. The pack owns local construction and bind data. The [animations pack](../animations/README.md) supplies procedural scores and the in-place clip adapter. Presentation owns the live Babylon instance. Durable World actions, navigation and NPC decisions remain outside this package. The [humanoid species provider](species/README.md) adds thirty independently mixable appearance profiles to that geometry and rig.

An installed pack uses the same typed parameter domains for its gallery and worker. Example input for the parameter decoder is `{ height: 1.68, fat: 0.76, muscle: 0.88, hair: "bob", top: "jacket", shoes: "boots" }`. Every omitted property has a declared default. Invalid names and out-of-domain values fail at admission. Run `npm run test:unit -- human` from the repository root to exercise admission.

## Live head steering

On the installed Models body use **Animate → Head direction** while paused
or playing. Turn and pitch are additive local offsets (±30° horizontally and ±18° vertically)
over the unmodified pose. Skin, fitted gear and expressions keep the same
skeleton. Changing direction is not a recipe edit, an eye target or pathfinding.
See the [host sampler](../../packages/asset-runtime/README.md) for signed input.

## Installation and preview

The [generation manifest](manifest.ts) preserves [1.0.0 recipes](retained/README.md), the 1.1.0 edition, both 1.2.0 manifests and the original 1.3.0 edition by digest, and supplies [characters 1.4.0](worker-assets.ts) through the standard installation. After catalog verification, open `characters:human` for `characters:Human`, `characters:species` for `characters:Humanoid`, or a compatible unambiguous alias in the selected setting. The [public entry point](index.ts) exports the builder, parameter codec, palette, channel IDs and trusted link. No setting-specific solver branch is required.

Open `/models.html?model=characters%2Fhuman`. The [gallery](gallery.ts) provides sixteen editable figures. Use **Group** to narrow the controls. Inactive controls disappear while the draft retains their values. Removing scalp hair leaves the hair colour picker available whenever a beard still needs it. Select **Regenerate** to apply a draft. **Animate** offers live playback, face framing, saved expression mixes and independently adjustable channels. A pose is local to that preview. The normal settings file stores appearance and LOD only. The Studio source data ships with the pack; there is no external model, texture download or service at runtime.

## Independent equipment

The optional [fitting-body adapter](equipment/README.md) builds neutral anatomy for either live card, with measured coverage, original skin and facial morphs, species appendages and stable rig sockets. The standard standalone builders continue to honor their existing baked clothing. Third-party equipment consumes the SDK body contract, not this pack’s private anatomy code.

## Mix a character

Open [Alien & fantasy species](species/README.md) at `/models.html?model=characters%2Fspecies`. **Browse 36 presets** shows [30 profiles, five hybrids and the human starting point](species/portraits.jpg). The sixteen Human examples remain on their own card.

1. Select **Human base** to clear all 30 weights. In **Species mix**, set Saurian to 0.39 and Lynxkin to 0.61. With less than one total, the remaining share stays human. With more than one, the weights are normalized.
2. Use **Trait tuning** to shorten the muzzle, grow a fin or remove horns. Each control inherits at 0.5. **Inheritance** adjusts body proportions and pigments separately.
3. Change **Wardrobe**, then select **Regenerate**. Use **Animate** to try a walk with a smile. Changing geometry detail retains the selected pose and expression.

![Historical lineup: seven procedural characters sharing a floor and camera](species/lineup.jpg)

[Historical quarter-step blends](species/blends.jpg) · [Current full-body presets](species/figures.jpg) · [Historical species LODs](species/levels.jpg) · [Reproduction and measured costs](species/README.md#visual-review)

## Using the newer motion rig

Open the [Asset Browser motion workspace](../../apps/client/gallery/motion/README.md). The current human has 61 weighted joints, including two extra trunk and neck pivots and eight limb twist helpers. The [camera comparison](rig-1.2.jpg) shows each geometry tier. Version 1.2 replaces the active 1.1 rig with no palette migration. Historical 1.0 recipes use their existing retained provider.

There are 82 appearance controls plus the preview detail selector. Start with **Iris** to inspect a narrow arm and hip clearance in a cropped tank, **Viktor** for the opposite end of the build range and **Study figure** for a close-fitting baseline. Muscle defaults to 0.36. Fat, arm size, shoulder span, wrist placement and sleeve ease contribute separately to the [arm profile](human/body/README.md). The four supplied adult references guided the neutral silhouette, relaxed hands, eye contours, cheek volume and hairline. The pictures below come from the builder.

| Start with    | Change                                                                                            | Look for                                                                                                   |
| ------------- | ------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Archive       | Vary **Outer corner tilt**, **Lid opening**, **Brow arch** and **Jaw width**                      | All facial proportions are ordinary editable settings; the preset contains no separate head or photo.      |
| Leon          | Switch between suit and shirt, toggle the tie and try Oxford shoes                                | The inset shirt, lapels, tie and leather uppers have independent material assignments.                     |
| Robin or Maks | Swap jacket cuts, jeans, full gloves and fingerless gloves                                        | Finger animation and shoe contacts survive the change in coverage.                                         |
| Carmen        | Try a cap, beanie, fedora and bucket hat over waves or a braid                                    | The band seats the hair. The brim slider applies only to brimmed cuts.                                     |
| Rowan         | Combine a boxed or pointed beard with a pencil, chevron, walrus, handlebar or horseshoe moustache | The jaw and lip have separate hit ranges. Auto preserves the original pairing.                             |
| Ari or Kit    | Move a two-colour pattern to one cheek and play Smile or Laugh                                    | [Clipped strokes](human/head/paint.ts) follow the local expression. Left and right refer to the character. |

The gallery accepts complete 1.0 settings files. It checks the earlier domains, keeps all 62 existing values including detail and fills 21 new controls from defaults. The edited preview uses the current fitted sculpt. A saved World that pins a historical manifest still uses its exact retained geometry, which differs from this preview.

## Visual review

**Studio 1.4.0: Babylon HD review.** These are real output frames of the
existing builder with two Studio endpoints, not clay renders of the donors.

| Male rest shape                                           | Female rest shape                                             |
| --------------------------------------------------------- | ------------------------------------------------------------- |
| ![Studio-fit male rest face](human/base/quarter-male.jpg) | ![Studio-fit female rest face](human/base/quarter-female.jpg) |

[Independent muscle variation](human/base/athletic.jpg) ·
[Independent body-fat variation](human/base/heavy.jpg) ·
[Clothed mixed-species example](human/base/hybrid.jpg)

[Studio-source fitting notes and checkpoints](human/base/REGISTRATION.md) explain the new body and face.

![All sixteen Human presets in full-body Babylon HD captures](figures.jpg)

[All 16 Human portraits](portraits.jpg) · [All 36 Species portraits](species/portraits.jpg) · [All 36 Species figures](species/figures.jpg)

The portrait and full-body sheets use the fitted 1.4.0 builds, in gallery order. Both pickers use the updated portraits. To reproduce the Human sheets, use Near geometry, HD materials, studio light, a neutral pose, and no context, grid or automatic rotation. Capture the live Babylon viewer on a 720 × 720 canvas: use **Animate → Face close-up** for portraits and **Front** for the full figure. Centre-crop portraits to 604 × 604 and resize to 368 × 368; centre-crop front views to 338 × 630 and resize to 254 × 474. Tile row by row, four columns by four rows. These images are not model textures.

### Historical comparisons

[Detail levels](levels.jpg) · [Body poses](motion.jpg) · [Expression combinations](expressions.jpg). These captures and the associated measurements predate the Studio fit and are not current silhouette or face references.

The detail comparison uses Rowan, seed 1, neutral pose. Rows go from near to far. Columns show front, right, back, left and perspective. The values include the index, vertex, skin, motion and expression streams reported by the gallery.

| Detail | Vertices | Triangles | Buffer bytes | Draws | Triangle range across all 15 presets |
| ------ | -------: | --------: | -----------: | ----: | -----------------------------------: |
| Near   |   22,052 |    37,708 |    2,711,492 |    21 |                        31,090–39,492 |
| Mid    |   10,528 |    17,731 |    1,243,054 |    21 |                        14,992–18,731 |
| Far    |    4,153 |     6,900 |      503,260 |    20 |                          6,264–7,480 |

Version 1.0 used 38,630 / 17,810 / 6,736 triangles for Rowan. The new near model saves 922 triangles but uses 70,884 more bytes, including the new fibre chart. Far adds 164 triangles. Each draw in the table is one occupied finish before any shadow or additional rendering passes. Buffer counts exclude material instances, driver allocations and JSON metadata. Rowan keeps 88 / 88 / 60 optical ranges across the three levels. Their flattened surface records occupy 7,373 / 7,347 / 4,706 UTF-8 bytes in compact JSON, measured separately from the buffers.

The [motion sheet](motion.jpg) uses Rowan with playback paused at normalized times 0.36, 0.18, 0.19, 0.55, 0.49, 0.35, 0.51 and 0.40 in clip order. The [face study](expressions.jpg) uses the default human parameters. Its first nine tiles show neutral and the eight authored expressions. The last three show `mouthPucker` at 0.8, `mouthFunnel` at 0.8 with `jawOpen` at 0.33, and `eyeLookInRight` plus `eyeLookOutLeft` at 0.96.

## Scope and checks

The figure uses an adult proportion study, sculpted hair sections and opaque PBR surfaces. A [near-only material pass](../../apps/client/gallery/rendering/microstructure.ts) adds skin grain, textile weave and directional fibres. The skin has no subsurface scattering. Sculpted locks and the opaque corneal cap still look stylized at portrait distance. A garment replaces covered skin during construction. Choose **None** for Top and Bottom and **Bare feet** for Footwear to remove all clothing. There is no secondary cloth or hair simulation. Extreme combinations of pose and build can intersect at shoulders, fingers or hair. The attachment and contact data describes the bind shape. Playback does not move a World entity.

A separate development sweep exercised 104 clothed combinations at three levels, including eight dense outfits, 32 endpoint cases and 64 mixed cases with seed 6287719. The observed maxima were 42,698 / 20,419 / 8,348 triangles. The sweep included all six paint designs, eight clips and eight expression mixes, checking finite animated positions, winding and buffer limits. This is a sample in Babylon NullEngine. The visual sheets were captured separately in Chromium with software WebGL. Mobile timing and crowds remain open under [P02](../../docs/PROJECT_ISSUES.md#p02).

### What if a setting combines unrelated choices?

The gallery reads the optional SDK rig. A compatible provider can supply different clips and channels through the same interfaces. Installation and validation stay at the pack boundary. For instance, an athletic figure with a ponytail and bare feet and a broad figure with a jacket and boots can use the same walking cycle. An appearance draft containing a live coefficient such as `jawOpen` fails validation. No pose control is sent to the builder. A second provider can opt into the same gallery finish controls and additive settings import without changing scene logic. Cut-specific rules stay in this pack. A tie needs a shirt collar, a hat tucks the hair at its band and a missing glove has no optical hit. A [separate supplier test](../../tests/unit/gallery-settings.test.ts) verifies that historical file import cannot silently supply missing values for a provider that did not opt in.

Run `npm run test:builder -- --provider human` and `npx vitest run human gallery-rig gallery-settings gallery-microstructure asset-validation` for worker, geometry and playback checks. Run `npm run test:browser -- character.spec.ts` for the gallery workflow. The [browser check](../../tests/browser/character.spec.ts) observes real worker requests, tests combined motion and facial controls and saves screenshots. The [provider checks](../../tests/integration/assets/human.test.ts) also exercise an unrelated setting with a pinned installation, support probes and semantic hits.

### Active and retained portraits

Active character builds use ocular PBR and anatomical contours for reflections and occlusion,
not modelled catchlights or painted eyelid shadows. Exact pre-motion save pins retain their
historical visual stream; its baked cues are not used for new portraits.

## Historical Native Models review

The character and the wardrobe projector share one matte studio. The rig stays intact: no separate dummy, pasted-on garment or frozen light is added to the body. These are stills, not evidence for the motion library.

![Alien & fantasy species · Saurian in the shared studio](species/context.jpg)

[5 capture recipes](context-review.json) · 5 cards. The frames use Chromium and Babylon at 1536 × 864, HD, live lighting and the selected geometry LOD. The largest subject in this set has 46,068 triangles. The maximum observed scene draw count was 22. These are still-frame observations on a software GPU, not a device frame-rate guarantee.

From the repository root, pass a **new** output directory:

```sh
node tools/provider-fixtures/asset-review.mjs review-characters asset-packs/characters/context-review.json
```

Inspect each resulting image before replacing the corresponding documentation image. The generated report records the actual camera, geometry and renderer settings. HD controls sampling and material detail independently from geometry. Only the HD captures in this section and the corresponding builder reviews use this setup. Documentation images are never model textures.
