# Static surface inspection

[Rendering projections](../README.md) · [SDK vertex convention](../../../../packages/asset-sdk/geometry.ts)

[openStaticSurfaceView](index.ts) installs an explicitly supplied finite set of static triangle surfaces into one Babylon viewport. The World host owns authority, provenance, verification, readiness for interaction and lifetime of its journal. This adapter has no generator, semantic/catalog selector, World dependency, physics body or player movement controller. It renders a provider's accepted geometry, not a box or a mesh inferred from its name. It supplies neutral, matte inspection lighting, not final authored materials.

The caller supplies one frame, distinct per-instance IDs, packed Float32 XYZ positions in **metres**, unit normals and Uint16/Uint32 triangle indices. Frame-space geometry uses the zero origin; a tile-local batch supplies its explicit frame-space `originMetres`. These translations do not reinterpret units or rotate frames. Optional RGB tints select display-only shared materials. For example, place two neighboring tiles with the same batch-local IDs by supplying different instance IDs and different origins, or give a single already frame-local volume zero offset. No fixture-specific code or input flags are needed.

[Projection validation](projection.ts) runs before allocating WebGL. It checks the caller's frame, finite local and translated bounds (±16,384 m), cardinality, normals, each index, and unique source backing buffers. It fits the camera to **referenced** vertices. Caps are 32 batches, 131,072 vertices, 196,608 triangles, and 8 MiB of source backing stores per view. Time is O(vertices + indices); scratch works in bounded surface/buffer sets. Presentation owns bounded copies of uploaded vertex streams, so the host can reclaim or transfer the original arrays once installation resolves. One bounded 512×512 directional shadow map is drawn once for these immutable surfaces; the inspection light remains camera-relative. It uses the SDK's outward counterclockwise front faces in Babylon's right-handed scene; do not disable culling to conceal reversed geometry.

The promise resolves after shaders are ready and the first real frame is submitted, not on logical World acceptance. Drag or wheel performs native camera orbit/zoom. An optional `{ eye, target }` is a caller-chosen vantage, not a claim that it is traversable; pass `orthographicWidthMetres` for a fixed-width inspection. `pickRay` returns only the nearest visual triangle hit in this local frame. The viewport bounds render resolution to 2,048 per axis and 2,359,296 pixels. A resize adjusts aspect, not World state. Supply an AbortSignal for in-flight readiness and active display; explicit idempotent disposal releases orbit controls, resize observation, render loop, scene/materials/meshes and native engine. Telemetry records one low-cardinality installation outcome and aggregate counts.

[Validation cases](../../../../tests/unit/static-surface-projection.test.ts) cover indices, frames, translation and oversized backing stores; run `npm exec vitest run tests/unit/static-surface-projection.test.ts`. [Real Chromium inspection](../../../../tests/browser/terrain-portal.spec.ts) supplies an independently checked pack aperture, reclaims its original CPU stream, ray-picks the actual interior/end wall, captures the exterior, interior and four cardinal views, exercises native camera drag and checks native engine teardown. Run `npm run test:browser -- --grep "real subtractive terrain mouth"`. This checks rendering, not actors, final art, mobile GPU or a streaming window.

An optional host interaction installer receives the owning scene and inspection camera before first paint. Its release runs before scene disposal, and the fill light follows the active camera. The [player](../../player/README.md) supplies its own native contacts, controls and authority through this seam. Geometry-only inspectors require no physics imports.

The [free-flight inspector](inspection.ts) reads the picked triangle's checked slot when the host also supplies the construction part and slot tables. The displayed instance ID, local frame and actual point remain available for plain geometry. The separate grounded observer keeps its native position while the free camera is active.

The player can supply the single appearance ID from a validated construction. A neutral inspection tint and an authoritative appearance cannot coexist. Unknown or mixed bindings fail before the host displays an invented replacement. The [stone material](../stone-detail.ts) modulates PBR albedo in metric frame coordinates across tile boundaries. It fades fine bands and grain at distance using fragment derivatives. Only the visible finish changes. The [reviewed aperture](../../player/passage-return-view.png) uses the same static mesh, directed path, contact profile and authorization as the [walking test](../../../../tests/browser/player-world.spec.ts). Authored variation for this surface remains limited to one rock finish.

## Display-only finish studies

A caller may request a [finish study](study.ts) on an **unattributed tinted** surface by supplying its measured material group as `study`. Either an authoritative appearance or an SDK construction disallows a study. The [inspector](inspection.ts) labels the result “Finish study”, never a bound material or substance. The optional module is loaded after validation only for scenes with at least one such group. No mesh, position, normal, origin, camera, shadow map or physics stream changes. Plain inspection remains the default.

Wood, plaster, slate and cut stone use different fixed Babylon PBR programs in frame metres. Oblique faces select their dominant plane; natural rock reuses the continuous [stone detail](../stone-detail.ts). Fine albedo detail fades with the projected pixel footprint, not per-object range thresholds. The surface key includes both the reviewed profile and the display tint. Neither hue nor a new owner produces a new shader permutation. This is material detail only, not an additional geometry LOD or new objects at a distance.

[Program tests](../../../../tests/unit/static-surface-projection.test.ts) force Babylon effect selection across mixed finishes and reject ambiguous inputs. [Cold projection tests](../../../../tests/integration/player/terrace-edition.test.ts) compare reviewed and matte surfaces on recovered asset geometry, including placement, source ownership, measured contact hashes and inspection angles. Terrain and water remain independently tinted.

The [portrait player test](../../../../tests/browser/player-terrace.spec.ts) checks the visible result without injecting a camera. At 412 × 890 CSS pixels it samples a strip of distant risers, walks the flight, enters and backs out under the open strip, then looks up at the sky and again under the cut roof. A half turn must reveal the opening without moving the grounded eye. Luma spread and sky coverage reject flat or blocked captures; they do not replace a physical contact check, art review or device performance measurements.

## Exact cell-face reduction

[Reduction](compact.ts) is a **presentation-only** operation on one already
authenticated flat-shaded sheet (one frame, owner, part and material). It
accepts only complete, canonical exposed cell quads with exact right-handed
metre coordinates and 16-bit indices. Complete rectangular patches are
coalesced separately on each **signed** plane. A replacement fan has one
centre on the half-cell lattice and retains every unit edge of the full
perimeter. Narrow strips where this would cost more triangles retain the
original tessellation. No reduction is returned unless there are strictly
fewer triangles. This does not manufacture an SDK level, change an asset
digest, move a portal or derive a collider from rendered triangles.

[Independent readback](lattice.ts) does not recognize rectangles or a fan
pattern. It verifies every actual referenced vertex, constant axis-aligned
normal, plane and positive projected winding, and compares the oriented
edge chains after cancelling matched opposite internal edges. In each
plane the boundary determines the winding number away from the edges.
Since triangle orientation is positive this is the actual coverage count:
an overlap can never compensate for a gap. A closed aperture, lifted roof,
new T-junction or changed perimeter split fails. This comparison needs an
independent trusted source, not just two candidates supplied by a client.

The local profile permits 8,192 cells, 32 per axis, 8,192 vertices and
4,096 triangles per sheet. The three owned output arrays use at most
216 KiB. At most 198 small 32 × 32 masks are possible. Each ordered edge
buffer is bounded at 96 KiB; verification uses O(n log n) work and O(n)
scratch for n indices. [Field controls](../../../../tests/unit/lattice-sheet.test.ts)
exercise nonzero origins, cell scales and real altered mouths. The
[installed player tests](../../../../tests/integration/player/terrace-edition.test.ts)
require a smaller stream and matching cold digests for each supplied cut.
