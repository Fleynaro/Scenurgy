# Deep-sky optical builders

Part of [Cosmos](../README.md). The worker-local [entry point](index.ts) exports
`deepSkyGallery` through `@scenurgy/cosmos-pack/deep-sky`. Its two stateless
[Asset SDK](../../../packages/asset-sdk/README.md) classes implement the gallery
contract. They require no scene, terrain, camera, GPU, global PRNG or copied texture.

- [Galaxy](galaxy/README.md): seven galaxy families with nested luminous and absorbing populations.
- [Nebula](nebula/README.md): six families of bent, folded gas fronts, scattering and illuminating stars.
- [Controls](controls.ts): the same field domains generate full presets and validate direct calls before allocating buffers.
- [Optics](optics.ts): one unlit batch per optical layer. Contiguous ranges map each indexed triangle to the owning part and stable surface slot.

## Calling and scaling

Pass a **complete** draft, not just a set of overrides:

```ts
import { deepSkyGallery } from "@scenurgy/cosmos-pack/deep-sky";

const galaxy = deepSkyGallery.find((item) => item.id === "galaxy");
const values = galaxy?.presets[0]?.values;
if (galaxy && values) {
  const model = await galaxy.build({ ...values, seed: 731, armCount: 5, lod: "mid" });
  // Compose using model.facts?.primaryRadius, not the number of tracers.
}
```

Right-handed XYZ, +Y north, origin at the nucleus, +X the reference meridian.
Angles in degrees rotate around Y (spin), X (inclination), then Y (node).
One **display** metre is the reference radius (`primaryRadius: 1`). The physical
`radiusLy` in light-years is not a bounding sphere, a metric scene translation
or an assertion of true-size rendering. Extinction lanes, halos, tidal tails,
limbs and optical blur can reach outside this reference. Frame actual positions.
Changing only radiusLy changes the physical declaration, not the display samples.

## Optical and performance boundary

A tracer is an unresolved quadrature sample of a population, not an individually
addressable real star. Its two-sided fan has one covered centre and four transparent
rim vertices. For isotropically distributed normals the expected projected area
does not favour a direction. Named luminous sources use three orthogonal fans so
no angle can hide them all. Linear RGB comes from packed sRGB8 controls; central
alpha is always below one. Source-over dust is approximate and order-dependent.
The fans have no contact, support, attachment or fracture meaning. These are display
builders, **not** a World provider, verified optical transport, recognition result
or collision registration. No artificial depth-solid disk is added to stand in for gas.

Both kernels generate **only** the requested prefix (100%, 35%, 10%). The default
11,200 tracers become 3,920 and 1,120. Diffuse blur varies as
(11,200 / active count)^0.4. The brightest stellar or densest gas sample in
each page of 12 addresses receives three orthogonal fans. Its compact radius
uses exponent 0.2 instead: 1.58× at far rather than 2.51×. Complete pages
keep their winner; the incomplete final page may change when the prefix
shrinks. The sparse representation adds at most 2,668 fans. The separate
cluster centres add at most 192. A 48,000-fan ceiling bounds output to
240,000 vertices, 192,000 triangles and at most 11,904,000 vertex/index bytes
(5 × 40 + 12 × 4 bytes per fan); metadata and temporary working storage are extra.
Use far for small background details. No per-star meshes, physics objects or draw calls.

Measured default builds, seed 2707, including normals, colours and indices:

| Builder | LOD  | Draws | Slots | Vertices | Triangles | Buffer bytes |
| ------- | ---- | ----: | ----: | -------: | --------: | -----------: |
| Galaxy  | near |     8 |    31 |   141685 |    113348 |      6347488 |
| Galaxy  | mid  |     8 |    31 |    49955 |     39964 |      2237984 |
| Galaxy  | far  |     8 |    31 |    14615 |     11692 |       654752 |
| Nebula  | near |     5 |   141 |   102130 |     81704 |      4575424 |
| Nebula  | mid  |     5 |   141 |    36075 |     28860 |      1616160 |
| Nebula  | far  |     5 |   138 |    10720 |      8576 |       480256 |

## Verification and scope

From repository root: `node_modules/.bin/vitest run tests/unit/assets/cosmos-deep-sky.test.ts`
or `npx vitest run tests/unit/assets/cosmos-deep-sky.test.ts`. The
[focused tests](../../../tests/unit/assets/cosmos-deep-sky.test.ts) check all preset
schemas and geometric families, direct-call rejection, nondegenerate winding, range
coverage, independent byte counts, stable surviving owners, deterministic replay,
physical/display separation and extreme sampling. Local software review used the
[thumbnail rasterizer](../../../apps/client/gallery/rendering/thumbnail.ts) with
unlit colour, a dark background and no floor shadow. Inspected 13 presets and
four quarter-turn views of both defaults at each level. The galaxy retains its
tilted disk; the far nebula loses fine strand continuity and reads as diffuse knots.
For the peak refinement, compared both first presets against 030fc4a with
unchanged seed, azimuth offset zero and 768² near frames. As a diagnostic,
sum the absolute four-neighbour Laplacian of premultiplied display luma
(0.2126 R + 0.7152 G + 0.0722 B) over non-border pixels, then divide by summed
luma there. Local edge contrast rose from 0.189 to 0.217 for the galaxy and
0.117 to 0.186 for the nebula. Integrated luma shifted by −1.0% and −4.1%
respectively. This measure is sensitive to noise, so the tests separately
check actual XYZ radii, shared centres and orthogonal planes. Also reviewed
350² medium and far frames: the faint base broadens at low density to avoid
large gaps while the high-energy points stay distinct. This is not a GPU,
mobile, perspective, active World or NPC-vision acceptance run.

**What if?** A composer can request a diffuse satellite and a bipolar outflow via
the same public build contract; neither knows the other or decides placement.
A new compatible builder adds a descriptor, not a branch here. Unsupported forms
and non-integral populations fail explicitly. The two families share optical
sampling, not physical assumptions. They are inappropriate for a walkable planet
or a query requiring occlusion by a solid. Joint planning and World publication
remain outside this layer.
