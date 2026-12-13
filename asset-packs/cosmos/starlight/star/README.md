# Active star

[Starlight](../README.md) · [Controls and preset records](index.ts) · [Surface](photosphere.ts) · [Convection map](convection.ts) · [Loops](prominences.ts)

`star` starts with Sun, Red giant, Blue star, Red dwarf, White dwarf and Magnetic
maximum. The reference is centred at zero and has display equatorial radius one.
It is not one metre across. Physical mass and radius in solar units and temperature
in kelvin yield a separate radius in metres, gravity, Wien peak and luminosity
relative to the 5772 K Sun. No evolutionary relation is imposed on a requested
star. Changing the viewing filter does not change these reference quantities.

The shared [photosphere kernel](../../geometry.ts) supplies a direction-space
temperature field and magnetic mask. The stellar surface is deliberately **not**
coloured by interpolating final RGB across the mesh. Instead a worker-owned
equirectangular texture samples the field in the local frame. Two slower currents
advect the centres of a 3D cellular field. The two nearest jittered sites mark
bright granules and narrow downflow lanes. The same magnetic mask drives
irregular cool cores, higher-frequency penumbrae and intermittent bright plages.
Local temperature, equatorial darkening, convection and faculae all act **before**
the exposure shoulder. Three relative Planck samples
give a colour estimate, **not** stellar spectroscopy. The solar example uses
amber false colour, modeled on filtered images of the Sun with a dark halo,
mottled golden cells and bright active regions. Set `solarFilter` to zero for
the broad-band approximation.

The spin axis starts at +Y. Polar compression acts before inclination and yaw,
and normals use its inverse transpose. A thin nested annulus approximates a
lower optical depth at the limb. A radially warped translucent halo avoids
hard, uniform concentric rings. Neither is a view-dependent atmospheric shader.
Each magnetic arch follows a polar half-ellipse with two buried footpoints,
a lateral perturbation and a swept tube; high aspect ratios use concentrated
samples and a curvature-based width limit to prevent inverted faces.

The opaque draw is partitioned into `star.photosphere.quiet`, `faculae`,
`penumbra` and `umbra` ranges when present. The atmospheric draw owns
`star.limb.layer.N` and `star.corona.layer.N` quadrature layers. The separate
loop draw binds each `star.prominence.N` from its seed address. These are
visual optical surfaces, not solid bodies. Disabled features allocate no draws.

LOD halves longitude and latitude counts per step, reduces depth samples
(3/2/1 at the limb, 5/3/2 in the corona), and keeps a stable prefix of arches
with 24/14/8 centreline segments. The UV poles never emit zero-area triangles.
The three bounded stellar batches fit 16-bit indices. The optically thin layers
sample the underlying map instead of recomputing it, and reuse a single wind
field. Their combined depth is reduced to keep fine structure visible.

The near/mid/far maps are 1024×512, 512×256 and 256×128. Each is baked directly
at its own resolution, reducing fine detail contrast when fewer than two texels
sample a granule. The first row is north; the pole rows each have one colour.
The chart duplicates the meridian so no triangle interpolates from U≈1 to U≈0.
The gallery reads sRGB RGB, repeats U and clamps V. The core has no second
vertex colour multiplier; transparent layers still use linear RGBA. The following
costs include the actual emitted UV stream and RGBA bytes, but not GPU mipmaps.

| Recipe            | Draws | Triangles | Vertices | Buffer bytes | Ranges |
| ----------------- | ----: | --------: | -------: | -----------: | -----: |
| Sun near          |     3 |     82080 |    43005 |      4160064 |     38 |
| Sun mid           |     3 |     21856 |    11838 |      1090920 |     25 |
| Sun far           |     3 |      4240 |     2452 |       244792 |     13 |
| Upper bounds near |     3 |    144648 |    75159 |      5738112 |    108 |

## Visual check

For seed 1729, the Sun was software-projected at the same camera and exposure
before and after the change. The old image had broad triangular smears through
the magnetic regions; the new one resolves granular lanes and structured bright
belts around cool cores. A 420-pixel square, twice supersampled per axis, used
azimuth 0.73 and elevation 0.31 radians, eye distance four reference radii and
focal length 1.5 image widths. The interior RMS of the four-neighbour discrete
Laplacian of display luminance (within 0.28 image widths of centre) changed from
4.27 to 24.67 near, 2.33 to 15.24 mid, and 1.33 to 3.95 far. This measures
high-frequency contrast, not physical accuracy. No screen sharpening was used.
The extra colour bake trades worker time and some near-tier bytes for detail;
far is intended for distant stars, not a close-up rendered at full viewport size.

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../../previews/hd/README.md).

**Star · Sun**

![Star, Sun, rendered in the asset inspector](../../previews/hd/star.jpg)
