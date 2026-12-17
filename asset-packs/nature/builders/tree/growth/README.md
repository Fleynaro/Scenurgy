# Branching tree grammar

[Parent tree builders](../README.md) · [Nature](../../../README.md) · [SDK](../../../../../packages/asset-sdk/README.md)

![Branching oak with full near crown, woody scaffold and buttress roots](branching-tree.jpg)

Gallery `/models.html?model=nature%2Fbranching-tree`, first preset, perspective, Day light, grid off. Chromium/SwiftShader **Save PNG**, centre crop to JPEG (8,620 triangles).

This is a new, opt-in stock grammar. It does **not** reinterpret a saved
`nature:woody-stock/v1` tree, old evergreen settings, or accepted terrain facts.
The invariant is that a specimen's editable numbers are sufficient to reproduce
it. A botanical name is never an instruction to a renderer. Held-out cases are
a hollow, bare, weeping conifer with buttress roots and a flowering column.

[Controls](controls.ts) are the only domain table. They store group, limits,
pitch, initial value and units, expose ordinary Gallery fields and reject an
off-lattice, extra or non-finite pin. Metres are in a right-handed Y-up local
frame with X lateral, Z depth, tree base at zero. A nominal canopy is not a
spatial reservation. Crown base is a fraction of stem height; peak is measured
within the remaining height. Independent lower and upper tapers allow a column,
cone, oval, egg or umbrella at fixed height. Limb number, whorls, forks, bends
and weeping are separate from foliage occupancy. Zero foliage means no flowers
or leaves. Root reach is relative to the radius above buttressing. Age,
infection and breakage are visual controls, not a disease simulation.
Pigments are packed sRGB8. LOD is presentation state outside these values.

In a World resolver, a multi-tier footprint reservation calls the
[woodland model factory](gallery.ts). Up to eight 256px summer rasters
(2 MiB of RGBA backing) remain private to that resolver, keyed by complete
validated morphology, never by LOD or seed alone. Every emitted atlas has
its own transferable buffer whether it came from a raster or a copy.
Geometry, seasons, admitted footprint, packet charge and the 512px
inspection path are unchanged. The [tree season and ownership
tests](../../../../../tests/integration/nature/tree-season.test.ts) exercise
all three woodland tiers and distinct texture controls.

[Presets](presets.ts) hold complete editable specimens. To mix the shape of
two, call `graft(a.values, b.values, 0.42, { leafDensity: 0, seed: 527 })`.
Linear controls interpolate and snap to their editor pitch; colours interpolate
independent channels. Seeds select a parent. Final pins are validated, never
rounded. The [domain tests](../../../../../tests/integration/nature/tree-grammar.test.ts)
check all parent pairs, channel carries, exact negative space and invalid input.
Run `npm exec -- vitest run tests/integration/nature/tree-grammar.test.ts`.
The grammar defines growth inputs; geometry and stream admission are separate.

## Construction and optical coverage

The [public entry](index.ts) is `@scenurgy/nature-pack/trees`. The separate
`nature/branching-tree` inspector is a [GalleryBuilder](gallery.ts). Its
56 growth axes and one requested level reuse the same implementation as
[prepareTree and buildTree](stock.ts). Recreate a stock from its stored
numeric shape and original catalog, compare its digest with the stored
digest, then request exactly one level of that validated stock. Never pass
untrusted records directly to buildTree. No changes to World, authority,
collision, animation, wind or physical support are implied. The cosmetic
root attachment uses a one-millimetre tolerance. All occurrences share an
asset-local rest frame. Conservative construction bounds are intentionally
loose; use measured rendered bounds for framing, not placement permissions.

[Centreline construction](arbor.ts) uses an addressed avalanche per bud.
A pair of taper laws sampled along the crown fixes branch length; a separate
height law, lateral phase and arched gravity term determine how each bough
reaches it. Terminal lifting and downward draw are not a lookup by species.
[The walk](build.ts) emits stable stem, root, cavity, bough, fork, fine twig
fan and terminal spray slots. Missing fine parts have no index range. A
descriptor-only pass predicts coverage without building all five meshes.
[Transported sections](mesh.ts) become tapered tubes or ribbons, with a real
recess cut into the centreline rings. This is a blind cavity, not a tunnel.
[Spray orientation](sprays.ts) uses the decimated parent centreline rather
than attaching to where a finer version of the limb would have been.

[Texture synthesis](atlas.ts) spends one 512² RGBA8 chart (1 MiB base, no
external files) per inspection stock. The 256² option is 256 KiB. A warped
grain and horizontal lenticel field occupy the first quadrant. The other
three hold branched masks, grown with a tapered leaf brush, lobes and petal
strokes. With density zero no such pixels, surfaces or slots are emitted.
All draws use a rough dielectric finish. The Gallery's opt-in depth-writing
alpha test and CPU thumbnail both reject coverage below 0.34; preexisting
alpha textures still blend. The SDK marks spray media as **approximate**
transmissive groups; the mean coefficient is not leaf-level ray evidence.
Do not interpret a plain triangle hit on a transparent gap as recognized
foliage. The flight inspector also tests the bilinear base chart. A gap
rejects this candidate, not a promise to find a second hit farther down the
ray or mimic anisotropic or mip filtering exactly.

## Local verification

