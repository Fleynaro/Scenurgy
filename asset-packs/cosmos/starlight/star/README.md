# Active star

[Starlight](../README.md) · [Controls and preset records](index.ts) · [Surface](photosphere.ts) · [Loops](prominences.ts)

`star` starts with Sun, Red giant, Blue star, Red dwarf, White dwarf and Magnetic
maximum. The reference is centred at zero and has display equatorial radius one.
It is not one metre across. Physical mass and radius in solar units and temperature
in kelvin yield a separate radius in metres, gravity, Wien peak and luminosity
relative to the 5772 K Sun. No evolutionary relation is imposed on a requested
star. Changing the viewing filter does not change these reference quantities.

The shared [photosphere kernel](../../geometry.ts) supplies a direction-space
temperature field and magnetic mask. Seeded convective fields at two scales
modulate local intensity. Cooler spot cores, equatorial temperature contrast
and faculae act before the exposure shoulder. Three relative Planck samples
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
(5/3/2 at the limb, 8/5/3 in the corona), and keeps a stable prefix of arches
with 24/14/8 centreline segments. The UV poles never emit zero-area triangles.

| Recipe            | Draws | Triangles | Vertices | Buffer bytes | Ranges |
| ----------------- | ----: | --------: | -------: | -----------: | -----: |
| Sun near          |     3 |    106752 |    56186 |      3528464 |     43 |
| Sun mid           |     3 |     28480 |    15513 |       962280 |     28 |
| Sun far           |     3 |     13696 |     7602 |       468432 |     15 |
| Upper bounds near |     3 |    183408 |    95594 |      6024656 |    113 |
