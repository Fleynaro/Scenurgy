# Roof construction

[Residential house](../README.md) · [Vector World design](../../../../docs/VECTOR_WORLD_GENERATION_PLAN.md) · [Geometry checks](../../../../tests/unit/house-roof.test.ts)

[roof](index.ts) is a local construction pass inside the house provider. It consumes admitted house dimensions and style strengths, appends named shapes to the shared draft and never allocates renderer resources or schedules another provider. The client, registry, styles and seed do not supply vertex coordinates. A roof covers one axis-aligned rectangular volume in metres with +Y up and the principal facade on +Z. The underside bears on the top of the last storey.

**Design invariant.** Compute every plane from the same eave, ridge and run. A wider frontage can turn the hip ridge ninety degrees. A square footprint collapses it to a point without duplicate corners. The end walls and longitudinal courses must still meet the same planes. Independent challenges include a near-square hip, a deep narrow timber gable with a modern metal finish, and a flat roof with medieval trim. Explicit shape takes precedence over style suggestions. No window, dormer or gable is inferred from a preset name.

The visual targets are the owner's examples of rolled tiles, broad bargeboards, framed loft glazing, weathered gable boards, a small shed dormer and a pale parapet with dark coping. They inform the section profiles and proportions. Images are not textures, model data or verification evidence.

## Inputs and construction

Use `roof(new Draft(0, 41), decodeHouse({ roof: "hip", width: 16, mediterranean: 1 }))` for a close inspection. The caller retains the [draft](../draft.ts). The [house decoder](../parameters.ts) owns domain validation and defaults, including a 9–20 m frontage, 9–18 m depth, 0.55 m overhang (0.2–1.2 m), and normalized pitch (default 0.5), chimney and dormer strength (both default 0.65). It rejects unknown forms and values outside their domains before this pass. The deck perimeter follows the overhang. Trim, ridge caps and projecting fascias can extend beyond it. Use the complete mesh bounds for installation.

- `auto` compares modern, hip and gable preferences. A tie falls back to the gable unless the hip score beats the gable score. Explicit `flat`, `gable` or `hip` wins. Independent styles adjust the pitch within 13–54°, standing seams, timber infill, parapets, braces, trim and chimney even when the silhouette is pinned. Flat construction ignores pitch and uses a continuous slab under four parapet runs.
- For a pitched section, the slope is the tangent of the angle. The vertical rise equals slope times horizontal run. Along each [plane](slopes.ts) use coordinate u parallel to the eave and r measured inward. At r the allowable half-width interpolates linearly between the eave and ridge half-lengths. A zero upper width emits a triangle. Shared corners meet without a ridge of negligible length. Hip ridges of 16 cm or less use a single cap and two slightly different slopes.
- On the [gable](gable.ts), intersect both faces with the sill and lintel heights. Split the middle trapezoid at the jambs. This removes the aperture through both faces and keeps the cladding outside the window. Raised wall plates keep a large projection clear of upper openings. The [shed dormer](dormer.ts) belongs to the +X gable slope only. Its height and width respond to the dial. On shallow roofs the available run limits its height. Course boundaries fix its front and rear cuts in both skins even when the courses are omitted. Zero suppresses the dormer. Hip and flat roofs omit it because they do not supply the rectangular gable facet.
- A nonzero chimney scales the masonry stack or compact metal duct. Its collar follows the actual local slope and the chimney sits opposite the shed. Feature-local seeded draws remove selected seams and exposed courses as abandonment increases. Heavy neglect boards the windows and removes a pot. This is initial appearance and geometry only.

## Ownership, levels and evidence

Every group and surface belongs to the house. The `roof` group contains roof slopes or parapets, optional end walls and chimney. Attic windows own glass, posts, sills, bars and boards. Course, seam and trim IDs derive from local stations. [Batching](../mesh.ts) combines finishes, preserving slot ranges. The flat slab and stack are marked solid. Pitched sheets and trim are visual surfaces with no walkable roof, separate attic access, flue channel, structural load calculation or local fracture mechanic. The enclosing provider owns collision, optical responses, telemetry, transfer and disposal.

LOD0 draws lapped courses, standing folds, rafter tails, siding and trim. LOD1 retains courses or alternating metal seams and removes close relief. LOD2 keeps the principal silhouettes, glazing, boarding, braces and caps. Work scales linearly with rows, folds and frontage. Each of at most four roof planes uses up to 36 courses and 47 seams before the shed splits them. The following counts came from the generated roof-only index, position and normal buffers at seed 41. Each entry gives triangles and bytes. They exclude construction metadata, walls below the plates, renderer state and GPU allocations.

| Parameters over defaults      |            LOD0 |         LOD1 |         LOD2 |
| ----------------------------- | --------------: | -----------: | -----------: |
| Default                       |  1,732 / 93,624 | 880 / 47,616 | 488 / 26,448 |
| Mediterranean 1, width 16 m   | 3,078 / 166,356 | 558 / 30,276 | 216 / 11,760 |
| Modern 1, science fiction 0.6 |    456 / 24,624 | 228 / 12,312 |  156 / 8,424 |

Run `npm exec vitest run tests/unit/house-roof.test.ts` from the repository root. The tests independently project the generated panels to verify the footprint, subtract the measured opening, inspect aperture coverage and compare identity and costs across levels. During development, seven isolated roof variants were inspected in Babylon WebGL2 from ±X, ±Z and an elevated +X/+Z perspective at all three levels. The review used diagnostic colours and included a shallow 9 × 18 m gable and a steep 9 × 10 m gable with 1.2 m overhangs. After review the distant representation retains truss braces and boards. These are geometry checks. Full-house rendering, runtime optical picks, gameplay support and mobile performance require their own evidence.

**What if?** The same plane construction covers a narrow timber gable and a wide tiled hip. A pinned flat roof with medieval trim cannot acquire a gable window. A compatible additional house provider registers independently of this private geometry pass. No scene, style-specific provider, solver or catalog dispatch is required here.
