# Hammerhead Corvette — original procedural exterior

This independent Scenurgy asset uses the user's reference silhouette and
colour families, not their GLB, source textures or any baked light.
It is intentionally an exterior gallery model with no interior, vehicle
controls, combat behaviour, or fragmentation. Scenurgy uses metre units,
+Y upwards and +Z through the tall nose. Length is an art control, not a
claim about its canonical dimensions.

The bow retains the continuous tall wedge, the narrow recessed vertical
trench and the separate horizontal cockpit band at all three LOD levels.
The aft structure divides into a rounded dorsal engineering housing and
a tapered ventral shell. Their elliptic cross sections use analytic
normals; each continuity join and station is explicit. An open side race
contains irregular groups of pipes, insulated transitions, covers and
two longitudinal rails. All three outlined and recessed optical faces
remain individually named at every LOD.

Two reusable algorithmic paint charts are generated from the exposed face
and its seam orientation. HD/Ultra change the sampling density, not the
shape or mapping. Wear reveals primer on mustard stock more strongly
than on light enamel, with nonuniform chips and staining across adjoining
panels. There is no imported texel in either map. Eco and Far use the
lower-memory analytic material path. The asset still uses one model and
one bounded provider rather than duplicating meshes for different colours.

Controls: axial length, nose height and recess half-width, side beam,
number of cargo bands, nacelle spacing and housing radius, independent
emitter brightness, paint wear, and two colours. Two documented presets
use the same builder. The commercial-free recipe has seven simple exterior
colliders, not complex per-face collision or a SpaceSim integration claim.

Before release, check the nose and moved aft camera, compare HD paint at
fixed geometry, test the true stock transfer against the extremes, and
review outline continuity at Near/Mid/Far. Do not use the test images as
a benchmark for end-user FPS.

## Native Models preview

![Alliance escort in orbit](hd.jpg)

Babylon/Chromium, 1280 × 720, HD materials and High geometry, from the merged Models catalog (16,850 triangles). This is an exterior inspection render, not a SpaceSim run.
