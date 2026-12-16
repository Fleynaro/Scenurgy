# Original Ara tailored shorts

[Wardrobe](../../README.md) · [Pinned importer](../../../../tools/ara-wardrobe/lower-catalog.py) · [Source receipt](generated/lower-bottoms-provenance.json)

One independent waist/legs slot item from the pinned Ara / MakeHuman CC0
`female_casualsuit02` proxy. The selected two islands retain all 1,482 source
quads, including the separate front button, their source UVs, control points,
and original skin references. The original top is not part of this item.
It shares one source mesh across compatible adult body shapes. Different
dyes and washes are procedural; no original texture image is copied.

In Models, open **Characters → Human → Outfit**, find **Ara · tailored
shorts**, and replace the equipped jeans. Other body slots and the
starter outfit are unchanged. Original cut, Slate and Olive presets
change material controls without adding geometry.

![Original Ara shorts across six actual characters](shorts-six-body.png)

Actual Babylon HD/Near at a fixed world scale. Top row: slim 1.60 m,
reference 1.74 m, athlete 1.92 m. Bottom row: petite 1.48 m, athletic 1.68 m,
full 1.82 m. The existing shirt and shoes provide context and are not changed.
In addition to the six standing images, one representative 24-phase
skeletal walk was rendered and the three boundary phases visually checked.
[Fit regression](../../../../tests/integration/assets/ara-lower-shorts.test.ts)
compares signed draw data across all three body LODs, dye changes and
removal, and checks actual exposed geometry at bind and two motion phases.
This does not establish collision-free behavior in other poses or imply
cloth simulation.

## Modular waist visibility

The [waist regression](../../../../tests/integration/assets/ara-join-candidate.test.ts) keeps an intentionally broken provider as a negative control.

The two proxy meshes remain independent. Each original carries an interior
skin exclusion mask for its upstream outfit. Combining the high-hem shirt
with unrelated low-rise tailored shorts can leave a strip where the two
signed masks exclude original skin but neither fitted garment is actually
present. This is a rendering gap, not a rigid attachment or an issue with
the original garment geometry.

The shorts opt into an anchored waist overlap check after both pieces
are fitted. Only original skin faces in the two masks' seam strip are
eligible for restoration. Cloth positions, topology, UVs, materials and
skin influences do not change. Mixed faces are clipped only where needed,
sharing the original skin atlas, retaining indexed source correspondence
and interpolating bind normals, weights and sparse corrections. Unrelated
masks still apply. There is no extra full-body or clothing copy, external
cloth simulator or per-animation-frame refit.

The numerical review covered six bodies, three body LODs, a standing
bind, two native walk samples and a torso twist (72 checks). The selected
Near comparison has zero unsupported depth at each pointed side angle on
all six bodies. The view does not promise eliminating every visible cloth
intersection for untested motion or arbitrary layer combinations. The
largest isolated residual was one 2.76 mm sample, with no continuous open
arc. The largest actual boundary patch added 145 skin vertices across
this grid, with the original atlas pixels shared. The starter shirt +
jeans, existing Ara dress and shorts worn alone were compared bytewise
against the preceding composition; these outputs are unchanged.
