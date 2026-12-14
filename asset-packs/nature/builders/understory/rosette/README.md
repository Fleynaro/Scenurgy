# Rosettes, flowers and fronds

[Understory stock, conventions and test commands](../README.md) · [Implementation](index.ts)

![Eight editable rosette examples, actual Gallery renders](presets.jpg)

Open `/models.html?model=nature%2Frosette`. Left to right: field daisies, lady fern, poppy
clump, spiral succulent; bell cups, broad hosta, dry meadow, golden rudbeckia.

A spiral of leaves leaves the basal crown at local Y = 0. Inner reaches, droop, blade shoulder,
tip taper, twist and scalloping determine its profile. A positive leaflet count adds matched
pinnae along the reduced midrib, not a detached high-detail path. Edge serrations are sampled
at close range rather than aliased into false low-frequency lobes. Stem count is independent of
leaf pairs. Broken stems lose their own disc and petals. Each remaining flower has one central
disc and separately addressable radial petals, with independent curvature, spread, centre
pigment and margin. The basal crown can be seen in the unplanted Gallery. The model has no
simulated growth, wind or petal translucency.

Default seed 341, measured **triangles / geometry bytes / visible slots**:

| Inspection | Close | Middle | Distant |
|---|---|---|---|
| 3,496 / 124,736 / 93 | 1,364 / 56,104 / 93 | 239 / 11,074 / 32 | 73 / 3,998 / 20 |

The prepared default construction is 28,510 UTF-8 JSON bytes once per stock. Thinning first
drops rib topology, then pairs and petals; the far tier is a sparse silhouette only.


## Numeric controls

The [schema and geometry](index.ts) share this domain. Ranges show min…max / pitch.
Unmarked ratios are dimensionless. Colours are packed sRGB8 integers. LOD is display-only.

| Pin | Effect | Domain | Default |
|---|---|---:|---:|
| `seed` | Growth seed | 1…999999 / 1 | 341 |
| `spread` | Longest frond reach | 0.04…1.6 / 0.01 m | 0.23 |
| `height` | Leaf crown height | 0.04…1.8 / 0.01 m | 0.16 |
| `depth` | Depth / width | 0.22…1.8 / 0.01 | 0.93 |
| `leaves` | Primary leaves | 5…40 / 1 | 20 |
| `inner` | Centre leaf reach / outer | 0.04…1 / 0.01 | 0.36 |
| `divergence` | Successive turn | 5…180 / 1 ° | 137 |
| `sway` | Leeward sweep | -0.88…0.88 / 0.01 | 0.01 |
| `irregularity` | Frond length variation | 0…1 / 0.01 | 0.33 |
| `arch` | Mid-frond rise | 0…1 / 0.01 | 0.42 |
| `fall` | Outer leaf droop | 0…1 / 0.01 | 0.69 |
| `width` | Leaf width / reach | 0.015…0.9 / 0.005 | 0.21 |
| `bend` | Blade curl | -0.8…0.8 / 0.01 | 0.53 |
| `taper` | Tip exponent | 0.06…2 / 0.01 | 0.63 |
| `shoulder` | Blade base fill | 0.04…1 / 0.01 | 0.34 |
| `lobes` | Edge lobes | 0…12 / 1 | 5 |
| `notch` | Lobe depth | 0…1 / 0.01 | 0.16 |
| `twist` | Spiral twist | -1…1 / 0.01 | 0.21 |
| `pairs` | Pairs of leaflets | 0…16 / 1 | 0 |
| `leafletLength` | Leaflet / parent reach | 0.05…0.58 / 0.01 | 0.24 |
| `leafletWidth` | Leaflet width / length | 0.08…0.78 / 0.01 | 0.28 |
| `sweep` | Leaflet retreat from axis | 0.12…1 / 0.01 | 0.61 |
| `stems` | Flowering stems | 0…18 / 1 | 6 |
| `rise` | Flower stem height | 0.03…2.1 / 0.01 m | 0.34 |
| `reach` | Stem spread / leaf reach | 0…1.7 / 0.01 | 0.57 |
| `stalk` | Stem radius | 0.8…16 / 0.1 mm | 2.3 |
| `petals` | Petals per flower | 3…20 / 1 | 10 |
| `petalLength` | Petal length | 5…98 / 1 mm | 27 |
| `petalWidth` | Petal width / length | 0.08…1.2 / 0.01 | 0.47 |
| `petalCup` | Petal cup (− = reflexed) | -1…1 / 0.01 | 0.08 |
| `petalArch` | Petal arch | 0…1 / 0.01 | 0.29 |
| `petalPoint` | Petal point | 0…1 / 0.01 | 0.25 |
| `disc` | Flower centre / petal length | 0.08…0.98 / 0.01 | 0.37 |
| `petal` | Petal base | sRGB8 swatch | #ffe7a4 |
| `margin` | Petal edge | sRGB8 swatch | #fffaf1 |
| `pollen` | Flower heart | sRGB8 swatch | #efac2d |
| `wilt` | Wilted frond fraction | 0…1 / 0.01 | 0.06 |
| `broken` | Broken flower stalks | 0…1 / 0.01 | 0 |
| `mature` | Mature blade | sRGB8 swatch | #3e6b22 |
| `fresh` | Young blade | sRGB8 swatch | #96b938 |
| `litter` | Wilted blade | sRGB8 swatch | #966239 |
| `roughness` | Surface roughness | 0.12…1 / 0.01 | 0.82 |
| `variance` | Local colour variation | 0…1 / 0.01 | 0.36 |
| `detail` | LOD (0 = close) | 0…3 / 1 | 0 |

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../../../previews/hd/README.md).

**Wildflowers & fronds · Field daisies**

![Wildflowers & fronds, Field daisies, rendered in the asset inspector](../../../previews/hd/rosette.jpg)
