# Grass and reed grammar

[Understory stock, conventions and test commands](../README.md) · [Implementation](index.ts)

![Eight grass and reed recipes, actual Gallery renders](presets.jpg)

Open `/models.html?model=nature%2Fgrass`. Left to right: meadow fescue, mown verge, wetland rush,
dune grass; ripe grain, blue tussock, trampled bank, plume grass.

The origin is the basal centre in metres. Roots are intentionally slightly below the soil;
the bare inspector has no soil layer. A golden turn and square-root radius distribute blade
sites in a disk before depth stretch. A length-dependent outward throw, wind drift and cubic
tip fall control each blade. Early tiers keep its curved central fold. Spikelets are separate
children of each seed head and are removed before thinning the culms. Zero culms removes
all head geometry even with nonzero grains. Heat and dry pigments do not remove shoots;
breakage does shorten them. No wind simulation is implied.

Default seed 341, measured tuples of **triangles / geometry bytes / visible slots**:

| Inspection | Close | Middle | Distant |
|---|---|---|---|
| 3,816 / 152,656 / 215 | 978 / 45,268 / 115 | 291 / 13,506 / 38 | 89 / 4,814 / 20 |

The prepared default construction is 57,147 UTF-8 JSON bytes once per stock, not per instance.
At distance fewer, wider blades hint at the clump; fine seed detail is intentionally lost.


## Numeric controls

The [schema and geometry](index.ts) share this domain. Ranges show min…max / pitch.
Unmarked ratios are dimensionless. Colours are packed sRGB8 integers. LOD is display-only.

| Pin | Effect | Domain | Default |
|---|---|---:|---:|
| `seed` | Growth seed | 1…999999 / 1 | 341 |
| `height` | Mature blade height | 0.06…2.8 / 0.01 m | 0.48 |
| `radius` | Basal spread | 0.02…0.8 / 0.01 m | 0.13 |
| `depth` | Depth / width | 0.15…1.8 / 0.01 | 0.85 |
| `blades` | Blade count | 12…280 / 1 | 116 |
| `irregularity` | Length variation | 0…1 / 0.01 | 0.37 |
| `fan` | Outward spread / height | 0…1.8 / 0.01 | 0.58 |
| `arch` | Tip droop | 0…1 / 0.01 | 0.44 |
| `drift` | Wind bend toward +X | -1…1 / 0.01 | 0.12 |
| `width` | Blade width | 2…85 / 1 mm | 11 |
| `taper` | Taper exponent | 0.04…2 / 0.01 | 0.59 |
| `twist` | Twist | 0…1 / 0.01 | 0.65 |
| `fold` | Midrib fold | -0.75…0.75 / 0.01 | 0.26 |
| `waves` | Edge undulation | 0…1 / 0.01 | 0.12 |
| `culms` | Flowering stems | 0…18 / 1 | 7 |
| `stemHeight` | Culm / mature blade | 0.7…2.2 / 0.01 | 1.42 |
| `stemRadius` | Stem radius | 1…14 / 0.5 mm | 2 |
| `spikeLength` | Seed head / culm | 0.04…0.5 / 0.01 | 0.16 |
| `spikeWidth` | Head radius | 1…38 / 1 mm | 6 |
| `grains` | Individual spikelets | 0…21 / 1 | 12 |
| `grainSplay` | Spikelet splay | 0…1 / 0.01 | 0.45 |
| `dry` | Dry blade fraction | 0…1 / 0.01 | 0.15 |
| `scorch` | Heat-stressed tips | 0…1 / 0.01 | 0.06 |
| `broken` | Shortened shoots | 0…1 / 0.01 | 0.04 |
| `root` | Basal sheath | sRGB8 swatch | #34431c |
| `green` | Blade body | sRGB8 swatch | #739331 |
| `young` | New tips | sRGB8 swatch | #b4c65e |
| `straw` | Dry blades | sRGB8 swatch | #b38c54 |
| `grain` | Seed husks | sRGB8 swatch | #e1c798 |
| `roughness` | Surface roughness | 0.12…1 / 0.01 | 0.82 |
| `variance` | Local colour variation | 0…1 / 0.01 | 0.36 |
| `detail` | LOD (0 = close) | 0…3 / 1 | 0 |

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../../../previews/hd/README.md).

**Grass & reeds · Meadow fescue**

![Grass & reeds, Meadow fescue, rendered in the asset inspector](../../../previews/hd/grass.jpg)
