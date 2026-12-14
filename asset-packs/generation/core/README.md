# Vector generation core

[Generation pack](../README.md) · [Editor and worker path](../../../apps/client/generation/README.md)

The core validates and canonicalizes the complete authored map before building
any assets. [Admission](admission.ts) rejects unsupported fields and ambiguous
IDs. [Preparation](prepare.ts) indexes authored geometry, resolves local context,
and derives deterministic regional features for each signed page. It does not
expand a route or whole region into all of its rendered pages.

[Required placements](placements.ts) resolve explicit quantity and position
obligations against native footprints. [Page assembly](page.ts) prepares the
terrain surface and joins indexed exterior or interior parts, returning dependencies
and attributable diagnostics. The client, not the pack, owns the worker pool,
transfer leases and presentation. Seed, canonical source and coordinates, not
request order or editor example names, determine generated content.
