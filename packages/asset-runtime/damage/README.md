# Local, opt-in Gallery fracture

[Asset runtime](../README.md) · [Builder metadata](../../asset-sdk/gallery-fracture.ts) · [Scope and decision](../../../docs/adr/0004-gallery-local-fracture.md) · [World destruction roadmap](../../../docs/DESTRUCTION_PLAN.md)

## Contract and ownership

The builder opts in by supplying `GalleryModel.fracture` on that build. Its positive `scale` is a reference length in the same coordinates as the original mesh. Assign a response to each stable surface owner, not to each material, triangle or scene name. A compact detachable fitting can have several supports; a repeated facade need not shed the whole facade when a single pane is touched. Use finite normalized toughness and edge roughness, local stock thickness, optional sRGB section pigment and optional breakaway. For a rigid fitting with a modeled seam, opt into `contactMount: true`: a surviving foot elsewhere on the same support does not hold a fitting above a severed joint. A bounded before/after triangle-contact query checks only the authored supports. A true fixed contact wins; a free support carries the fitting and its dependent details on a shared transform. No payload means **no session or subdivision**. This is rigid display geometry, not a durable World recipe or physical evidence.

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

Pick directions need not be normalized. Reach is inclusive, default infinite. Only apply the latest revision's own contacts. Intensity is in [0,1], zero is inert. For impact cuts, the radius multiplier is in [0.25,2], default 1. These are visual gameplay settings, not real material constants. The caller owns effects, spin, gravity, lifetime, and disposal. Starting another session on the same source restores intact geometry.

## Why sections, not decals

1. [Admission](admission.ts) validates finite profiles, budgets and acyclic support links. [Survey](survey.ts) checks surface coverage, indexes contiguous pages of at most 32 triangles by owner and bounds, then ray-tests surviving triangles on either side, including old exposed stock. Background draws are excluded.
2. [Section](section.ts) clips each intersected triangle against a common irregular convex stamp. Successive exterior strips are disjoint; the inside polygon describes missing stock. Sharing planes between adjacent triangles avoids random cracks. Barycentric weights carry material channels through intersections. A hit on the middle of a huge triangle still works with no interior vertices.
3. [Support](support.ts) detaches small breakaway fittings or completely consumed owners. An iterative reverse walk releases a dependent only after its last supporting owner is gone. [Projection](projection.ts) compacts only affected draws, preserving owner/slot ranges, vertex channels and map bytes. Exposed walls and dent floors use a single additional non-emissive PBR draw. Older lining can itself be perforated, without recursive backfilling.
4. [Debris](debris.ts) samples a maximum of 20 short-lived chunks from missing polygons. It does not simulate every detached triangle or preserve mass. Sparse edits publish together after checking limits. Failed edits leave the preceding revision usable.

Admission is linear in index count and graph size. A query scans page bounds, then candidate triangles. Edits revisit affected batches plus the compact page summaries and reachable support edges; no per-frame full-model scan is needed. The worst case is still linear in all visible faces if pages have overlapping extents. Current ceilings: 4,096 rigid input draws, 300k triangles, 1M vertices, 32,768 owners, 32 supports per owner and 65,536 total links. Each edit permits up to 100k intersected faces, 450k intermediate polygon corners and 50k fresh lining faces. Revisions stop at 450k triangles or 1.5M vertices. Reset rather than silently erasing older holes on refusal.

## Closed finishes at natural edges

On an independent anchored model a provider's `recessDepth` reserves a
substrate behind that **specific** surface. When the visible finish is
smaller than the mark its original triangles may disappear entirely.
The inset lining then owns the hit, including on the reverse side, and
stays opaque and stationary. It cannot be drilled again. A dedicated
[perimeter pass](section.ts) joins cut edges and original sheet ends to
the backing, without extruding internal UV or material seams. At an
opening the return follows the supplied border, not an inset toward a
potentially distant contact. Separate islands of the same owner never
span the opening. An adjacent pane can still shatter independently.

This reservation is not an inferred support: mobile models, solid cores
and structural/support graphs retain the ordinary actual-rim requirement.
The [full-panel cases](../../../tests/unit/gallery-damage.test.ts) check
both sides, the gap and the actual empty source draws after the edit.

