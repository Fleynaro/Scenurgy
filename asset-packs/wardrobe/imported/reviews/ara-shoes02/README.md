# Original Ara Shoes 02: wide-sole slip-ons

[Wardrobe](../../../README.md) · [Source receipt](../../lower/generated/shoes02-provenance.json)
· [Capture and fit receipt](frames.json)

This intact CC0 Ara pair comes from `proxies/shoes_shoes02.pack`. The separate
original upper/sole and socks are 2,560 and 504 triangles. Shoes 05 and 06
share this geometry; the dye and finish controls give variants without another
mesh. The original UVs are retained; runtime colors and grain are procedural,
not copied texture files. The original shoe stock is retained at Near, Mid
and Far; only the body mesh changes LOD in this test. No shoe simplification or
workwear fit is claimed.

In **Models → Characters → Human → Outfit**, choose **Ara · Low-profile
wide-sole shoes**. The original default outfit is unchanged. To wear shorts,
replace the trousers separately. The independent socks adjust only where they
are physically covered by trouser fabric; the shoe shell does not change.

![Shoes 01, Shoes 02, Shoes 03: same wearer, dye, camera and live studio lighting](../ara-shoes02-side.png)

![The same Shoes 02 under jeans on six different wearers](../ara-shoes02.png)

Top row: slim 1.60 m, reference 1.74 m, athlete 1.92 m. Bottom row: petite
1.48 m, athletic 1.68 m, full 1.82 m. These are actual HD Near frames
with identical wardrobe settings other than the body. Fit checks include all
three body LODs, sampled walking/installed sitting, and uncovered socks with
shorts. The rear denim crease is also present over the original Shoes 01 in
the same native pose. This does not assert perfect contact on untested poses.

The standalone source exporter is
`python3 -B tools/ara-wardrobe/shoes02.py PINNED_ARA_ZIP NEW_OUTPUT_DIR`.
Its `roles.ts` corresponds to `lower/generated/shoes02-roles.ts` in this pack.
