# Aircraft

[Vehicles](../README.md) · [Builder requirements](../AGENTS.md) · [SDK](../../../packages/asset-sdk/README.md)

The worker builds one editable civil airframe in right-handed metres. The origin lies on the ground below mid-length. Positive X runs across the span, positive Y points up and positive Z points through the nose. Wing stations measure unsigned distance from the centreline. Body stations increase aft. No gallery name is part of either coordinate system.

## Patch fabrication

[Patch writer](patches.ts) · [Substrates](surface.ts) · [Field constructors](fields.ts)

A fabrication callback receives an absolute component frame and emits only the requested tessellation. The first pass counts indices and vertices by finish, with no smooth patch sampling. The second emits indexed shared grids for continuous surfaces and independent corners for flat sheets. At a material boundary the same positions can be sampled by both patches. Deliberate creases need separate patches. Every emitted index belongs to a range addressed by stable part and finish. Mirrored patches keep their outward normals. An invalid zero-area triangle aborts fabrication with its owner path.

The memory lease covers three position and three normal floats per vertex plus 16-bit or 32-bit indices per finish. Repeated windows and blades extend the range list without multiplying draws. Verify reflected winding, deterministic sizing, cancellation and allocation rejection with `npx vitest run tests/unit/aircraft-patches.test.ts`. This kernel alone installs no catalog or preview.
