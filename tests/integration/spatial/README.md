# Reusable physical access probes

[Integration tests](../README.md) · [Physical provider contracts](../../../asset-packs/settlement/specialists/access/geometry/README.md)

[Access survey tests](access-survey.test.ts) run the same typed passage request against two actual finite materializers, independent of semantic names. The shared-terrain fixture compares a supported slab with a deck over an actual passive reach; a second generated terrain uses a dry ravine in a signed, translated cell. Counterexamples include forged wet extents, torn contact triangles, wrong material slots, unknown coverage, touching the underside without any water vertex inside the structure, a real hill within the span, unaccounted shoulders and aborts. The analytic affine-triangle test checks a strict, exact boundary at a clipped nonvertex.

Run `npm exec -- vitest run tests/integration/spatial/access-survey.test.ts` from the repository root with the locked dependencies. The probes certify local CPU geometry. [Crossing native tests](../crossing/README.md) separately exercise the pack deck's Havok behavior; neither suite proves arbitrary actor traversal or automatically solved world-wide routing.
