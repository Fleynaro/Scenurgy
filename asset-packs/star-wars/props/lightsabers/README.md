# Lightsabers

[Star Wars → Props](../README.md) · [Models card and public API](index.ts) · [Canonical ranges, defaults and dependencies](parameters.ts) · [Editable examples](presets.ts) · [Inspection plan](frames.json) · [Optical comparison](optical-frames.json)

Open **Models → Star Wars → Props → Lightsabers**. There is one procedural builder. Changing the preset replaces a complete set of 52 editable values. The geometry never looks at a name, character, film or preset index.

![Darth Maul, the complete optic effect](maul-ignited.jpg)

![Darth Maul, half B with its joint visible](maul-b.jpg)

## Try the joint

1. Select **Darth Maul · TPM**. The two ends have separate **Blade A** and **Blade B** travel controls. Retract only one, stop it partway, then reset. The hilt stays still.
2. Under **Light**, disable **Match blade colour and length**. Give the ends different colours and lengths. **White core** adjusts the tint inside the coloured rim. **Bloom spread** adjusts the outer coloured diffusion. Zero retains a narrow, softly coloured shoulder. **Tip style** changes the end profile.
3. Disable **Include luminous blades** to frame only the hilt. **Inspect joint** now slides the two groups apart. To inspect an exploded view with the blades present, use **Exploded spacing** instead. The shared player does not mount scaled children on moving parents.
4. Choose **Half A** or **Half B**. Only that side is built. Look at its exposed end: contrasting concentric faces, a boss, a keyed rim and a dial of small marks. **Joint face** and **Joint decorations** change the design. The other half is absent, not hidden. **Single** replaces the split interface with a regular pommel.
5. Combine an emitter with a different grip, end and switch. For instance, select **Luke Skywalker · ROTJ**, change **Grip cut** to **Inlaid**, and adjust grip rotation, relief, polish and the two metal colours. The available switch plate, side stud and end decorations are independent.

## Artwork guide

The first eleven rows follow the labelled comparison chart supplied for this project, including its colour choices. “TPM chart” means a historical art variant, not a claim that those colours appeared on screen. For example, the chart shows a blue Mace and a yellow Yoda. The purple [Mace Windu](https://www.starwars.com/databank/mace-windu) and green Yoda versions are separate editable rows.

| Examples | Visual landmarks |
| --- | --- |
| Luke Skywalker, ANH / ESB; Anakin Skywalker, ROTS | Diagonal silver lip, vertical grips, paired coloured dots and a control clamp. |
| Darth Vader, dark and silver | Asymmetric hood, heavy collar, side cheek, longitudinal cushions. |
| Obi-Wan Kenobi, ANH; Luke Skywalker, ROTJ | Narrow neck above a ribbed sleeve, control box, toothed pommel; the green variant has a copper neck. |
| Obi-Wan Kenobi, TPM and silver variation | Split cheeks over a fluted throat, recessed grip windows and studded globe. |
| Qui-Gon Jinn, TPM | Long dark grip openings, narrow throat and flared mouth. |
| Mace Windu, chart and film variants | Silver ridges and a tapered end, or gold trim, vertical pads and purple light. |
| Yoda, chart and film variants | Shorter body, abbreviated blade and broad upper clamp. |
| Ki-Adi-Mundi and Adi Gallia, chart | Olive and purple with a ribbed upper sleeve, or fine silver body with flat disc controls and red light. |
| Darth Maul, full and two detached examples | Repeated red studs, narrow rings, fluted ends and opposite joint faces. |
| Darth Sidious | Short barrel, copper scrolls and a gold dish. |
| Gilded talons | Gold flared tabs on the sixth design of the unlabelled colour study. Its owner is left unconfirmed. |

The two reference sheets are visual guides only. No model, bitmap, portrait, pre-lit environment or extracted texture is distributed.

## Data and inspection

Use `buildLightsaber(patch, textureQuality, geometryQuality)` from `@scenurgy/star-wars-pack/props/lightsabers`. The result includes `model` for the Models viewer, construction records, a local vocabulary and the requested transferable geometry. The long axis is X in a right-handed metre frame: A points toward −X, B toward +X. The grip and joint ports use stable semantic IDs and local poses. The optical ranges remain individually selectable even on a shared finish draw. Only permanent structural hilt stock has a conservative box proxy. This is a display prop, not a wearable or a combat, cutting or damage simulation.

Distance LOD is independent of local geometry budget and material quality. **Near / Mid / Far** sample progressively fewer meridians and discard fine engravings, secondary studs and then smaller relief. **Eco / Standard / High / Ultra** geometry selects 16 / 32 / 48 / 64 primary meridians. The material selector requests Eco / Standard / HD / Ultra HD metal, rubber and enamel stock detail. The inspector owns lighting, reflections and derivative-based relief; basic clients can fall back to the PBR swatches. Each blade is one analytic additive appearance. A camera ray measures distance to the short finite centre line; that profile yields a bright filament, a coloured shoulder, and soft falloff to transparent. The invisible convex draw bounds the affected pixels, not the silhouette of the effect. Its appearance is not changed by the stock lights or baked into other surfaces. The original affine control still changes each end independently. The [official reactor-core duel](https://www.starwars.com/video/reactor-core-duel) and this project's colour comparison informed the effect; no footage or image is distributed.

The SDK checks in [the integration fixture](../../../../tests/integration/assets/lightsabers.test.ts) count raw typed arrays, not GPU memory or runtime performance. Standard geometry, lit examples:

| Example | Triangles near / mid / far | Vertices near / mid / far | Buffer bytes near / mid / far | Draws near / mid / far |
| --- | ---: | ---: | ---: | ---: |
| Luke Skywalker, ANH / ESB | 4,000 / 1,840 / 760 | 9,488 / 4,344 / 1,804 | 251,712 / 115,296 / 47,856 | 8 / 8 / 5 |
| Darth Maul, TPM | 12,352 / 6,432 / 2,672 | 28,768 / 15,024 / 6,232 | 764,544 / 399,168 / 165,600 | 8 / 8 / 8 |

The two images above are unedited Babylon / Chromium captures at 1280 × 720 with HD materials, Ultra geometry and Near LOD. The inspection plan covers the active double, assembled hilt, both joint faces, separated and two-colour arrangements, single designs, plus the same camera at all three LODs. At the same camera and x=315, the red centre moved from RGB (243, 163, 154) to (255, 252, 252). The new 6 px shoulder is red and the 14 px sample matches the stage. The additional review covers daylight, night, near-axial perspective, independent colours, yellow and purple. The display glow does not illuminate neighbouring geometry. A matched-camera review caught and corrected broken highlights on shallow grip bands at Far: each ring now samples the same meridians as its sleeve. Far still drops alternating bands by design; choose Near for close inspection. A probe test checks the retained band at four angles for all twelve geometry / LOD combinations.

Run from the repository root. Use a new output directory for each visual comparison.

```sh
node_modules/.bin/vitest run --minWorkers=1 --maxWorkers=1 tests/integration/assets/lightsabers.test.ts
SCENURGY_REVIEW_SCOPED=1 SCENURGY_NO_GAMEPADS=1 SCENURGY_REVIEW_WIDTH=1280 node tools/provider-fixtures/asset-review.mjs review-lightsabers asset-packs/star-wars/props/lightsabers/optical-frames.json
```