## Bounded local edits on large anchored surfaces

A builder may opt into [surface windows](windows.ts) for **independent**
anchored finishes. A wall with a backed sill beside glass qualifies. A
free-moving hull, solid section, structural role, fixed foundation or
support/mount graph does not: hiding distant carriers could change which
pieces fall. Ordinary models retain the single-session limits above.

For an oversized opted-in display, admit at most two contiguous whole-draw
spans, each within the ordinary input limits. The scene still has at most
4,096 source draws, 32,768 owners, 65,536 surface ranges and 64 MiB of
unique stream backing stores including maps. Survey every visible triangle
once at admission. Picks compare both spans; the span boundary has no physical
meaning. A cut or bend finds intersecting page bounds, takes matching owners
across both spans, then includes entire affected batches and previous lining.
The resulting **one** edit must fit the original 300k-face/1M-vertex limit.
This retains all original UV, vertex alpha and optical ranges outside the
local edit. Existing backing and rim tests still see all surviving pages.

Before atomic publication, recheck whole-scene streams and ranges. All
resident overlays together must fit 450k faces, 1.5M vertices and 32 MiB
of geometry streams, including disabled previous overlays still held for
reset. Each reply is limited to a 16 MiB typed-buffer and metadata allowance
(including chips; map pixels already resident). These are geometry payload
budgets, not total JS heap, driver memory or mobile frame-time estimates.
No revision is sent on refusal. [Worker](../../../apps/client/gallery/gallery.worker.ts)
and [presentation](../../../apps/client/gallery/range/draws.ts) exchange and
upload changed batches only. The [seam and refusal cases](../../../tests/unit/gallery-damage.test.ts)
include a two-draw seam, a second glass edit, a crowded local edit and
an unsupported graph. The [layout cases](../../../tests/integration/assets/level-interior-fracture.test.ts)
exercise large assembled scenes. No names, fixture IDs or coordinates
select this path in the runtime.

## Opt-in solid stock

Set `solid: true` on covering components and provide `fracture.section.pitch` in model units. Reserve intentional openings with the recipe's optional `clearances`. Do not mark decorative fittings or independent shutters as stock. The [solid section](solid.ts) trims each new cutter face against live skin boundaries and voids, not against the model's bounding box. [Paired witnesses](witness.ts) classify the resulting strips using the upper and lower sides of the current stock, including earlier scars. For a side contact, an ambiguous vertical measurement can also be tested along the actual contact normal. This second projection requires two facing walls and cannot override a known gap or a protected opening. This targets layered Y-up models, not arbitrary non-manifold CSG. An unpaired sheet gets its ordinary thin edge rather than a membrane across open space.

For an assembly made of **overlapping closed members**, opt into `section.composite` only if each filled member has a stable owner. A roof insert and a keel shoe can terminate inside one continuous shell. If their hidden end plates disagree, the solid solver can recheck either bounding owner in isolation within the existing work budget. It needs opposing live surfaces from that same owner, preserves earlier cuts and applies the explicit `clearances` first. Do not use this flag to close real rooms: mark the room volume as a clearance and keep doors, glazing and other independent finishes out of the solid.

For an upright loft whose discarded bottom face would be buried inside another member, `lateralStock: true` requires both `solid` and `section.composite`. Its own overhead cap and two perpendicular pairs of surviving walls must agree before this can resolve a conflict between unrelated deck and ceiling inserts. No pair may bridge an earlier scar or a reserved column. A tunnel with only two opposing walls fails the second check. This extra index is built only on demand, inside the existing per-edit work limits.

All exposed stock shares one draw. Each laminate vertex carries its original local XYZ divided by the material pitch in `flow`; existing fibre meshes still use pairs. Clip or bend the geometry without restarting this field at a face boundary. Recentring a detached mesh affects positions, not these coordinates. The [laminate pattern](../../../apps/client/gallery/rendering/laminate.ts) supplies derivative-filtered relief and pigment without a baked light source. For mixed material draws the fourth coordinate carries the core code. `machinery`, `bundles` and `honeycomb` carry pitch-scaled XYZ rather than metres to resolve compressed equipment, bent conduits and crushed cellular webs respectively; they require a section pitch. No finish adds a texture, another draw, baked illumination or an opacity override. The [synthetic tests](../../../tests/unit/gallery-solid.test.ts) exercise solid and open sheets, reserved channels and picking through a second cut.

