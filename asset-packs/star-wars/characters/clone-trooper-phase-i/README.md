# Phase I clone trooper construction

[Star Wars characters](../README.md) · [Native 61-joint palette](../../../characters/human/skeleton.ts) · [SDK skinned sections](../../../../packages/asset-sdk/skinned-mesh.ts)

This builder uses authored geometric sections, not a loaded character or a recovered triangle list. The local visual target is the 41st unit's Draa variant. No reference mesh, texture, UV, animation, or source weight is needed at runtime.

[rig.ts](rig.ts) positions the canonical humanoid joints in right-handed metres (+Y up, +X anatomical left, +Z forward). The nominal, fin-included stature is 1.82 m. [forms.ts](forms.ts) provides periodic lofts, inset edge returns and independent painted geometry ranges; the SDK material-batches them without erasing occurrences. Hard assemblies bind to one joint, while elastomer and fabric can take up to four blended channels. Distance tiers lower the radial density and omit small separately identified parts, never moving a joint.

Run `npx vitest run tests/unit/clone-phase-one.test.ts` from the repository root.
