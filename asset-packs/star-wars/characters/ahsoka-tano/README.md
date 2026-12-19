# Ahsoka Tano

[Star Wars characters](../README.md) · [SDK](../../../../packages/asset-sdk/README.md) · [Motion](../../../animations/README.md)

[Bind landmarks](rig.ts) use the active Scenurgy 61-joint hierarchy. One call to `bind` fills a fresh SDK draft and requests the ordinary animation library for that stature. Design coordinates are right-handed millimetres, +X anatomical left, +Y up, +Z forward. Scaling to 1.50–1.95 m is uniform about sole level. The nominal 1.71 m excludes the pointed montrals. The four roll nodes per side remain leaves. Fingers use three articulated links. Smoothstep weights meet at zero derivative along each chain.

Run `npm exec vitest run tests/unit/ahsoka-tano.test.ts` from the repository root to compare ordering and parents against the active character pack, check every millimetre of the joint transitions, and verify exact clip identity. Only the test constructs a reference Ara draft. No source geometry, skin, textures or external skeleton are required.
