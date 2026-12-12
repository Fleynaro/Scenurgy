# Rail vehicles

[Vehicles](../README.md) · [Spatial layout](../../../docs/SPATIAL_LAYOUT_PLAN.md) · [Construction contract](../../../packages/asset-sdk/README.md)

This directory owns the rail asset algorithms. It has no authority over traffic, route choice or World writes. All positions are right-handed metres, +X across, +Y up at rail level, +Z toward the local cab. The first path vertex is at the leading end of the consist. A reversed unit rotates through π about Y. The train remains in its caller's frame.

[Track fitting](track.ts) consumes the engine’s planar path shape. It solves the fixed distance between truck pivots as a chord, aligns trucks to axle-span secants and reserves the inside corners before seating the following vehicle. Additional pivots can slide laterally within the frame allowance. It rejects repeated vertices, insufficient length, extreme articulation and self-intersection of the occupied rectangles. No terrain following, vertical curves or dynamic force solver are implied. Use a local frame within 10 km and at most 4096 samples. Bisection and clearance iterations have fixed caps. The final crossing test is quadratic in cars, limited to 64.

Run `npx vitest run tests/unit/rail-track.test.ts` for signed frame, reversal, curve clearance and failure cases. This is a pack-local geometry operation, independent of a particular World scenario, preset or renderer.
