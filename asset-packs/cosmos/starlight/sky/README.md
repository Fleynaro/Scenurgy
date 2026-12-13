# Camera-relative star sky

[Starlight](../README.md) · [Catalogue, optical controls and examples](index.ts)

`star-sky` provides Dark Milky Way, Binary field, Deep sparse and Galactic
nucleus. The local observer is at zero. All draws are unlit backgrounds,
not world objects: exclude them from selection, collisions and object framing.
`skyRadius` sets a display distance, not a stellar parallax measurement. Allow
a two-percent outer margin for unresolved light. No solid dome or terrain
exists. Set `airglow` to zero for just the point-spread functions.

A uniform polar cosine keeps the halo isotropic. A separate Gaussian latitude
population follows a periodic warped midplane. Bulge width, disc fraction and
inclination are independent. Angular noise and a redder extinction lane shape
a faint open emission ribbon. Its alpha is capped at 0.35. The visual reference
is a dark-sky photograph: numerous faint sources, rare bright stars, a tilted
galactic band and intermittent dust. No actual astrometric catalogue is implied.

Each primary has a stable counter address. A visual double is placed by
great-circle separation (degrees) in a local tangent frame; changing one
system cannot consume randomness intended for later stars. Temperatures
mix cool and hot populations. Apparent counts use a magnitude law and
compressed exposure. The `pointRadiusArcmin` control describes optical blur,
not a physical radius. Inward tangent discs have transparent edges.

The batched point draw binds `sky.system.N.primary` and optional
`sky.system.N.companion` to separate index ranges, not separate scene nodes.
`sky.unresolved.band` is a second draw. Near/mid/far retain the first
100/50/25 percent of systems and use 8/6/4 facets per source. The diffuse band
uses 320/160/80 longitude segments. The largest admitted catalogue has
16000 primaries plus 16000 companions before LOD.

| Recipe              | Draws | Triangles | Vertices | Buffer bytes | Ranges |
| ------------------- | ----: | --------: | -------: | -----------: | -----: |
| Dark Milky Way near |     2 |    122032 |   112071 |      5947224 |  10135 |
| Dark Milky Way mid  |     2 |     40564 |    40691 |      2114408 |   5055 |
| Dark Milky Way far  |     2 |     12616 |    13947 |       709272 |   2515 |
| Upper bounds near   |     2 |    296960 |   308865 |     15918120 |  32001 |

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../../previews/hd/README.md).

**Star sky · Dark Milky Way**

![Star sky, Dark Milky Way, rendered in the asset inspector](../../previews/hd/star-sky.jpg)
