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
This checkpoint defines growth inputs; geometry and stream admission are separate.
