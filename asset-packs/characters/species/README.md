# Humanoid species

[Characters](../README.md) · [Human anatomy and wardrobe](../human/README.md)

The [profiles](profiles.ts) define original adult bipeds inspired by the supplied fantasy and space-opera species charts. A silhouette is a set of numeric preferences. Names never reach the anatomical charts. The reference images supply no runtime assets.

The [mixer](parameters.ts) admits the entire human parameter vocabulary plus independent species weights and [trait adjustments](traits.ts). Each profile weight is a finite number from 0 through 1. Divide all weights by the larger of 1 and their sum. The remaining influence stays human. A single value of 0.25 makes a quarter blend. Two values of 1 produce equal parents. Order in JSON is irrelevant.

For each signed preference, add the weighted values first. A positive result moves the user's slider that fraction of the way to 1, a negative result toward 0. This preserves the full domain with no clipping plateau. Body influence controls these changes and the ratio applied to the input height in metres. Pigment influence fades the new palette back toward manual swatches. Trait tuning rests at 0.5 for inheritance, fades to zero on the left and grows to full strength on the right. This allows a hornless drake or a human with antennae. Tails must exist to carry tail fins. Zero weights with neutral trims recover the starting human.

The unmodified controls remain serializable. Resolved anatomy is ephemeral and uses the same right-handed frame as the human charts, in metres with Y up, Z forward and positive X to the character's left. Wardrobe cuts, textile colours, grooming and cosmetics are independent selections.

Run `npm run test:unit -- species` from the repository root for decoding, normalization, order independence and numerical bounds.

## Facial proportions

The [head chart](../human/head/frame.ts) widens the orbital apertures inside the original eyelid patches. A lower-face projection advances the dental arches with the lips. The same chart lifts and broadens the dome, so headwear follows it. The [ear chart](../human/head/features.ts) blends between long pointed, high feline and fan-shaped ears on each side. Each ear keeps its occurrence identity. Shape changes use the original rig and its 52 expression channels. The three tessellations share the same landmarks.

## Cranial anatomy

The [crown](crown.ts) places two swept horns, eight shorter spurs, a six-ray crest, paired scalp streamers, antennae with bulbs, tusks and chin barbels on the same skull. Each starts in the local face chart. The [sweep](crown-sweep.ts) follows a curved axis with smoothly transported sections. Small roots extend into the skull to survive coarse tessellation. Growth below 0.005 omits the feature and its optical ranges. Each side and repeated ray owns a stable ID. The scalp pieces follow the head and the lower tusks follow expression displacements.

The combined 31 surfaces cost at most 10,304 / 4,688 / 1,984 additional triangles in the isolated near / mid / far sweep. The preview uses rigid attachment to the skull for scalp streamers. It does not simulate cloth, hair or soft-tissue contact with hats.

## Admission and replay

Open `characters:species` for `characters:Humanoid` in the [1.2 worker catalog](../worker-assets.ts). The type also has the aliases `alien` and `humanoid`. Call `speciesParameters` from `@scenurgy/characters-pack/species` to validate a partial appearance. For example, this request dresses three blended profiles in one outfit.

```json
{
  "saurian": 0.47,
  "lynx": 0.31,
  "reef": 0.22,
  "top": "suit",
  "neckwear": "tie",
  "gloves": "full",
  "bottom": "slacks",
  "shoes": "oxfords"
}
```

The [builder](builder.ts) seals the complete input, pack pin and rest construction. Reconstructing landmarks before tessellation prevents stale clothing, ports or joint positions from surviving an edited parameter record. The original `characters:human` operation keeps its own decoder. Older saves still resolve against 1.0 or 1.1. The replay test checks the 1.1 manifest hash and a pre-change default geometry digest.

## Body, wardrobe and motion

The 30 profiles share 28 adjustable traits, `bodyBlend` and `paletteBlend`. At full influence the profiles scale the starting height by 0.63 to 1.34. Head accessories can extend above that value. The [body frame](../human/body/frame.ts) resolves neck length, arm reach, shoulder and rib cage breadth before fitting clothes. At the 1.76 m reference height a fully extended neck gains 120 mm within the original stature. Full arm and breadth adjustments each add up to 20 percent. With neutral trait controls, setting `bodyBlend` to zero restores the manual proportions. Set `paletteBlend` to zero to keep the manual swatches.

The [body](body.ts) samples continuous pigment in bind space. Exposed forearms and shins can grow tufts and plates. Closed gloves and footwear suppress covered claws. The [tail](body-tail.ts) appends four joints to the 51-joint skeleton. Its curved centreline carries an optional pair of individually addressed fin lobes. The eight clips and 52 facial channels remain available. The wrist attachments and sole support ports come from the same fitted skeleton.

The [material palette](materials.ts) gives keratin horns and fur different roughness. Patterned skin is tissue. Opaque surface ranges keep stable part and finish identities across batching. Rays can distinguish horn sides, fin lobes, lapels and the nasal pad. Distant meshes lose fine whiskers and alternate tufts along with their optical ranges. The standing capsule approximates the trunk. Appendages have no separate physical contacts. Clothing has no simulated cut-outs for tails, sails or horns. These features can intersect fabric, and hats and hair can obscure small growths.

## Verification

Run `npm run test:builder -- --provider species` for the two [registry fixtures](../../../tests/integration/assets/species.test.ts). Run `npx vitest run tests/integration/assets/species.test.ts` for legacy and independent limb checks too. Triangles and buffer budgets are capped at 80,000 and 10 MiB near, 40,000 and 5 MiB mid, 18,000 and 3 MiB far. Each job builds just its requested tessellation.

The suit fixture uses the example above with height 1.52, face width 0.08, jaw width 0.9 and a bald scalp. The growth fixture sets all traits to one on a 2.1 m base with full Frost giant influence. The last column measures the flattened surface ranges in compact UTF-8 JSON separately from the typed buffers.

| Fixture | Detail | Vertices | Triangles | Buffer bytes | Draws | Ranges | Range bytes |
| ------- | ------ | -------: | --------: | -----------: | ----: | -----: | ----------: |
| Suit    | Near   |   28,422 |    47,723 |    3,513,326 |    28 |    239 |      14,322 |
| Suit    | Mid    |   13,553 |    21,881 |    1,551,626 |    28 |    199 |      11,862 |
| Suit    | Far    |    5,374 |     8,443 |      593,614 |    26 |    106 |       6,095 |
| Growth  | Near   |   38,741 |    66,235 |    4,773,182 |    23 |    312 |      18,872 |
| Growth  | Mid    |   17,246 |    29,033 |    2,056,818 |    23 |    260 |      15,611 |
| Growth  | Far    |    6,948 |    11,443 |      827,454 |    23 |    179 |      10,504 |

## What if?

The goal is to combine anatomy with an independent outfit. One shared frame serves a long-necked wearer in tailored sleeves and a scaled, clawed wearer in shorts. A fin without a tail yields no fin surface. Unknown controls and weights outside the closed unit interval fail admission. A new profile using existing traits needs numeric preferences and a gallery outfit. No geometry or motion branch reads its name. Other implementations of the same capability can register through the normal catalog. Explicit provider pins keep their meaning. This pack supplies adult bipeds and does not infer NPC roles or spawn actors. Extra limb pairs and quadrupeds would require new skeleton, motion and garment charts.
