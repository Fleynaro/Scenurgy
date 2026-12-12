# Rail vehicles

[Vehicles](../README.md) · [Spatial layout](../../../docs/SPATIAL_LAYOUT_PLAN.md) · [Construction contract](../../../packages/asset-sdk/README.md)

This directory owns the rail asset algorithms. It has no authority over traffic, route choice or World writes. All positions are right-handed metres, +X across, +Y up at rail level, +Z toward the local cab. The first path vertex is at the leading end of the consist. A reversed unit rotates through π about Y. The train remains in its caller's frame.

[Track fitting](track.ts) consumes the engine’s planar path shape. It solves the fixed distance between truck pivots as a chord, aligns trucks to axle-span secants and reserves the inside corners before seating the following vehicle. Additional pivots can slide laterally within the frame allowance. It rejects repeated vertices, insufficient length, extreme articulation and self-intersection of the occupied rectangles. No terrain following, vertical curves or dynamic force solver are implied. Use a local frame within 10 km and at most 4096 samples. Bisection and clearance iterations have fixed caps. The final crossing test is quadratic in cars, limited to 64.

Run `npx vitest run tests/unit/rail-track.test.ts` for signed frame, reversal, curve clearance and failure cases. This is a pack-local geometry operation, independent of a particular World scenario, preset or renderer.

## Authoring

[The control schema](parameters.ts) is the source of truth for units, selector IDs and numeric domains. Each group defines its defaults, allowed grid, display labels and dependent visibility. The inspector expands role predicates across the head, ordered repeated A/B/C block, tail and implicit tender. Sparse API values are validated against exactly the same controls. Hidden values remain in the assignment so that changing stock and changing back preserves the design. A disabled role never causes a new car to be built.

The three sets of stock controls belong to [traction](power/README.md), [passenger services](passenger/README.md) and [freight](freight/README.md). The gallery edits one positional exception. The programmatic layout accepts multiple independent exceptions.

### Placement and overrides

[planTrain](formation.ts) resolves an ordered set of up to 64 members in the common frame. A leading engine can request a tender. A block of up to three editor roles can repeat, followed by a reversed cab or any other tail. For complete control use an explicit sequence.

```ts
const cars = planTrain({
  alignment: "serpentine",
  groups: [
    { cars: [{ kind: "electric" }] },
    { repeat: 3, cars: [
      { kind: "coach", overrides: { bodyPaint: 0xe0e6eb, length: 23 } },
      { kind: "sleeper", level: 1 }
    ] },
    { cars: [{ kind: "emu", reverse: true }] }
  ]
});
```

Car lengths are buffer-beam distances. Minimum free space excludes the coupler. The algorithm first reserves complete wheelsets inside each end, shortens nominal axle pitch and then wheel diameter if necessary, and raises the deck to leave 40 mm above the tyre envelope. The effective diameter has a lower limit of 430 mm. The caller can independently materialize any member of the solved chain, retaining both its world-relative pose and the next beam in its own axes. Check rejection, own-car settings and joins with `npx vitest run tests/unit/rail-formation.test.ts`.
