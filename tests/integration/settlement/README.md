# River site, cottage and parcels integration tests

[Integration suite map](../README.md)

Ground survey, frontage, paving, geometry readback and atomic river/named-cottage proofs. The two-bank crossing has a separate folder; it is not required to validate the cottage.

**Representative test:** [semantic-river-site.test.ts](semantic-river-site.test.ts). Run the group from the repository root with `npm exec vitest run tests/integration/settlement`.

[Access policy checks](access-policy.test.ts) run the settlement pack’s declarative rules through the shared logical session. They do not use a river, a named recipe, or a physical builder as a shortcut for evidence.

[Building frontage controls](building-frontage-policy.test.ts) distinguish a parcel's
assigned building and a building's assigned entrance from independently measured support
and geometry. A coastal lodge and an inland workshop run the same policy/lock.

[Painted placement](painted-placement.test.ts) uses one admitted scalar predicate and two
different frames/roles with real geometric alternatives: moving paint changes the chosen
pose, while a hard footprint requirement overrides a conflicting preference.

[Detail frontier](detail-frontier.test.ts) passes actual checked paving, cottage and terrain opening geometry through the public residency handoff. A rejected width holds the exterior support. A verified shared boundary moves the owned resource lease; native actor traversal is a separate physics test.
