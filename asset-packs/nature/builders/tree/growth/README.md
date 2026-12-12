# Branching tree grammar

[Parent tree builders](../README.md) · [Nature](../../../README.md) · [SDK](../../../../../packages/asset-sdk/README.md)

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
foliage. At this checkpoint the new stock is not selected for pinned flight
Worlds; automatic forest profile activation and optical gap readback remain
separate work.

## Local verification

Run `npm exec -- vitest run tests/integration/nature/tree-growth.test.ts tests/integration/nature/tree-grammar.test.ts tests/unit/gallery-surface-map.test.ts`.
The [growth matrix](../../../../../tests/integration/nature/tree-growth.test.ts)
inspects all 22 presets × 5 real requests plus extreme and unseen combinations,
SDK readback, slot partitions, negative coverage, budgets and cold rebuild.
The first open-grown oak has 8,620 / 3,332 / 1,036 / 210 / 88 triangles in
one draw per level. Launch the asset browser with `npm run dev` and open
`/models.html?model=nature%2Fbranching-tree`. Use daylight, no grid, seed
41017 and the first preset; compare perspective and four orthographic sides.
The local 720² Chromium/SwiftShader review used that actual Gallery viewer
and its ready-frame output. It included the five oak tiers and ten near
specimens, using the supplied oak/baobab photographs and crown/species
sheets as direction, never source textures. Fine roots and twigs necessarily
disappear at distance; levels 3 and 4 currently lose substantial crown
coverage when magnified. These are not handset timing measurements.
