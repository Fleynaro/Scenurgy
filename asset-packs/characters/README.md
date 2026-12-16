# Characters · Ara, native edition 1.5

**Models → Characters → Human · Ara** and **Humanoid blends · Ara** share one indexed skin, not a stack of prebuilt outfits. Raw control values are stored in the recipe. Every prepared shape, role, joint, camera, piece of clothing and pose derives from the exact same coordinates. The world namespace stays `characters`; a separate `characters-deprecated` gallery preserves the previous providers and their signed 1.0–1.4 pins. No old recipe is silently replayed with different topology.

![Actual Models default: Ara body and three original items, Near geometry, Standard materials](../wardrobe/imported/reviews/ara-models-default-near-standard.png)

The live Models test opens the active Human, clears the outfit, restores
its three original Ara items, and checks that an old deep link opens the
retained character with the deprecation label. The verification uses
dev Chromium software rendering; the geometric comparisons use the
separate fixed HD studio view.

## Data and provenance

We convert only the CC0 MakeHuman character data distributed with [Ara 3D Gen](https://github.com/olatunde85/3d-gen/tree/dffcad4e301f887a38b9631360f476deb87a7da3). Data Collection AB, Joel Palmius and Jonas Hauquier released that data under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The exact CLI asset release is recorded in the [upstream data pin](https://github.com/olatunde85/3d-gen/blob/dffcad4e301f887a38b9631360f476deb87a7da3/packages/cli/src/data-version.json). This is neither a bundled copy of the Ara editor nor a bridge to its renderer. No Ara runtime, Three.js dependency, downloaded proxy garments, skin textures, reference photos, mocap clips or sounds are required by this character provider.

Download the archive to a private working directory **outside this repository** and run, with Python 3.10+:

```sh
curl -fL https://github.com/olatunde85/3d-gen/releases/download/cli-data/ara3d-data-148b8dc2f639.zip -o /tmp/ara3d-data-148b8dc2f639.zip
python3 -B tools/ara-geometry/convert.py /tmp/ara3d-data-148b8dc2f639.zip asset-packs/characters/human/generated
```

The importer checks length (74,279,770), SHA-256 (148b8dc2f63977d4f9264d190b672499e2fa9a75ba4dd8ffa1cc68de5fdcfe5d) and individual hashes before decoding `base.pack`, `targets.pack`, `catalog.json` and license evidence. It does not unpack arbitrary archive paths. [Provenance](human/generated/provenance.json) records the allowlist and the source targets contributing to each native stream. The runtime reads only committed native buffers. No URL or filesystem path comes from an avatar.

## What the controls do

* **Height** is metres (1.45–2.10 in 0.01 steps before optional species scale), not a multiplier. Adult stature is normalized from crown to sole before footwear, hair or appendages. All normalized sliders are continuous in [0,1]. Femininity interpolates two human lattices independently of clothing; maturity interpolates adult endpoints, not child models. Muscle and fat interpolate a two-dimensional minimum/average/maximum lattice. Body fat has a small reserve at its lowest point.
* **Ara · head and frame**: the source sliders `african`, `asian`, `caucasian` blend authored shape deltas, normalized by sum. All zero means equal weights. These are legacy names from the data, not categories inferred from a person. There is no mapping from skin colour to the controls, or vice versa.
* **Proportions, head, eyes and mouth**: 33 source controls map the native index space to one or more paired source targets listed in the manifest. Head size, shoulder span, waist and asymmetry are smooth additional fields in source coordinates. Colour, skin grain, iris diameter and hair do not alter the skeleton.
* **Humanoid blends**: all 30 existing fictional profiles, 28 trait trims and two blend controls use Scenurgy's profile equations. Zero mixing gives the unmodified human. Individual trims default to 0.5. Existing recipes can edit ear shape, skull, eye, frame, facial marking, appendages and growths independently; horns, claws, crests and tails are still Scenurgy geometry.
* **Outfit**: the active body does not construct clothing. The Models editor opens clothed, using the original Ara `male_casualsuit01` shirt and jeans plus `shoes01` boots in `@scenurgy/wardrobe-pack`. “Male” is the name of the original data, not an admission rule. The same three item IDs can fit any body. Tops, bottoms, shoes and hats are independently equipped. A complete set can be selected as a shortcut; it is not a single fused mesh. Only providers tagged `ara-original` can be equipped on active Ara characters in Models. Clothing is not selected via a second hidden set of wardrobe sliders inside the body.
* **Migration**: active body settings reject the historical costume keys. Use Outfit for the replacements: top → shirt or top (including sleeves); bottom → jeans; shoes → original pair; headwear → hat. Per-item dye replaces top/bottom/shoe/headwear colours. Retained suits, neckties, gloves, bespoke cut controls, decorative garment bindings and their inactive colours stay only on legacy characters. An old recipe is not silently mapped to a roughly similar active item.
* **Materials**: actor-relative pigmentation and PBR swatches. HD image quality is independent of geometry reduction. No baked highlights or lightmaps.

## Mesh, rig, animation

Source coordinates are decimetres (+X anatomical left, +Y up, +Z forward). We preserve 19,158 source samples including landmarks; only 13,380 visible body vertices are triangulated. The CC0 asset includes 13,378 body quads. Near, Mid and Far have 26,756 / 12,400 / 4,800 **body** triangles, before hair, eyes, clothing or accessories. A deterministic edge contraction drops endpoints only, checks the closed-manifold link and rejects face flips. Resulting IDs still address original morph and skin rows. An importer or topology change must regenerate the native streams and increment the installed edition before reusing a signed recipe.

The selected visible IDs occupy [0,13380). The remaining 5,778 entries are construction witnesses. A source garment can reference those witnesses and blend the **same** ground-aligned post-morph positions and named joint weights used by its wearer. `araBinding(body)` is local to one build, not a saved object. Each per-LOD chart maps surface-local corners to the original IDs; the runtime applies a union of validated source masks and keeps surviving semantic intervals without rewriting skin rows, vertex positions or facial targets. Removing an item rebuilds from the untouched body. Material colours use local procedural fibres and washes rather than an upstream image.

The importer translates the original 163-bone binding to the current **61-joint** Scenurgy palette, not Ara's Mixamo export. Four strongest merged influences are normalized in 16 bits. Parent order is hips (no extra root), spine, lumbar, chest, neck, cervical, head; shoulder, upper arm, forearm, hand, thigh, shin, foot, toes and four twist children per side; three joints per digit. Eye sockets, oral datum and joints average the actual morphed helper loops. The actor layer declares logical groups and separate body-part surfaces, so first-person mode can drop the head hierarchy without clipping lifted hands.

The animation boundary is **Scenurgy ARKit52**, not a claim that Ara exports 52 Apple targets. The sparse CC0 authoring fields supply lid, brow, nasal and two mouth actions (15 matched channels × 3 source bases). Our procedural operators supply the other channels, including four-way bilateral gaze on the inserted optical caps, left/right smiles and one jaw hinge with a jawOpen×mouthClose corrective. No second jaw-bone rotation. Existing expression shortcuts and body clips remain host-side. The Ara Idle clip adds a measured bend to the bound upper arms and forearms, leaving the original reference pose in the mesh. Historical clips are not edited. Visemes are generated by the existing speech solver; they are not a second set of imported Ara animations.

The active builder imports shared schema, anatomical trim operators, motion clip registration and equipment contracts from the historical package's `appearance`, `kit` and `editions` subpaths during this migration. These are Scenurgy APIs, not Ara runtime code. The historical indexed surface itself remains behind its old pin.

## Game colour and Models memory check

A game passenger and the playable driver share the source wardrobe geometry.
The game projection samples its small procedural albedo maps into the existing
linear vertex-colour draw before transfer. It carries no separate cloth map.
The Models inspector still uses the original editable surfaces and map detail.
The [A/B/A worker check](../../docs/ARA_MODEL_DELIVERY.md) found **7,007,924
typed bytes per colour edit** on the reference outfit. Reusing the neutral
body does not by itself avoid resending the outfit.
