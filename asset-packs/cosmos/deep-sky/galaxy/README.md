# Galaxy

[Deep sky](../README.md) · [Asset SDK](../../../../packages/asset-sdk/README.md) ·
[Builder](index.ts) · [Controls and examples](parameters.ts)

`GalaxyBuilder` is the synchronous gallery implementation behind `galaxy`.
The first full preset is a blue grand-design spiral. Other qualitative references
are stellar bars, a smooth old spheroid, an edge-on lenticular disk, asymmetric
tidal associations, a collisional ring with a broken star-formation front and a
small diffuse companion. They are procedural studies, not replicas of named galaxies.

## Geometry and interpretation

The [galaxy kernel](../../geometry.ts) supplies reproducible three-dimensional
samples. Channel 2 also identifies the parent arm. Interarm light can occupy a
different azimuth without reshuffling other populations. The spiral angle is
adjusted relative to the end of a bar and its winding derivative eased out from
the tips. Smooth tidal shear, unequal axes and an outer warp deform the disk in
body space before the shared orientation transform. Spheroidal populations are
scaled to their own reference radius, including the dwarf kernel's native 0.28 factor.

Radius is in light-years. Sample count is **not** a stellar census. Thickness,
bar length/width, bulge radius and halo extent are reference-radius ratios.
The model reports the nominal thickness scale, not the total vertical span
after warp, tilt, halo and blur. Arm count, winding, handedness, width and
contrast apply to spiral structure. Glowing bulge, halo and clusters are independent;
zero density or count removes the corresponding optical contribution. Dust lead
is an angle in degrees. Concentration controls diffuse radial attenuation, whereas
the ring uses a propagating front with periodic angular variation. The palette,
point spread and exposure are artistic display controls, not stellar evolution.

## Ownership and review

The nucleus, bulge, halo, bar/disk or spheroid, numbered arms and numbered globular
clusters have separate pick ranges. Lanes, H II regions and stellar tracers name
their parent band. Bright tracers are resolved in three planes at 0.57×
the equivalent single-plane radius to retain similar integrated area. Each
globular keeps a narrow core (34% of its halo radius) and reduces its unresolved
grains from 22 to 8 to 2; the disk samples follow the kernel's prefix. At most
eight unlit draws are needed. No contact surfaces, survey photometry, N-body
dynamics or radiative transfer are claimed.

See [shared measurement and verification](../README.md#verification-and-scope)
for reproduction and [geometry tests](../../../../tests/unit/assets/cosmos-deep-sky.test.ts).
In the inspector compare Golden bar, Collision ring and Oblique lens at fixed
exposure; rotate the primary preset to distinguish three-dimensional thickness
from an image on a card.

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../../previews/hd/README.md).

**Galaxy · Blue grand design**

![Galaxy, Blue grand design, rendered in the asset inspector](../../previews/hd/galaxy.jpg)
