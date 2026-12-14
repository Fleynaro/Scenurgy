# Death Star · Light gallery

## HD inspection

![Narrow side walkway beside a luminous shaft through the gallery](../hd/death-star-light-gallery.jpg)

**Death Star · Light gallery** · LOD 0 · 3,708 triangles · 11 draw calls in this view.

[Capture settings](../hd-review.json) · [HD rendering notes](../README.md#hd-inspection)

<!-- End of HD inspection -->

![Luminous channel, guarded deck and open threshold](ribbon.jpg)

`buildLightGallery(lod, edits)` is a catwalk with a distinct transverse
light aperture. In its local frame, the walking deck is Y=0; its −Z passage
is centred at (0, 0, −6). The light is centred 1.7 m above that deck. In the
[assembled sector](../assembly/) this puts it **ten metres below** the Hall 1
bridge. The two outboard galleries and the separate insert share two open
rings without overlapping glow geometry. The dark terminal closes the far end.

The green line is a static visual motif from the supplied map, not a canonical
designation or a simulation. There are no particles, dynamic light volumes,
interactions or damage. Emissive paint is separate from the intrinsic metal
atlas. The faint outer sheath is excluded from semantic sight queries. No
pedestrian flag is attached to a light aperture.

[17 controls and exact domains](index.ts) include the common [finishes](../assembly/README.md#finishes-and-capture).
`span` controls the length in X (44 m in isolation). `east` extends the gallery
towards +X from the opening. `rings` and `projection` control the number
and inward reach of the physical ribs. `stations` counts guard intervals,
`strips` the groups of continuous guide lights. `radius` is the luminous
core radius in metres and `haze` the outer radius multiplier. The second
preset reverses the installation and increases rib frequency.

![Shorter mirrored gallery with thinner core](concourse.jpg)

LOD0/1/2: 3,708 / 2,652 / 1,784 triangles. Segmented lights shrink and the
second halo drops out; the same 852 collision faces remain. See
[tests and view recipe](../assembly/README.md#finishes-and-capture).