## Persistent pressure without subtraction

`instance.deform(contact, intensity, areaScale)` works on the same latest worker-owned stock as `impact`. It returns changed draws, no fragments, no cut walls and zero removals. A provider chooses direct-contact compliance `dent` in [0,1] per part. Missing or zero means no direct dent (`reason: "rigid"`); existing fracture recipes are unchanged. Once pressed, **all nearby stock in that envelope** follows one field driven by the contacted part, including coincident render seams and old exposed lining. This is geometric coupling by proximity, not contact detection between physically separate bodies or material-by-material stress simulation.

The [shared SDK radius](../../asset-sdk/gallery-fracture.ts) is 0.065 × model scale × √areaScale, with areaScale in [0.25,4], default 1. At a given area, intensity in [0,1] controls depth, not footprint. On a flat intact sheet the profile's projected area scales linearly with areaScale. An edge, preexisting hole or curved assembly can present less material. The [chart](deform.ts) uses a central patch, inset skirt, slightly raised outer fold and finite axial falloff. It splits triangles only across profile boundaries, including a giant face with no vertex in the footprint. Shared affine regions keep differently tessellated edges aligned. Authored normals use the inverse-transpose of the displacement field with a small blend at folds. When no normal stream exists, the renderer still derives it from changed geometry.

The current pressure site retains **one** rest chart. Consecutive picks within 18% of its radius and on the same owner, facing and footprint reproject it without adding more triangles. Cumulative displacement stops at the lesser of 0.54 × radius and 0.0325 × model scale × compliance; further matching contacts report `reason: "saturated"` without a new revision. Different edits invalidate the cached geometry. Up to 64 recent site records carry only compression and contact-frame hints, not mesh history. Different locations or footprints can overlap and still consume the common session limits. Refused edits never publish a partial projection. Reset discards this transient state.

Run `npm exec vitest run tests/unit/gallery-deformation.test.ts` for [independent measurements](../../../tests/unit/gallery-deformation.test.ts) of chart area, material seams, high-detail thin skins, repeated pressure, mixed cuts and a vertical sign. No ship or renderer import is required.

## Boundaries and verification

A standalone pane and a mounted multipart assembly use the same contract. A compatible provider needs no runtime changes. Unknown owners, missing index coverage, cycles, skinned meshes, stale hits and exceeded budgets fail explicitly. This is **surface sectioning**: not manifold solid subtraction, stress propagation through inferred material, a collision simulator or save/replay. A skinned build would need pose-aware resurvey. Desktop tests do not certify mobile timing.

From the repository root run `npm exec vitest run tests/unit/gallery-damage.test.ts`. The [synthetic probes](../../../tests/unit/gallery-damage.test.ts) measure projected area, UV interpolation, a back layer newly exposed through a cut, a repeat contact on a dent, multiple supports, identical inputs, repeated revisits and translated/scaled substitutions without a content-pack import.

## Moving sections after a cut

Set `structure: "root"` on the load-bearing reference surface(s) and `"carrier"` on structural neighbours. Omitted structure and `"trim"` mean secondary stock. Without a root there is no automatic inference or structural separation: only local editing and explicitly authored releases apply. Existing support edges still release assemblies that lose their last mount. Use a continuous structural shell with actual edge or area contact. A shared name, material or vertex at one corner is **not** a connection.

The [worker pass](islands.ts) compares the surviving carrier graph against the same graph with the previous cut triangles restored as temporary witnesses. [Spatial bounds](joins.ts) cull candidate pairs; [geometric tests](contact.ts) measure positive-length contact even across duplicate vertices, independent draws, crossing plates and partial T seams. Tolerance is 0.00000035 × scale. Only a split previously connected to a root counts. Per initial component the largest surviving root area stays, then carrier area, then stable face order. A separate component with area at least 0.000025 × scale² activates release. Already separate stock does not independently establish a split. Patches of affected owners and supported trim follow the nearer side by triangle-centre to actual carrier distance, limited to 0.045 × scale. This is a **presentation approximation**, not a physical constraint solver. Trim, hidden lining and overlap of bounding boxes cannot reconnect the structure.

