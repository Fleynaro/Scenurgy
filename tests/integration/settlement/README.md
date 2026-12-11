# River site, cottage and parcels integration tests

[Integration suite map](../README.md)

Ground survey, frontage, paving, geometry readback and atomic river/named-cottage proofs. The two-bank crossing has a separate folder; it is not required to validate the cottage.

**Representative test:** [semantic-river-site.test.ts](semantic-river-site.test.ts). Run the group from the repository root with `npm exec vitest run tests/integration/settlement`.

[Access policy checks](access-policy.test.ts) run the settlement pack’s declarative rules through the shared logical session. They do not use a river, a named recipe, or a physical builder as a shortcut for evidence.

[Building frontage controls](building-frontage-policy.test.ts) distinguish a parcel's
assigned building and a building's assigned entrance from independently measured support
and geometry. A coastal lodge and an inland workshop run the same policy/lock.
