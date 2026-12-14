# Static fixture construction

[Utilities](../README.md) · [Builder contract](../../../docs/BUILDER_ARCHITECTURE_PLAN.md) · [SDK](../../../packages/asset-sdk/README.md) · [Tests](../../../tests/integration/assets/utilities.test.ts)

This private toolkit turns the same typed controls into an SDK recipe and a Models preview. It executes inside the host's worker and owns no scheduler, global cache, scene or network. An invocation owns one analytic list and only the requested level's transferable buffers.

1. [Controls](controls.ts) define primitive defaults and editor domains. Independent gloss, weathering, tint and optional local emission affect appearance; timber, concrete, elastomer, ceramic and metal identify substrate. Surface responses are opaque. Empty spaces arise from real missing geometry, not transparency tricks. The fixed variation seed is unused: there is no implicit draw or session-dependent randomness.
2. [Provider](provider.ts) admits fresh sparse assignments, but requires a complete recipe on reload. It validates counts, ticks, finite values, booleans and intrinsic stock choices. Builders reject unsupported interdependent inputs rather than silently moving a feature. Preparation seals all resolved settings, pins and construction under the SDK digest. Build replays the analytic plan, compares the complete construction, checks the digest and refuses a foreign edition. Short leases and unsupported level or output requests return classified Unknown outcomes. Abort signals fence each phase and batch, and optional diagnostic observations close even after failures.
3. [Fixture](fixture.ts) groups each leaf under its stable subassembly in a right-handed XYZ metre frame (Y up, +Z front). A part's local centre and proper rotation also orient its contact box. Each leaf owns one same-ID optical slot and one precise index interval whenever visible. LOD omission does not imply the component was destroyed. Load requirements split nominal in-game weight evenly over declared support contacts; top, face and service positions are reference datums only. A 2 mm matching tolerance is a local pose convention, not proof of physical compatibility. Structural boxes are conservative and can fill small openings; thin dressing does not create independent blocking shapes. The body is static by design with explicit no-fracture policy.
4. [Section](section.ts) extrudes stock along local Y. For solid stock, each sector contributes two outer triangles plus two cap triangles. For bored members the inside has reversed winding, and an annular quad closes each end without spanning the opening. Outer taper never constricts the bore. Rounded walls use smooth tangent normals and rectangular or hexagonal cuts preserve hard normals. Each level reduces station counts (round 32/16/8, narrow turned stock 12/8/6, milled 12/8/4); true six-sided fittings retain their flats until omitted. A diagonal of the analytic enclosure bounds the coarse deviation conservatively when an ornament disappears.

Planning and budgets are linear in the number of declared members. Build sizes each used material once, emits in linear time in requested sectors, and transfers independent Float32 positions and normals with 16-bit indices when possible. Cost bounds reserve 24 bytes per vertex plus up to 12 per triangle. These are CPU geometry limits; recipe storage, temporary objects, GPU upload, shader and device costs are separate. The host still verifies actual output and owns disposal. No plot registration, global planning or connectivity is performed here.

## Retained Models projection

[Motion](motion.ts) resolves the checked frame of a bearing, contact or
pivot from the same survey used to emit its members. [Registration](provider.ts)
passes only the builder-declared controls to the [shared Gallery
adapter](../../../packages/asset-sdk/gallery-provider.ts). Independent fan,
panel, cap and tap instances retain their own child path. Removable members
rise clear of all fittings before sliding and return to grade even when
the closed resting position was above it. These are local inspection poses,
not alterations to static support proxies, plumbing, road links or World saves.
