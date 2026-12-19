# Phase I clone trooper construction

[Star Wars characters](../README.md) · [Native 61-joint palette](../../../characters/human/skeleton.ts) · [SDK skinned sections](../../../../packages/asset-sdk/skinned-mesh.ts)

This builder uses authored geometric sections, not a loaded character or a recovered triangle list. The local visual target is the 41st unit's Draa variant. No reference mesh, texture, UV, animation, or source weight is needed at runtime.

[rig.ts](rig.ts) positions the canonical humanoid joints in right-handed metres (+Y up, +X anatomical left, +Z forward). The nominal, fin-included stature is 1.82 m. [forms.ts](forms.ts) provides periodic lofts, inset edge returns and independent painted geometry ranges; the SDK material-batches them without erasing occurrences. Hard assemblies bind to one joint, while elastomer and fabric can take up to four blended channels. Distance tiers lower the radial density and omit small separately identified parts, never moving a joint.

Run `npx vitest run tests/unit/clone-phase-one.test.ts` from the repository root.
 
## Working Models card

Select **Star Wars → Characters → Clone Trooper · Phase I · Draa**. The gallery callback constructs the requested semantic sections from [helmet](helmet.ts), [body](torso.ts) and [limb](limbs.ts) lofts; [finish](finish.ts) creates washable pigment variation without background-dependent shadows. The eight finish streams share real [Scenurgy clips](../../../animations/clips.ts), not baked poses or a per-plate rig. This is a complete character card, not an inventory of independently wearable items and not a shooting simulation. Selecting Animate exposes shared locomotion and upper/lower-body actions. Camera locations are backed by actual surface hits.

The height control is 1.55–2.14 m; crest scales its rise by 0.84–1.17. Shell and unit paint are independent 24-bit sRGB colours. Wear ranges from 0 to 1, abrasion seed from 0 to 65535. Near/Mid/Far change construction detail; geometry quality changes circumferential sampling independently. Eco omits pigment maps; Standard/HD/Ultra generate 128/256/512-square tiles. Reproduce in Windows Chromium with the [Models capture](../../../../tools/provider-fixtures/clone-phase-one-capture.mjs).