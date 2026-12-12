# Humanoid species

[Characters](../README.md) · [Human anatomy and wardrobe](../human/README.md)

The [profiles](profiles.ts) define original adult bipeds inspired by the supplied fantasy and space-opera species charts. A silhouette is a set of numeric preferences. Names never reach the anatomical charts. The reference images supply no runtime assets.

The [mixer](parameters.ts) admits the entire human parameter vocabulary plus independent species weights and [trait adjustments](traits.ts). Each profile weight is a finite number from 0 through 1. Divide all weights by the larger of 1 and their sum. The remaining influence stays human. A single value of 0.25 makes a quarter blend. Two values of 1 produce equal parents. Order in JSON is irrelevant.

For each signed preference, add the weighted values first. A positive result moves the user's slider that fraction of the way to 1, a negative result toward 0. This preserves the full domain with no clipping plateau. Body influence controls these changes and the ratio applied to the input height in metres. Pigment influence fades the new palette back toward manual swatches. Trait tuning rests at 0.5 for inheritance, fades to zero on the left and grows to full strength on the right. This allows a hornless drake or a human with antennae. Tails must exist to carry tail fins. Zero weights with neutral trims recover the starting human.

The unmodified controls remain serializable. Resolved anatomy is ephemeral and uses the same right-handed frame as the human charts, in metres with Y up, Z forward and positive X to the character's left. Wardrobe cuts, textile colours, grooming and cosmetics are independent selections.

Run `npm run test:unit -- species` from the repository root for decoding, normalization, order independence and numerical bounds.

## Facial proportions

The [head chart](../human/head/frame.ts) widens the orbital apertures inside the original eyelid patches. A lower-face projection advances the dental arches with the lips. The same chart lifts and broadens the dome, so headwear follows it. The [ear chart](../human/head/features.ts) blends between long pointed, high feline and fan-shaped ears on each side. Each ear keeps its occurrence identity. Shape changes use the original rig and its 52 expression channels. The three tessellations share the same landmarks.
