# Independent fitted headwear

[Character equipment](../README.md) · [Wearable registration](../../wearables.ts) · [SDK](../../../../packages/asset-sdk/README.md)

[Headwear](builder.ts) registers `characters/headwear` as an exclusive occupant of `body:headwear`. It requires a humanoid head anchor and the resolved portrait chart. Current human and blended species cards provide that chart. A foreign rig lacking the required measurements fails instead of receiving a generic human cap.

The default cut is a baseball cap. The selector also offers a knit beanie, a felt fedora and a field hat. A normalized brim-width slider affects projecting cuts; the beanie has no bill. Crown and band use separate packed sRGB8 dyes. Roughness, weave and fading range from zero to one. Hair pigment and style remain owned by the body. Use the [original pattern](../../human/head/headwear.ts) and [hair fit](../../human/head/hair.ts) for the reference dimensions and the shared curved seat. The original 11 sculpt-mm allowance includes crown ease and cloth. Its nominal 8 + 3 mm reservation is not a bound on the projecting brim.

Only the hat and the compressed hairstyle are tessellated. Resolve the selected head chart at the actual standing height; never apply species scale a second time. Replace loose hair with the fitted hair tree, bind the emitted rigid weights to the real head palette index, and retain the original eyes, face, beard, ears and cranial appendages. The crown, band, brim and cap button remain independent hit ranges even where a finish is shared. The rotated pose still uses the single original character rig. No hidden head, duplicated full-body build or persistent wardrobe mutation is needed.

The original near/mid/far pattern recipes reduce radial and axial sampling, omit the far cap button and reserve fibre flow and fine weave for near. Cost is linear in generated hat and hair geometry. Ears and horns remain visible; this is not a boolean hole cutter, proof of clearance for arbitrary appendages, independent hair dynamics or new collision geometry.

Run `npx vitest run tests/unit/character-equipment-headwear.test.ts --maxWorkers=1 --minWorkers=1` from the repository root. The [suite](../../../../tests/unit/character-equipment-headwear.test.ts) compares the cap, trim and compressed braid against the original dressed build on a large horned hybrid, and checks all cuts and LODs on a small bald figure. For visual review, inspect frontal and side views of the band, brim, temple, locks and exposed ears at each level. The [standalone gallery](../../README.md#visual-review) is a reference for the historical pattern, not proof of the new composed rendering.

## Native Models review

![Fitted headwear · Default · native Babylon HD](context-headwear.jpg)

**Fitted headwear · Default** · 34,130 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
