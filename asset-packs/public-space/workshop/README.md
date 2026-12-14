# Public Space workshop

[Public Space](../README.md) · [Builder gates](../../AGENTS.md) · [Asset SDK](../../../packages/asset-sdk/README.md) · [Fixture tests](../../../tests/integration/assets/public-space.test.ts)

## From a requested fixture to a verified mesh

1. [Controls](controls.ts) declare the component domains, substrate vocabulary and finishes. Numeric steps start at the lower bound. Whole-object style is never an input. Invalid scalars, unknown fields, non-finite values, off-step counts and incomplete restores fail rather than silently changing a design. No seed is consumed: the same assignment defines exactly the same construction.
2. [Registration](provider.ts) links a stateless operation under a versioned manifest. Sparse new requests fill declared defaults; replay checks the recorded complete values, operation, output, artifact pin, digest and independently rebuilt construction. Cancellation is checked at phase boundaries and between emitted features. Unsupported levels and exhausted leases return classified unknowns. No implementation classes or mesh objects enter a durable recipe.
3. [Fixture](fixture.ts) records asset-local metre positions and part poses. Right-handed +Y is up and front is +Z. The origin is on grade. Groups have identity transforms; oriented members have their own frame. A curved fibre or jet owns several chords addressed as one optical feature. Fine ornament leaves the visibility set at distance; identities and ports remain unchanged. Disabled features are not prepared at all. Explicit substance and appearance bindings separate paint from metal and stock from wear. Water transmits 0.34, glazing 0.67, and all other surfaces are opaque. Shader weathering, polish, timber grain and self-emission are preview properties, not physical light sources.
4. [Section](section.ts) revolves solid or bored profiles along a unit chord, rejecting lengths of a micrometre or less, nonpositive radii, collapsed tips and invalid bores. A rectangular extrusion has 12, 8 or 4 outline stations; round stock has 8/6/4 below 21 mm radius, 16/10/6 below 150 mm, otherwise 48/32/16. Solid sections need four triangles per station; annuli need eight. A hollow return has inside normals and two annular ends, never a hole-filling cap. Contacts and geometry use the same rigid frame. Only the requested fidelity allocates transferable mesh arrays. Every material batch retains ordered, disjoint hit ranges.
5. The SDK independently checks bounds, partitions, orientations and budgets. Complexity is linear in analytic members plus emitted stations. Byte ceilings use six Float32 attributes per vertex and three conservative Uint32 indices per triangle; sealing selects Uint16 where possible. The default isolated viewer lease is 50,000 triangles, 8 MiB and 128 work units. The coarse deviation is bounded by the prepared diagonal, not presented as a measured nearest-surface error.

## Limits

Static structural members use conservative oriented boxes, with a fixed sixteen-sector annular approximation on solid bored parts. Fine decoration, soft strands and water are not solid barriers. Ground contracts use a 2 mm tolerance and equal shares of nominal mass times 9.81 m/s². These are inspection loads, not engineering certification. Datums neither reserve space nor authorize placement. Fracture is explicitly unavailable (`public-space:static-only`). Optical ownership comes from the submitted triangles, not collision proxies. Rendering a simplified or absent feature must not invent a screen hit. [Parent verification](../README.md#using-and-checking-the-pack) lists the local checks and limitations.

## Retained controls

The [registration](provider.ts) forwards an optional Models projection to
[buildGalleryFixture](../../../packages/asset-sdk/gallery-provider.ts). The worker
captures the checked assembly once. Owners omitted at a coarse level cannot
drive a ghost draw. [Inlay wiring](lighting.ts) selects only real luminous
slots and places at most two points outside their own emitters; fixed paint
and masonry receive ordinary scene lighting. No second provider call, baked
lighting, animated proxy, saved edit or World grant is implied.
