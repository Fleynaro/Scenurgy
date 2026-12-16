# Ara wardrobe · original proxy pieces

Five initial fit records from the pinned [Ara / MakeHuman CC0 dataset](https://github.com/olatunde85/3d-gen/blob/dffcad4e301f887a38b9631360f476deb87a7da3/LICENSE). The Quick Build recipe that displays **in casual clothes** selects
original proxies `male_casualsuit01` with `shoes01`; similar styles from the original catalog are not treated as additional release cuts ([upstream recipe](https://github.com/olatunde85/3d-gen/blob/dffcad4e301f887a38b9631360f476deb87a7da3/src/app/ui/quick-data.ts#L99-L104)). The fitted cut is shared across builds and both human anatomy controls; alternate garments are styles, not pre-baked sizes. Exact original seams and shape do not imply a copy of the upstream diffuse JPG. Native procedural materials preserve the original UV chart and are adjustable.

The male shirt and jeans are two authored UV island groups. Their 84 coinciding boundary vertices retain exact original position references and skin weights. No replacement panels or triangles were made. Toigo’s halter midi dress is the intact original one-piece proxy with below-waist articulated drape. The boots retain original left/right and sock geometry as one paired item. Fedora has no native skin-deletion mask; standalone preview hides hair for this style and rejects crowns it cannot accommodate.

The pinned converter is `tools/ara-wardrobe/convert.py`. Only licensed local proxy meshes and their original per-corner UVs, per-axis deformation rulers, original face IDs and body masks are repacked, not the Ara editor or its texture files. Runtime imports a native binding interface of the character package, not Ara's code. Each of a garment vertex's source points is read from the current 19,158-sample morphed body cage. Its residual offsets follow the corresponding current measured scales. Authored geometry is retained in all three character LODs in this initial import; do not report a garment-specific simplification where none has been approved.

Masks are the pinned outfit's protected interior deletion set, partitioned between top and bottom by their original covered body geometry. Shoe masks stay with their own items. Removing items recomposes the saved body; it does not delete vertices permanently. Garment material controls do not change occupation or source shape. Changes in pose use the already fitted SDK 61-joint rig; fit is called by outfit/appearance builds, not per animation frame.

## Additional upper cuts

Use `python3 -B tools/ara-wardrobe/tops.py PINNED_ARA_ZIP NEW_OUTPUT_DIR`
with the same signed archive as the base importer. Compare the output against
[the generated upper cuts](imported/tops/generated/provenance.json). Each
cut uses its authored upper island, not a complete outfit, alternate
sizes, texture files or a second copy of the same silhouette. Lower
islands are not added again. Coverage follows actual sleeve length.
These cuts use the mid channel so a previously fitted base trouser can
contribute its exact support. Only the inner torso group is exclusive;
outerwear remains a separate layer. Positive clearance is measured against finite, similarly oriented local triangles
on visible skin and the lower garment. No skin-deletion mask is expanded.
The long sleeve shares the C2 wrist correction; the cut's own original
source mask, UVs and current actor's 61-joint binding remain in effect.

The short sports hem deliberately shows the waist. Its medial sleeve can
borrow at most 48 percentage points from adjacent moving arm skin where
chest cage weights would let the exposed arm penetrate during a swing.
The authored bind shape and every other layer stay unchanged.

## Outerwear

`wardrobe.ara-smart-jacket` uses an original jacket and an optional front
panel from one authored outfit. It is a separate outer torso/arms layer,
not a replacement T-shirt. Use **Collar and shirt front** to remove or
restore the separate sewn insert; an independent sleeved shirt is not
admitted under this narrow cut. Other garments keep their existing rules.
Rebuild the original source record with
`python3 -B tools/ara-wardrobe/outer.py PINNED_ARA_ZIP NEW_OUTPUT_DIR`.
See the [review](imported/reviews/ara-smart-jacket/README.md).

## Workwear

`wardrobe.ara-work-bib` is one original pair of full-length bib overalls
with an attached short-sleeve insert. Edit the cloth, insert, side
fasteners and optional blank tag separately. The two previously verified boot pairs (Shoes 01 and Shoes 03)
may be selected for this workwear setup. The hard shoe upper can support the trouser cuff
before the soft socks follow it; without shoes there is no boot correction.
The procedure creates no extra rendered garment. Rebuild the signed
source with `python3 -B tools/ara-wardrobe/workwear.py PINNED_ARA_ZIP NEW_OUTPUT_DIR`.
See [the comparison and receipt](imported/reviews/ara-work-bib/README.md).

## Wrist accessories

- [Right wrist bangles](imported/reviews/ara-bangles/README.md) keep the original three-loop cut.
- [Leather gloves](imported/reviews/ara-gloves/README.md) use the original two-hand cut as one removable item.

Both use the signed Ara exports as fitting stock and procedural finish
controls. They occupy separate channels but are alternative exposed-wrist
looks: Models replaces one explicitly rather than stacking both. Neither
is added to the starter outfit. The linked sheets show the same six
body profiles and two recorded movement frames for each piece.

## Fit comparison and source evidence

See [the same-item comparison READMEs](imported/reviews/README.md).
Every comparison runs the original item on the six agreed different adult bodies
at one world scale. The [source test](../../tests/integration/assets/ara-wardrobe-source.test.ts),
[shoe layering test](../../tests/integration/assets/ara-wardrobe-shaft.test.ts) and
[contact audit](../../tests/integration/assets/ara-wardrobe-contact.test.ts) are
separate from visual acceptance. The contact audit measures actual indexed
triangles in both directions, including posed body and clothing. Its bounded
open-cuff tolerance is not a claim of full cloth simulation.

[Original Ara Aviators](imported/reviews/ara-aviators/README.md) is a sixth optional item. It uses the separate Ara character-export grant and is not a MakeHuman proxy. It does not change starter outfits.

[Shared eyewear registration](imported/OPTICAL_FIT.md) preserves the three source styles.

[Tailored shorts](imported/lower/README.md) is a separate waist/legs choice with a six-body fit and a joint coverage correction.

[Original lug-sole lace-up boots](imported/lower/FOOTWEAR.md) is an independent footwear choice, with separately verified shorts and jeans cuff combinations.

[Wide-sole shoes (Shoes 02)](imported/reviews/ara-shoes02/README.md) are an independent original pair, verified with shorts and the starter jeans. Workwear was not requalified for this pair.

[Original Toigo formal trousers](imported/reviews/ara-toigo-formal-trousers/README.md) are an independent lower cut. It retains the signed trouser panels, not the original jacket or textures.
