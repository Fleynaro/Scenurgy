# Studio human reference data and limb transfer

[Human builder](../README.md) · [Body construction](../body/README.md) · [Offline extraction, CC0 attribution and hashes](../../../../tools/human-bases/README.md) · [Fitting and numerical evidence](REGISTRATION.md)

The current human and mixed-species drawers share two distinct sculpted
reference shapes. The [edition selector](edition.ts) is installation state,
not an extra style control. The existing [morphology controls](../parameters.ts)
operate on the fitted shape, including continuous `femininity` from 0 to 1.
The two packed files are data, not separately selectable avatar builders.

## Authoring versus rendering

- [cage.ts](cage.ts) is the common **offline** reference. Use
  `studioStock("female", 0)` or `studioStock("male", 0)` from
  `@scenurgy/characters-pack/studio-authoring` for job-owned positions in
  metres, oriented indices, native per-corner UVs and sculpt labels per
  triangle. Level 0 refers to the unsubdivided source, not the final rig LOD.
  [stock.ts](stock.ts) reads the two position fields on demand and rejects
  an unexpected length or level. Keep it out of production World and Human code. The lazy [Studio mesh comparison](../native/README.md) is the exception: it explicitly renders the source cage.
- [projection.ts](projection.ts) measures the reference surfaces;
  [registration.ts](registration.ts) interpolates their precomputed
  [sections](sections.ts) in the worker. The actor is still one articulated,
  dressed model with native semantic parts, not a second body under the rig.
- [distal.ts](distal.ts) is a smaller **runtime** subset: 1,782 source IDs,
  3,514 labelled triangles, both positions per vertex, 49,550 bytes before
  base64. Its fixed-point tuples are copied directly from the larger cage.
  [extremities.ts](extremities.ts) decodes it only when an exposed Near
  hand or foot needs it, then caches the two local reference charts once
  per module instance. Mesh buffers and joint weights belong to each build.

## Why the source can be blended

Blender's object matrices are applied before centring X, grounding Y and
scaling to the same 1.76 m stature. The rotation (x, y, z) → (x, z, −y)
preserves winding; the figure's left is +X, +Z faces forward.
The two 10,582-vertex samples share 10,570 quads and 20 triangles, but not
the same polygon order. Rotate each face to start on its lowest vertex ID,
never reverse it. For every quad choose the diagonal maximizing the worst
triangle quality at both endpoints and the midpoint. That gives one
21,160-triangle topology and one canonical set of 102 male sculpt region
IDs for both shapes. These IDs are authoring landmarks, not gameplay parts.

The 371,190-byte full data stream is little-endian: three u16 counts,
two XYZ fields (i16/u16/i16 at 64,000/36,000/150,000 units per metre),
12,010 UV records (vertex ID, u16 U/V, i8 variations at the other endpoint),
u16 triangle-corner references to those records, then u8 region IDs.
The UV scales are 7,200/16,000 per tile. Native UDIM coordinates can exceed
one; UV seams never split the geometry. The transferred rig uses its own
skin and cloth material coordinates, not the archive's UV layout or shaders.

## Animated boundaries

The [hands](../body/arms.ts) and [feet](../body/feet.ts) keep all five digits.
The open left charts are unposed, fitted to the bind skeleton and mirrored
with reversed winding on the right. Web and pad weights follow the existing
finger palette. The heel anchors the sole port beneath the ankle. A monotone
zipper joins the 22-sample wrist and 24-sample ankle to the exact 32-sample
animated parent rings, including skinning weights. Each Near side has
1,428 hand and 2,196 foot triangles including these strips. Gloves and
footwear replace their covered patches; fingerless cuffs retain the matching
procedural fingertips. Mid and Far retain cheaper digit and footwear
sections with the same rig and part identities. This is not a reimport of
Blender animation, Multires detail or an independent clothing simulation.

[Stock and seam tests](../../../../tests/unit/human-studio-stock.test.ts)
verify closed source edges, distinct endpoint positions, UV seams, and
welded posed boundaries on both sides at blends 0, 0.37 and 1, including
alternate hand/foot sizing and covered rigs. The [registration tests](../../../../tests/integration/assets/human-studio.test.ts)
check the actual fitted face and trunk. Topological closure alone cannot
establish collision-free motion for every possible finger pose or wardrobe.
