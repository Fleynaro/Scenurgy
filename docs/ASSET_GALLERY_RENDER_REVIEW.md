# Models: native HD review

The [frame index](asset-gallery-review.json) maps every installed Models
card to a visually reviewed native Babylon image and its SHA-256 digest.
This review covers **452 cards in 22 asset packs**. It is one accepted
representative view per card, not certification of every preset, control
combination, LOD or camera angle. Selected materials also have matched
close or grazing frames. The original renders are linked from the
corresponding builder or module READMEs.

## Use and reproduce

In Models, turn **Scene** on, select **Scene view** and choose **HD**.
The same shared orbit, deck, interior and landscape lighting profiles
are reused across packs. Use **Scene** off for neutral inspection.
Quality changes sampling, not the chosen geometry LOD, model,
collision, or saved World. The planet builder’s optional
**Close-up maps · 2K** evaluates the seeded material at higher native
resolution; it does not upscale a frame and it costs more texture
memory. The regular planet preset does not silently allocate those maps
when you switch to HD.

The [batch capture tool](../tools/provider-fixtures/README.md#catalog-review-captures)
supports explicit cameras, bounded native 16:9 dimensions, and lossless
PNG checks. Pack README plans contain the actual card keys, selected
presets, and inspection cameras. The checks use real WebGL in
Chromium with SwiftShader, not CPU geometry thumbnails or reference
photography. Textures contain material response, not baked lighting.

## Where to start

- Star Wars: [Naboo and Invisible Hand](../asset-packs/star-wars/levels/review/README.md),
  [Jedi Temple](../asset-packs/star-wars/levels/jedi-temple/README.md),
  [Death Star interior](../asset-packs/star-wars/levels/death-star/README.md),
  [Venator decks](../asset-packs/star-wars/levels/venator/README.md),
  [spacecraft](../asset-packs/star-wars/spacecraft/README.md),
  [props](../asset-packs/star-wars/props/README.md).
- Interiors and stock: [Levels](../asset-packs/levels/README.md),
  [furniture](../asset-packs/furniture/README.md),
  [indoor props](../asset-packs/indoor-props/README.md),
  [character equipment](../asset-packs/wardrobe/README.md).
- Outdoor and space: [Nature](../asset-packs/nature/previews/hd/README.md),
  [Settlements](../asset-packs/settlement/previews/hd/README.md),
  [Vehicles](../asset-packs/vehicles/previews/hd/README.md),
  [Cosmos](../asset-packs/cosmos/previews/hd/README.md).

## Limits

This pass does not remake every mesh as a photoreal asset. Some legacy
placement models are intentionally low polygon, and an isolated open
mating port is not a finished level. A sharp HD view also does not
guarantee sufficient source texture resolution at arbitrary zoom.
The connected Jedi Temple's reviewed LOD 1 view measures 283,568
triangles and 492 draws. Hardware and mobile frame rates were not
measured. Use the recorded draws, geometry and texture bytes as budget
evidence, not a mobile performance claim.
