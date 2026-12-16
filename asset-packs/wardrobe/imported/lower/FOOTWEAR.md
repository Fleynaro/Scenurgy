# Original Ara lug-sole lace-up boots

[Wardrobe](../../README.md) · [Pinned importer](../../../../tools/ara-wardrobe/lower-catalog.py) · [Source receipt](generated/lower-boots-provenance.json)

One independent paired original Ara / MakeHuman CC0 shoe mesh, `shoes03`.
This stock is not an alias of the older ankle boots. The low-cut silhouette, toe, heel and lacing
are preserved in all three body LODs. The exporter checked
that other catalog variations sharing the exact same authored geometry
are material aliases, not separate copies. This asset does not include
Ara’s separate procedural tall boot shaft.

The original 3,624 leather and 504 sock triangles use the same fitted
position and rig buffers. The sock role comes from the exact original
detached mesh islands rather than a material name or height guess.
A body slot alone does not mean a cuff covers the sock. Only points
under actual neighbouring opaque trouser geometry are adjusted. The
original shorts and bare socks do not trigger height or stock changes.
Leather never follows this underlap adjustment. Material dyes and wear
are procedural and do not duplicate topology or load a source image.

In Models, open **Characters → Human → Outfit** and choose **Ara ·
lug-sole lace-up boots**. Changing footwear does not replace your shirt
or jeans; you can also switch separately to **Ara · tailored shorts**.
The starter preset is unchanged.

![The same Ara boots beneath jeans on six wearers](jeans-boots-six.png)

![The same Ara boots beneath shorts on six wearers](shorts-boots-six.png)

Top row: slim 1.60 m, reference 1.74 m, athlete 1.92 m. Bottom row: petite
1.48 m, athletic 1.68 m, full 1.82 m. Native HD/Near views use one scale
and fixed camera; the character and all clothes are fitted by the engine.

![Original starter ankle shoe (left), original lug stock (right), identical wearer, dye and camera](original-ankle-and-lug-side.png)

[Fit and underlap regression](../../../../tests/integration/assets/ara-lug-boots-fit.test.ts)
checks the same six builds across three body LODs and real standing,
walking and seated ankle positions. Useful sample coverage, not proof
of perfect contact on untested moves or every pant cuff.
