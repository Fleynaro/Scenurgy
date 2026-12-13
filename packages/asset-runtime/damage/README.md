# Local, opt-in Gallery fracture

[Asset runtime](../README.md) · [Builder metadata](../../asset-sdk/gallery-fracture.ts) · [Scope and decision](../../../docs/adr/0004-gallery-local-fracture.md) · [World destruction roadmap](../../../docs/DESTRUCTION_PLAN.md)

## Contract and ownership

The builder opts in by supplying `GalleryModel.fracture` on that build. Its positive `scale` is a reference length in the same coordinates as the original mesh. Assign a response to each stable surface owner, not to each material, triangle or scene name. A compact detachable fitting can have several supports; a repeated facade need not shed the whole facade when a single pane is touched. Use finite normalized toughness and edge roughness, local stock thickness, optional sRGB section pigment and optional breakaway. No payload means **no session or subdivision**. This is rigid display geometry, not a durable World recipe or physical evidence.

Use [createGalleryDamageSession](session.ts) from `@scenurgy/asset-runtime` inside the Gallery worker. Hold the session there; do not transfer its live buffers out of the worker. Source draws and atlas pixels remain immutable. The [API](types.ts) returns plain records:

```ts
const instance = createGalleryDamageSession(model);
const contact = instance.pick(localOrigin, localDirection, reach);
if (contact) {
  const delta = instance.impact(contact, 0.8, 1.1);
  // Update only delta.changed. Empty indices retire a draw.
  // Animate delta.debris relative to each fragment centre.
}
```

Pick directions need not be normalized. Reach is inclusive, default infinite. Only apply the latest revision's own contacts. Intensity is in [0,1], zero is inert. Radius multiplier is in [0.25,2], default 1. These are visual gameplay settings, not real material constants. The caller owns effects, spin, gravity, lifetime, and disposal. Starting another session on the same source restores intact geometry.

## Why sections, not decals

1. [Admission](admission.ts) validates finite profiles, budgets and acyclic support links. [Survey](survey.ts) checks surface coverage, indexes contiguous pages of at most 32 triangles by owner and bounds, then ray-tests surviving triangles on either side, including old exposed stock. Background draws are excluded.
2. [Section](section.ts) clips each intersected triangle against a common irregular convex stamp. Successive exterior strips are disjoint; the inside polygon describes missing stock. Sharing planes between adjacent triangles avoids random cracks. Barycentric weights carry material channels through intersections. A hit on the middle of a huge triangle still works with no interior vertices.
3. [Support](support.ts) detaches small breakaway fittings or completely consumed owners. An iterative reverse walk releases a dependent only after its last supporting owner is gone. [Projection](projection.ts) compacts only affected draws, preserving owner/slot ranges, vertex channels and map bytes. Exposed walls and dent floors use a single additional non-emissive PBR draw. Older lining can itself be perforated, without recursive backfilling.
4. [Debris](debris.ts) samples a maximum of 20 short-lived chunks from missing polygons. It does not simulate every detached triangle or preserve mass. Sparse edits publish together after checking limits. Failed edits leave the preceding revision usable.

Admission is linear in index count and graph size. A query scans page bounds, then candidate triangles. Edits revisit affected batches plus the compact page summaries and reachable support edges; no per-frame full-model scan is needed. The worst case is still linear in all visible faces if pages have overlapping extents. Current ceilings: 4,096 rigid input draws, 300k triangles, 1M vertices, 32,768 owners, 32 supports per owner and 65,536 total links. Each edit permits up to 100k intersected faces, 450k intermediate polygon corners and 50k fresh lining faces. Revisions stop at 450k triangles or 1.5M vertices. Reset rather than silently erasing older holes on refusal.

## Boundaries and verification

A standalone pane and a mounted multipart assembly use the same contract. A compatible provider needs no runtime changes. Unknown owners, missing index coverage, cycles, skinned meshes, stale hits and exceeded budgets fail explicitly. This is **surface sectioning**: not manifold solid subtraction, stress propagation through inferred material, a collision simulator or save/replay. A skinned build would need pose-aware resurvey. Desktop tests do not certify mobile timing.

From the repository root run `npm exec vitest run tests/unit/gallery-damage.test.ts`. The [synthetic probes](../../../tests/unit/gallery-damage.test.ts) measure projected area, UV interpolation, a back layer newly exposed through a cut, a repeat contact on a dent, multiple supports, identical inputs, repeated revisits and translated/scaled substitutions without a content-pack import.
