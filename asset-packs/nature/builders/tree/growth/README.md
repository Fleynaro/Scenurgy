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

## Shared woodland

Start a fresh terrain view with `?trees=branching` (or append
`&trees=branching` to the existing launch address) and expand flight.
This opts into [versioned woodland](forest.ts). Plain visits remain unchanged;
v2, v3 and v4 camera pins always win over a new URL option, and v5 visits
restore the projection even without that flag. The separate v5 camera
digest binds the former terrain edition plus this stock policy and numeric
parameter sets. It does not mint new roots, species, contacts or terrain.
The ordinary two-tile survey is not the 25-tile flight window.

The climate contract still supplies three family keys. This adapter
selects constrained numerical growth inputs **only at the stock boundary**,
not a species-based construction path. Each accepted location contributes
one 16-float transform plus four tint floats (80 bytes), not a vertex copy.
The window uses inspection levels 1, 3 and 4. Its per-cell triangle
allowances remain 52,544 / 10,752 / 7,680. A crowded cell first steps down; even
48 copies of the most expensive distant tier cost 7,296 triangles. The
[bounded refinement](../../../../../apps/client/terrain/rendering/stock-groups.ts)
then spends the remaining triangles on nearest sites in the full profile.
A density spike need not knock the entire cell down to distant quality.
This is a per-handoff priority, not a per-frame visibility claim. The
compact profile uses the coarsest tier only. There are at most nine mesh
groups in full quality, three in compact; shadow passes are extra.

[Worker](../../../../../apps/client/terrain/generation/woodland-work.ts)
payloads measured from transferred array byte lengths, including one 256²
atlas for the entire battery, not JS heap or graphics-driver allocations:

| Family | Level 1 / 3 / 4 triangles | Full bytes |
| --- | --- | ---: |
| Oak | 1,656 / 194 / 120 | 405,052 |
| Spruce | 2,136 / 338 / 152 | 449,692 |
| Palm | 1,074 / 254 / 144 | 350,368 |

One 256 KiB base texture per admitted family is shared across levels and
two alternating instance banks. Its complete mip chain costs about 341 KiB.
The banks have separate geometry: Babylon stores instance attributes on
geometry, so reusing one would mutate the still-visible bank during staging.
Off-worker readback checks independent slot boundaries, indices, plant
envelopes, atlas classes, backings and transport bytes before publishing.
These are bounded transfer and geometry measurements, not a mobile FPS
claim. Authoring larger climate stock requires new clearance and budget
evidence, not silently swapping in an open-grown Gallery specimen.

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

[Independent integration checks](../../../../../tests/integration/nature/tree-grove.test.ts)
compare every actual model matrix with its surveyed ground vertex, check
bare coverage, per-occurrence colours, slot recipes and reversed delivery.
Seeds 9571, 39271 and 187078 produced 352, 362 and 349 sites, respectively.
At 9571 the density per tier was 1 / 14 / 40 / 96 / 201. Total tree geometry
across 20 shared groups cost 2,452,068 typed-array bytes plus 1,310,720
unmipped atlas bytes and 28,160 instance bytes. The five full construction
descriptions occupy 524,254 bytes serialized as UTF-8 JSON, **not** per
instance. Together those trees supplied 168,130 triangles before view
culling or a shadow pass; this excludes ground. The actual
[Chromium review](../../../../../tests/browser/tree-grove.spec.ts) recorded
38 / 39 / 39 instanced WebGL2 triangle submissions including shadows in the
tree-line, understory and overhead frames. The images show leaf silhouettes
and a mix of green and autumn pigments; atlas planes and repeated master
shapes are still apparent at close range. The independent
[flight inspection](../../../../../tests/integration/nature/tree-woodland.test.ts)
also fires short triangle-normal rays on two real instances. Uniform atlas
patches distinguish a woody stem, opaque leaf pixels and holes, which reveal
no hidden part labels.

Reproduce with `npm exec -- vitest run tests/integration/nature/tree-grove.test.ts tests/integration/nature/tree-woodland.test.ts`
and `npm exec -- playwright test tests/browser/tree-grove.spec.ts --project=chromium-reference`
(after the normal browser prerequisites). The browser fixture is a test-only
WebGL consumer, not a new game route or a photograph.

### Indexed woodland reductions

[The resident entry point](resident.ts) reuses the same anchored branching
walk, numeric traits and pigments when [the site adapter](../../../../settlement/builders/site/nature.ts)
has no foliage atlas. The three explicit reductions are inspection (forks),
resident (paired main shoots) and distant (one shoot per tier). Setting
`clustered` resolves close sprays into an offset pair of pentagonal rings
around the emitted parent. Each opaque cluster is one fan address with
12 shared vertices and 20 triangles. Needle weight tapers the upper ring;
height adapts to the actual leader rise. The previous fold survives as the
default and always supplies the distant silhouette. This is not a substitute
for the native atlas and its fine optical leaf holes at inspection distance.
See [retained views and coverage tests](../../../../settlement/builders/site/README.md#versioned-highlands-and-measured-resident-foliage).

For a survey without an atlas, `clustered: "plumes"` exposes an alternative
20-triangle shoot. Ten skirt and crown anchors retain their horizontal
extent. Five intermediate tips lie inside the old footprint. Folding
towards the woody node leaves actual holes through the fan; the colour
shader never discards a covered pixel. The distant fold and the Gallery
walk are unchanged. See the [paired views and measured resident costs](../../../../settlement/builders/site/README.md#open-woodland-sprays).

The tree writer preserves face orientation after quantisation. It reads
coordinate triples directly and keeps the original order of the cross
product and normal sum. See the [paired signed budgets and exact output
checks](../../../../settlement/builders/site/README.md#signed-canopy-cpu-audit).

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../../../previews/hd/README.md).

**Branching tree · Open-grown oak**

![Branching tree, Open-grown oak, rendered in the asset inspector](../../../previews/hd/branching-tree.jpg)
