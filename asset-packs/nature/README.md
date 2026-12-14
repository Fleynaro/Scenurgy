# Nature pack

[First-party packs](../README.md) · [Stage 1 terrain requirements](../../docs/STAGE_1_WORLD_GENERATOR_PLAN.md#relief-watersheds-and-surface-composition)

The [terrain kernel](terrain/README.md) implements reusable seeded base relief in a named surface frame. It has no World writer, renderer or network access. The terrain kernel does not edit a shared World or register a complete nature provider.

[Coarse hydrology](hydrology/README.md) reads a finite window of the pinned relief and routes to declared edge outlets. It neither edits the terrain nor proves physical water flow. [Surveyed straight reaches](hydrology/README.md#surveyed-straight-river-reaches) additionally verify a passive water strip, both shorelines and a dry lateral collar against actual indexed terrain; the resulting closed footprint can protect transport and settlement assignments.


The [vegetation distribution kernel](vegetation/README.md) proposes bounded, owned sites from explicit final ground and density reads, independently of mesh LOD. It does not instantiate trees.

The [coarse evergreen](builders/tree/README.md) supplies bounded trunk and crown geometry for accepted decorative sites.

[Subtractive rock volumes and terrain openings](volumetric/README.md) share a single bounded exterior/interior material boundary, independently welded contact mesh and measured cardinal passage. This is a physical capability, not a cave preset or global terrain modifier.

## Model gallery

[Local terrain for model previews](gallery/README.md)

[Relief tiles](terrain/gallery.ts), [evergreens](builders/tree/gallery.ts), [subtractive rock](volumetric/gallery.ts), [lake surfaces](hydrology/gallery-lake.ts), [river reaches](hydrology/gallery-river.ts) and [vegetation distribution](vegetation/gallery.ts) use their respective pack builders. Water examples display the same indexed bank supplied to the solver. Scatter examples instantiate the tree prototype at the accepted sites. The tree prototype has one authored level of detail. The [gallery entry point](gallery.ts) keeps these examples local to the viewer.

[Registration](manifest.ts) exposes lazy contributions to the [installed pack registry](../../packages/generation/planning/README.md). [Specialists](specialists/README.md) translate admitted obligations and independently check evidence. [Builders](builders/README.md) own physical outputs. [Inspection](inspection.ts) exposes declarations for a verified edition.

[Signed landscapes](landscape/README.md) extend a relief source with an analytic watershed, continuous climate and an optional immutable legacy footprint. They are independent of camera position and asset residency.

[Branching trees](builders/tree/growth/README.md) add 56 mixable numeric
controls, 22 starting shapes, five mesh tiers and synthetic bark/foliage
coverage. Use the separate tree Gallery entry for authoring, or opt into
`?trees=branching` for a fresh expanded terrain flight.

[Editable understory](builders/understory/README.md) adds independent numeric
ground stock with four mesh tiers, one instancable draw per stock/level and
visual preset sheets. The original landscape stock and its pins are unchanged.
