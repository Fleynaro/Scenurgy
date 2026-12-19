# Ara Human geometry and binding

[Character pack](../README.md) · [Data receipt](generated/provenance.json) · [Upstream CC0 licence](generated/LICENSE.txt) · [Importer](../../../tools/ara-geometry/README.md)

The Human builder imports the signed Ara body atlas from `generated/`.
The atlas stores 19,158 source coordinates; it does not contain source textures,
three complete independent bodies, presets or a second skeleton. Near, Mid and
Far use 26,756, 12,400 and 4,800 indexed body triangles, before hair and clothes.
`anatomy.ts` applies source-space morph deltas, prepares ground-aligned metres
and preserves anatomical landmarks. `rig.ts` binds the current 61 Scenurgy
joints to those same changed landmarks. `partition.ts` separates the visible
body into semantic areas while preserving shared source vertices and weights.

Independent variation is authored by `parameters.ts`, with body shape and skin
colour controlled separately. Parent pack documentation lists the exact
settings, animation compatibility, unsupported older controls and evidence.
`builder.ts` generates body, facial geometry and materials. Hair, appendages and
motion remain Scenurgy providers; original Ara clothing is fitted through
[Wardrobe](../../wardrobe/README.md) rather than built into the character mesh.

Independent native humanoids can bind authored pivot positions to the same parent order via [skeleton.ts](skeleton.ts), without importing a body mesh.