[Lining attachment](lining.ts) resolves the old and new cut walls and dent floors **after** assigning motion to the source faces. This also applies to local edits without a structural root. Except for the reserved anchored substrates described above, each connected patch needs a positive-length seam or an area contact with surviving stock of its own owner (or the common opt-in solid). A point, proximity alone or another panel of the same owner elsewhere does not qualify. Keep the patch intact with a stationary rim if present; otherwise let it follow the contacted moving section, in stable group order. Discard an unsupported generated patch, never the authored surface. This removes floating wafers without opening windows in retained walls. Each cut permits 160k lining faces, 160k lazily inspected source faces and 12M candidate visits per tree, using the same drawing tolerance as the structural graph. Over-budget edits fail atomically.

[Projection of free stock](detached.ts) removes these triangles from future picks in the same transaction. `delta.detached` carries up to eight largest visible sections of area at least 0.001 × scale². Smaller removed pieces do not get long-lived bodies. Position each group at its common `position`, animate its local meshes together using `velocity` and `spin`, and reuse material maps from the corresponding `sources` draw indices. The extra torn-edge draw has no map. Unlike local short-lived debris, these groups contain the actual surviving indexed geometry. No scene graph or moving collision targets are retained by the session.

Work is on **cuts only**, not frames. A structural edit can examine the entire declared carrier set. Each check permits 160k carrier triangles including historical witnesses, 12M candidate visits per spatial tree and 120k total released faces before visual selection. An over-budget transaction refuses without publishing. For [multi-material, nested support, cut-after-press and held-out geometry tests](../../../tests/unit/gallery-islands.test.ts) run `npm exec vitest run tests/unit/gallery-islands.test.ts`.

### Unmarked fittings and physically supported extensions

[Passive attachment](passengers.ts) runs only for rooted assemblies with secondary parts lacking a non-empty `supports` list. No per-joint metadata is required. It does not guess a principal body, turn cosmetic shells into structural members or override explicit mounting relationships.

1. Seed a bounded page search with the actual replaced faces and moving carrier facets. Flood overlapping candidate pages, including long pieces beyond the original cut. Page bounds only cull work. They never prove a connection.
2. Reuse the rooted carrier survey as **read-only** evidence. A true seam needs a positive-length edge or an interior intersection (drawing epsilon `0.00000035 × scale`). A near miss can qualify only between almost parallel faces (absolute normal dot at least 0.9999), with both triangles within `0.00001 × scale` of each other's planes and projected overlap exceeding twice that gap on both sets of edge axes. This is a drawing allowance, not a magnetic radius. Corners and unsupported nearby debris cannot hold a piece.
3. Label surviving unclassified stock first; restore only replaced faces as historical witnesses. Without a prior path to rooted stock nothing happens. Any fixed contact wins; otherwise follow a detached support, or assign a new group after losing the last contact. Compare actual connected patches, not whole semantic owners. A whole moving mount can carry its named children, respecting alternate supports.
4. Explicit `"trim"` with no mounts can follow a carrier or an unclassified extension but never supports another owner through automatic contact. Generated walls never act as mounts.

The fallback has a separate ceiling of 160k triangle witnesses including affected historical surfaces, and 12M candidate visits per BVH. Exhaustion refuses the whole private edit; no intermediate draw, tag or stale revision is published. All earlier visible-group caps still apply. This geometry-based fallback does not infer an invisible hinge or distinguish an intentional sub-tolerance gap from a fitted joint. Author precise attachment semantics where the drawing cannot convey them.

[Independent regression fixtures](../../../tests/unit/gallery-passengers.test.ts) cover folded brackets, alternate routes, detached plates across draws, missing annotations, independent trim and a distant coincident stack.

## Physical building stock

[Structural cuts](structural.ts) are a renderer-independent primitive for upright wall, floor and pane boxes, including already damaged pieces. They operate in a single metre frame, with yaw around +Y. The radius is a game response parameter in (0, 8] m. Concrete and metallic skins resist more than partitions. A touched brittle pane releases in full. Foundation and footing members remain fixed.

