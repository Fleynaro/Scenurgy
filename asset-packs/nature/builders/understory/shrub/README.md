# Woody shrubs, hedges and fruiting thickets

[Stock API and reproduction](../README.md) · [Canes, branches and foliage](index.ts) · [Flowers](../blossom.ts)

![Eight shrub growth habits in the asset browser](presets.jpg)

Open `/models.html?model=nature%2Fshrub`. Left to right: dog rose, autumn hedge,
winter canes, bilberry hummock; leeward scrub, flowering broom, evergreen screen, red winter fruit.

## How it grows

The basal crown crosses the local Y = 0 soil plane. Canes diverge by the golden turn;
a separate radial sequence varies their length even when fewer canes are retained.
Parent basis, arch, density, suppression and lift are independent. Each lateral grows
from the **retained** line of its cane. Each leaf uses a separately addressed draw
for weathering and a folded, tapering blade. The disc owns real petals. Fruit occurs
only on a non-flowering tip. The foliage density can be zero without turning off fruit,
so a bare winter berry bush does not require a new algorithm. Set density, flowers
and berries to zero for only wood. A broken cane has no terminal organs or children.
Age and dieback describe visual condition, not an ongoing biological simulation.

At the default seed 341 the first **Dog rose** preset differs from the numeric defaults
in height, canopy profile, lateral growth, foliage, fruit and flower shape. Its
measured **triangles / geometry bytes / visible slots**:

| Inspection | Close | Middle | Distant |
|---|---|---|---|
| 20,844 / 790,184 / 1,050 | 8,306 / 400,756 / 1,050 | 1,736 / 89,856 / 343 | 178 / 10,108 / 51 |

Measured construction JSON is 338,709 bytes, shared by all occurrences. The inspection
tier is expressly not a field-wide default. Middle drops alternating lateral sites
and leaves. Distant retains a subset of primaries and larger leaf silhouettes,
not every twig. A more adversarial recipe than all sliders at maximum is 16 intact
canes × six dressed stems each × twelve leaves and twenty petals, disease-free:
3,265 parts, 70,012 near triangles, 2,726,632 geometry bytes. Its distant output
is 212 triangles / 12,072 bytes. These values exclude instance buffers and draw passes.

## Numeric controls

The [schema and geometry](index.ts) share this domain. Ranges show min…max / pitch.
Unmarked ratios are dimensionless. Colours are packed sRGB8 integers. LOD is display-only.

| Pin | Effect | Domain | Default |
|---|---|---:|---:|
| `seed` | Growth seed | 1…999999 / 1 | 341 |
| `height` | Cane height | 0.15…4 / 0.01 m | 1.08 |
| `radius` | Crown reach | 0.08…3 / 0.01 m | 0.78 |
| `depth` | Depth / width | 0.12…1.9 / 0.01 | 0.85 |
| `spread` | Basal spread / reach | 0…0.4 / 0.01 | 0.1 |
| `dome` | Outer cane suppression | 0…1 / 0.01 | 0.39 |
| `lean` | Wind lean toward +X | -0.9…0.9 / 0.01 | 0.07 |
| `arch` | Cane arch | 0…1 / 0.01 | 0.35 |
| `crooked` | Lateral sinuosity | 0…1 / 0.01 | 0.26 |
| `variation` | Cane length variation | 0…1 / 0.01 | 0.34 |
| `canes` | Primary canes | 3…16 / 1 | 13 |
| `woodRadius` | Basal cane radius | 2…55 / 1 mm | 13 |
| `taper` | Tip / basal radius | 0.05…0.72 / 0.01 | 0.21 |
| `forks` | Lateral sites per cane | 0…5 / 1 | 5 |
| `occupied` | Lateral occupancy | 0…1 / 0.01 | 0.95 |
| `start` | First fork / cane | 0.04…0.82 / 0.01 | 0.22 |
| `forkLength` | Lateral / crown reach | 0.06…1 / 0.01 | 0.51 |
| `forkLift` | Lateral ascent | -0.38…1 / 0.01 | 0.47 |
| `leaves` | Leaf sites per twig | 3…12 / 1 | 11 |
| `density` | Leaf occupancy | 0…1 / 0.01 | 0.96 |
| `clear` | Leaf-free basal fraction | 0…0.88 / 0.01 | 0.16 |
| `bladeLength` | Leaf length | 14…320 / 1 mm | 133 |
| `width` | Leaf width / length | 0.06…1 / 0.01 | 0.63 |
| `point` | Tip exponent | 0.04…1 / 0.01 | 0.38 |
| `fold` | Cross fold | -0.61…0.61 / 0.01 | 0.26 |
| `curl` | Blade arch | -0.52…0.52 / 0.01 | 0.17 |
| `lift` | Leaf lift | -0.8…0.95 / 0.01 | 0.39 |
| `twist` | Spiral twist | 0…1 / 0.01 | 0.39 |
| `divergence` | Successive leaf angle | 10…180 / 1 ° | 137 |
| `flowers` | Blooming tips | 0…1 / 0.01 | 0.27 |
| `berries` | Fruit on non-flowering tips | 0…1 / 0.01 | 0.12 |
| `berrySize` | Berry radius | 3…42 / 1 mm | 16 |
| `cluster` | Fruits per tip | 1…6 / 1 | 4 |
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
| `broken` | Snapped cane fraction | 0…1 / 0.01 | 0.03 |
| `disease` | Leaf dieback | 0…1 / 0.01 | 0.02 |
| `fall` | Autumn pigment | 0…1 / 0.01 | 0 |
| `age` | Age and bark darkening | 0…1 / 0.01 | 0.34 |
| `bark` | Outer bark | sRGB8 swatch | #62503c |
| `leaf` | Older leaves | sRGB8 swatch | #2a541f |
| `fresh` | New growth | sRGB8 swatch | #94b944 |
| `senescent` | Autumn and dieback | sRGB8 swatch | #ca6232 |
| `fruit` | Fruit | sRGB8 swatch | #9f1830 |
| `roughness` | Surface roughness | 0.12…1 / 0.01 | 0.82 |
| `variance` | Local colour variation | 0…1 / 0.01 | 0.36 |
| `detail` | LOD (0 = close) | 0…3 / 1 | 0 |

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../../../previews/hd/README.md).

**Shrub & thicket · Dog rose**

![Shrub & thicket, Dog rose, rendered in the asset inspector](../../../previews/hd/shrub.jpg)
