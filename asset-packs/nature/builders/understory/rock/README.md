# Fractured stone and spalls

[Stock API and reproduction](../README.md) · [Geology and shader parameters](index.ts) · [Shell writer](../forms.ts)

![Eight outcrop, shard and pebble examples in the asset browser](presets.jpg)

Open `/models.html?model=nature%2Frock`. Left to right: lichen granite, river pebble,
red canyon, basalt scree; folded slate, frosted summit, ironstone, quartzitic ridge.

## Surface construction

Start in a normalized geological frame. A radial superellipsoid changes continuously
from a rounded pebble to blocked faces. Intersect its radial distance with the top cut
and positive-distance planes before adding directional weathering. Three different
scales of distortion drive the outline, pitting and fine grain. The band coordinate
is shared by the bedding relief and mineral tint; shear, taper, orientation and the
three metric diameters are independent. These are nominal dimensions, not an exact
post-erosion box. The clipped lower lobe seats on Y = 0. Raising embedment lowers the
centre without lifting any spall off that plane, even as the LOD changes. This is a
visual datum, not a physics contact. Each detached flake has its own seed lane, pose
baked into the common asset frame, surface ID and optical range. Set rubble to zero
for a single stone. Overlap of decorative chips is intentional.

Normal samples straddle the actual deformed surface in a tangent frame including the
poles. At sharp ledges a smoothed normal can face across a coarse triangle. The
[orientation check](../mesh.ts) preserves closed silhouette winding using the interior
witness and changes only conflicting normal neighborhoods, with a bounded whole-shell
fallback. Independent regression checks require positive volume and paired directed
edges. Stains, oxide, dampness and pale veins modulate the same stone, not additional
pretend foliage, water or ore parts. The Gallery adds its shared grain and wear effects
to the vertex tint. The outcrop supplies no collision or load-bearing guarantee.

Default seed 1801, measured **triangles / geometry bytes / visible slots**:

| Inspection | Close | Middle | Distant |
|---|---|---|---|
| 6,208 / 162,128 / 9 | 1,080 / 28,560 / 6 | 228 / 6,248 / 4 | 50 / 1,460 / 2 |

Default construction JSON is 3,176 bytes per stock. The distant form deliberately
drops small flakes, narrow seams and much of the relief. No separate detail texture is stored.

## Numeric controls

The [schema and geometry](index.ts) share this domain. Ranges show min…max / pitch.
Unmarked ratios are dimensionless. Colours are packed sRGB8 integers. LOD is display-only.

| Pin | Effect | Domain | Default |
|---|---|---:|---:|
| `seed` | Fracture seed | 1…999999 / 1 | 1801 |
| `width` | Main width | 0.04…12 / 0.01 m | 1.56 |
| `depth` | Main depth | 0.04…12 / 0.01 m | 1.31 |
| `height` | Main height | 0.04…12 / 0.01 m | 1.14 |
| `yaw` | Local rotation | -180…180 / 1 ° | 15 |
| `burial` | Embedment | 0…1 / 0.01 | 0.42 |
| `shear` | Shear along X | -0.74…0.74 / 0.01 | 0.14 |
| `pinch` | Taper toward top | -0.52…0.52 / 0.01 | 0.17 |
| `block` | Face squareness | 0…1 / 0.01 | 0.56 |
| `flatten` | Top bevel cut | 0…1 / 0.01 | 0.18 |
| `planes` | Fracture planes | 0…18 / 1 | 9 |
| `chip` | Depth of planar breaks | 0…1 / 0.01 | 0.45 |
| `asymmetry` | Large-scale asymmetry | 0…1 / 0.01 | 0.48 |
| `relief` | Eroded relief | 0…1 / 0.01 | 0.49 |
| `pits` | Pitting | 0…1 / 0.01 | 0.19 |
| `rubble` | Detached spalls | 0…18 / 1 | 8 |
| `size` | Largest spall / diameter | 0.04…0.75 / 0.01 | 0.36 |
| `scatter` | Spall spread / main radius | 0.6…2.7 / 0.01 | 1.08 |
| `flake` | Spall flattening | 0…1 / 0.01 | 0.48 |
| `layers` | Bedding bands | 1…24 / 1 | 7 |
| `tilt` | Stratum slope | -1…1 / 0.01 | 0.18 |
| `warp` | Seam waviness | 0…1 / 0.01 | 0.42 |
| `step` | Weathered ledge relief | 0…1 / 0.01 | 0.39 |
| `band` | Mineral band contrast | 0…1 / 0.01 | 0.47 |
| `vein` | Pale vein coverage | 0…1 / 0.01 | 0.29 |
| `grit` | Pore microrelief | 0…1 / 0.01 | 0.87 |
| `oxide` | Oxide stains | 0…1 / 0.01 | 0.21 |
| `damp` | Damp foot | 0…1 / 0.01 | 0.82 |
| `stain` | Upper-surface bloom | 0…1 / 0.01 | 0.48 |
| `weathering` | Surface abrasion | 0…1 / 0.01 | 0.72 |
| `base` | Parent mineral | sRGB8 swatch | #746c62 |
| `shade` | Fine sediment | sRGB8 swatch | #473f37 |
| `seam` | Vein mineral | sRGB8 swatch | #c8b395 |
| `patina` | Weather bloom | sRGB8 swatch | #727c3e |
| `rust` | Oxidation | sRGB8 swatch | #aa5935 |
| `gritTint` | Coarse grain contrast | 0…1 / 0.01 | 0.74 |
| `roughness` | Surface roughness | 0.12…1 / 0.01 | 0.82 |
| `variance` | Local colour variation | 0…1 / 0.01 | 0.36 |
| `detail` | LOD (0 = close) | 0…3 / 1 | 0 |

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../../../previews/hd/README.md).

**Rock & outcrop · Lichen granite**

![Rock & outcrop, Lichen granite, rendered in the asset inspector](../../../previews/hd/rock.jpg)