The cut uses five chord bands for upright stock and a single depth-limited rectangle on a deck. Subtracting a box leaves at most six disjoint closed boxes per band operation. The 65 or 70 mm dust threshold only applies to the new strip dimension, so uncut thin panes and coatings survive. This is a geometric approximation, without structural certification or simulated crack propagation. Hosts must cap aggregate remnant counts, own support resolution, atomically replace both drawing and contact, and dispose debris. It does not change the Gallery triangle session.

Run `npx vitest run tests/unit/structural-breach.test.ts` for [volume, repeated cuts, through-clearance, remote glass and rejection checks](../../../tests/unit/structural-breach.test.ts).

[Building repacking](building-breach.ts) shares the [six-face stock reader](building-stock.ts) with the pedestrian solver. The input must be an unwrapped native building with complete material ranges. It reuses untouched batches, reconstructs the six faces of each closed remnant in the original axes and drops empty owners. New faces inherit the underlying procedural batch finish. The approximation does not expose distinct reinforcement or hidden layers. Thin decorative sheets release by centroid. Work stops at 50,000 members, 180,000 vertices per edited draw or 12 MiB of changed streams. Cancellation is checked between draws. Surviving contacts come from the result, never a texture mask or a second retained copy of the old plate.

The [rotated room test](../../../tests/integration/vector/building-walk.test.ts) checks indexed stock before and after the edit, walks from a hall to a room through the new opening, then strikes the edge again. This test directly supplies a hit to the solver. It does not fire a weapon.

### Bearing loss

[Span survey](span.ts) tests only the current measured members. A hit within
0.46 m of a load-bearing pier at the impact level nominates one bearing line.
Project the surviving wall cross sections onto that line, including returns.
The interval around the hit must have usable overhead stock within 5.5 m.
Trim, glass, thin floors and short lips cannot supply a reaction. The design
span decreases with the number of carried levels, from 5.75 m toward 4.1 m.
The rule approximates bending demand in game units. It is not a structural
safety calculation. Opposite supports and the next bearing line bound the
depth of released floor. No randomness or asset names participate.

The worker cuts each surviving orthogonal box against this tributary volume.
Oblique trim and unmeasured sheets use centroid release. Footings remain
fixed. Up to 48 substantial detached boxes are returned by volume, with
bounded intermediate selection. These are clipped pieces of real source
stock. The [rotation replay](../../../tests/unit/structural-breach.test.ts)
checks volume conservation. The [native replay](../../../tests/integration/vector/building-walk.test.ts)
cuts adjacent piers and probes the upper deck on both sides, distinguishing
a local hole and a span failure. Isolated columns without an established
bearing line, arch action and non-orthogonal floor clipping remain limited.

### Brittle sheet glass

[Glazing](glazing.ts) retains both rendered triangles of an individually addressed quad.
Projectile contact tests both windings. The blast sphere tests the projected point
inside each triangle and the distance to each finite edge. One intersected leaf is
removed from its render interval and counted once. This handles twisted glass and
corner hits too far from the centroid. Grouped non-prismatic details still use
centroid release. [The contact replay](../../../tests/integration/vector/building-walk.test.ts)
checks a rotated curtain before and after the remnant handoff.

Individually addressed window-frame and spandrel quads also test their
actual edges and face interiors. Only glass increments the released pane
count. The [twisted hotel shot](../../../tests/integration/vector/building-walk.test.ts)
covers a mullion at Near and the neighbouring glass at lower detail.

### Detached uprights

The [stock reader](building-stock.ts) recognizes a closed square heart followed
by a concentric sleeve with matching upper and lower stations. It rejects a
neighbouring column in the same interval. [Post failure](span.ts) checks
vertical coverage after local subtraction. Only a gap through the full section
can eject the nearest upright and its local capital. A clad shaft remains
whole on a shallow chip. The inscribed heart supplies contact and debris
dimensions. The curved outer margin is approximate. This covers one primary
post per impulse and does not infer a deck collapse solely from one failed
post. The independent measured bearing-line test takes precedence.

The [theatre replay](../../../tests/integration/vector/building-walk.test.ts)
also sends truncated and unaligned intervals. Sleeve detection returns
undefined for these before decoding any vertices. A single additional
triangle cannot establish the opposed overhangs of a casing.
