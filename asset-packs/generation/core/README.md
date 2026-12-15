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

### Historical land

The [era survey](era.ts) follows the winning **area** under an occupied
footprint, not the last feature at its centre. A point cannot rezone a
protected street. A genuinely nested district can. Thin overlaps and holes
are tested before clipping; edge contact alone consumes no land. Exact
requirements retain the authored source, and indivisible incompatible rail
lines are refused before page publication. The extra boundary index is absent
in worlds without medieval regions.

The optional context key `tradition` follows ordinary scope and priority rules.
Only `timber-merchant` is currently admitted; it has no power to change era.
An omitted value inherits. An unknown name is an input error, not a silent
fallback to another architectural style.
