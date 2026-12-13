# Nebula

[Deep sky](../README.md) · [Asset SDK](../../../../packages/asset-sdk/README.md) ·
[Builder](index.ts) · [Filament paths](paths.ts) · [Controls and examples](parameters.ts)

`NebulaBuilder` is the synchronous gallery implementation behind `nebula`.
Visual references are irregular translucent ionization fronts, broken shock arcs,
two-lobed outflows, reflection wisps, cold absorption columns and cluster nurseries.
All assets are analytic seeded studies; no photograph, survey or spectral fit is used.

## Geometry and interpretation

The [cloud kernel](../../geometry.ts) supplies density, temperature, ionization
and scattered XYZ samples. Its address channels 74 and 75 identify the same
filament and longitudinal coordinate in the geometry pass. A deterministic
orthogonal tangent pair bends each ray onto a displaced arc. Shared spatial folds
distort neighbouring points coherently. Remnant arcs occupy a thin common shell;
bipolar arcs narrow around the waist. Clump dispersion, fold frequency, shear,
gas depth, cavity fraction and polar extension are independent of display orientation.

The declared radius is in light-years, temperature in kelvin. Thickness sets
the scattering-depth scale as a fraction of radius; it is **not** an observed
bounding volume. The three emission controls are false-colour Hα, O III and S II
gains, not emission-line measurements. Relative oxygen contribution increases
near the source and in hot ionized regions. Reflection and absorption instead
use the illuminating tint. A dark cloud relies on scattered background light;
it is never a solid obstacle. Gas and named sources are represented in the same
local frame, with the first illuminator fixed at the origin when present.

## Ownership and review

Each front, diffuse envelope, dust column and young association identifies its
numbered parent filament. Dense ridges use narrower cover than the gas mantle.
The densest tracer per sampling page has a three-plane core. At sparse LODs
only the surrounding faint front widens to bridge gaps. The separate haze
remains diffuse; no sharpening filter modifies the final image. Named
illuminators have stable individual ranges in
one draw. Lower-detail prefixes omit unrepresented statistical features rather
than fabricating pick hits. The maximum is five draws at every level. Complete
extinction of every optical contribution is reported as an empty recipe, not
silently replaced with a default star.

See [shared measurement and verification](../README.md#verification-and-scope)
and [geometry tests](../../../../tests/unit/assets/cosmos-deep-sky.test.ts).
Inspect Veil of ejecta and Twin fans from oblique views. The approximation has
no simulated expansion, volumetric ray marching, physical scattering solver or
observer-specific recognition.

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../../previews/hd/README.md).

**Nebula · Ionization front**

![Nebula, Ionization front, rendered in the asset inspector](../../previews/hd/nebula.jpg)