Run `npm exec -- vitest run tests/integration/nature/tree-growth.test.ts tests/integration/nature/tree-grammar.test.ts tests/unit/gallery-surface-map.test.ts`.
The [growth matrix](../../../../../tests/integration/nature/tree-growth.test.ts)
inspects all 22 presets × 5 real requests plus extreme and unseen combinations,
SDK readback, slot partitions, negative coverage, budgets and cold rebuild.
The first open-grown oak has 8,620 / 3,332 / 1,036 / 290 / 152 triangles in
one draw per level. Launch the asset browser with `npm run dev` and open
`/models.html?model=nature%2Fbranching-tree`. Use daylight, no grid, seed
41017 and the first preset; compare perspective and four orthographic sides.
The local 720² Chromium/SwiftShader review used that actual Gallery viewer
and its ready-frame output. It included the five oak tiers and ten near
specimens, using the supplied oak/baobab photographs and crown/species
sheets as direction, never source textures. Fine roots and twigs necessarily
disappear at distance; levels 3 and 4 coalesce leaf fans and
are not designed for close inspection. These are not handset timing measurements.

### Mixed mature grove review

This [separate planting brief](../../../../../tests/integration/nature/tree-grove-fixture.ts)
deliberately allows open-grown adult crowns. It does **not** replace the
three audited, smaller stock shapes of the signed 25-cell window. A seeded
distribution with a two-cell halo, 64 attempts per 64 m cell and minimum
centre spacing of 4.6 m selects all sites over nine ground tiles. A collection
of species-specific renderer cases is not required: four complete parameter
vectors (oak, birch, spruce, bare snag) and a fifth made with
`graft(beech, maple, 0.62, pins)` pass through the same builder. The fixed
review uses plan distances 10, 23, 43 and 71 m from the survey centre for
the five tiers. Crown overlap is intentional; these are cosmetic proposals,
not new World collision or root-clearance grants.

### Indexed woodland reductions

Beyond the coarsest resident tree, a [survey portrait](skyline.ts) shares
one opaque page draw with the other silhouettes. A single stem and the
same seed, soil socket, leader, wind and pigments survive. Three offset whorls vary
the silhouette and distinguish a spreading fork from a tapering leader.
Their closed, staggered rims let the silhouette narrow between whorls
without showing the sky through the centre of a bough. The entire tree
is fitted to the resident footprint and height in metres. Reserved street
sites also measure wider mid/near clearances. There is no billboard,
borrowed atlas or fixed light.

A leafy survey tree uses 23 vertices and 32 triangles (8/6 trunk, 15/26
whorls); a palm keeps its 33/36 fan. These only
approximate distant silhouettes and never own ray hits, shadows, collision
or fracture. Native gallery and gameplay geometry do not use this reduction.
Check the [survey contract](../../../../../tests/unit/vector-crown-profile.test.ts)
and compare the two upper slopes from Sierra Coast, page (−6,−10),
with a high observer facing northwest.

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../../../previews/hd/README.md).

**Branching tree · Open-grown oak**

![Branching tree, Open-grown oak, rendered in the asset inspector](../../../previews/hd/branching-tree.jpg)

## Models · inspection geometry

At LOD 0 the separate [geometry budget](../../inspection.ts) changes radial sampling only.
Eco / Standard / High / Ultra use 16 / 20 / 36 / 60 sectors on the trunk, preserving the
+Z hollow station at every budget. The finer two projections use the angular derivative
of the flute profile for bark normals. Root and branch rings thin or thicken separately;
true ribbons, centreline stations, forks, leaf placement, atlas size and the material
selector are independent. LODs 1 through 4, sealed SDK construction and woodland residents
keep their original geometry. Damage is projected onto the actual selected mesh, not
an index prefix taken from a Standard tree. The [damage tests](../../../../../tests/integration/nature/tree-fracture.test.ts)
cut through all four budgets, check detached canopy and rooted collar, and compare a
held-out hollow birch at every distance.

Open-grown oak (first preset, LOD 0, one geometry draw and 398 visible parts) measured
7,880 / 8,620 / 11,470 / 13,840 triangles and 579,456 / 604,248 / 705,156 / 785,904
geometry bytes respectively. These include UVs and exclude the unchanged 1 MiB atlas.
These are mesh costs, not mobile performance figures.

### Seasonal projection

A world may supply independent fractions for **winter** (leaf drop) and
**snow** (needle deposition). Warmth still selects a stable growth nursery;
it is not a time-of-year control. Fractions are quantized to 1/16 for
template reuse. Without an effective season the old model and survey path
are unchanged. Winter without snow works. Direct Nature stocks can request snow independently; the
world-generation adapter only enables tree seasons if the map supplies
winter explicitly (including zero). That keeps older snow-only maps'
tree geometry and colours unchanged, while letting new maps author early
snow without broadleaf leaf loss. The temperate policy
retains needle and frond habits; this is not a taxonomy of every species.

projectTreeSeason takes one existing native stock build. It filters
whole addressed leaf-spray ranges and compacts the indexed buffers, so
fully bare trees have neither invisible leaf cards nor leaf shadows.
Retained leaves keep their original stock addresses. Snow is sparse
albedo on upward needle sprays; it uses the original alpha chart, adds
no lit decal, mesh, or shadow, and never recolors bark. The resolver
continues to reserve the measured ordinary stock at the same pivot.
The winter survey uses the same recipe and signed owner with a small
wood outline and at most two retained tinted sprays. It preserves the
original admission envelope; it is not a full native silhouette, a
new ring, or a promise of invisible detail transitions.
