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
    {
      repeat: 3,
      cars: [
        { kind: "coach", overrides: { bodyPaint: 0xe0e6eb, length: 23 } },
        { kind: "sleeper", level: 1 },
      ],
    },
    { cars: [{ kind: "emu", reverse: true }] },
  ],
});
```

Car lengths are buffer-beam distances. Minimum free space excludes the coupler. The algorithm first reserves complete wheelsets inside each end, shortens nominal axle pitch and then wheel diameter if necessary, and raises the deck to leave 40 mm above the tyre envelope. The effective diameter has a lower limit of 430 mm. The caller can independently materialize any member of the solved chain, retaining both its world-relative pose and the next beam in its own axes. Check rejection, own-car settings and joins with `npx vitest run tests/unit/rail-formation.test.ts`.

## Fabrication and materials

[Section declarations](mesh.ts) register stable, part-relative names and defer drawing to the vehicles pack’s [shared panel writer](../fabrication/panels.ts). [Construction](construction.ts) converts these declarations into one root, one stock occurrence and child frames for independently yawed bogies. A part's dots encode parentage before the SDK checks each relative pose. The same part and paint determine both the durable slot and the index range. [Materials](materials.ts) separate physical substances from sRGB enamel, polished metal, fabric, mineral, wood, transmissive glazing and powered lens finishes. Weathering uses the workbench's metric shader and [numbers](digits.ts) are vector strokes, independent of fonts and external textures.

[Running gear](running-gear.ts) shares the solved axle spacing with the floor, its fitted battery cases and the brake reservoir. Tyre tangency is sampled explicitly on every tessellation. The small flange continues below Y=0 on the inside. A straddling guide shoe or magnetic pad replaces the corresponding rail support. [Connections](connections.ts) place sockets on both end beams. The preceding car owns the drawbar to the next socket and linearly interpolates both sides of the weather seal. [Batching](batch.ts) rebases indices and index ranges together, grouping compatible material properties. It measures the destination index width and rejects work above the workbench’s 64 MiB geometry ceiling before final allocation. It makes no promise about the platform's GPU memory.

The reference level retains fittings, suspension rings, lettering and small handrails. Medium removes detail and reduces curved samples. Far retains running surfaces and principal volumes, with reduced interior geometry. All levels reference one invariant set of contacts, couplings, entries and seats. Body and equipment boxes are conservative collision proxies. They do not replace optical triangles, provide a navigable physics interior or simulate dynamic suspension. Kinematic stock explicitly declines fracture. Use `npx vitest run tests/unit/rail-*.test.ts` to replay the control, join and placement checks. Initial Babylon inspection of the end views exposed suspended coupler sockets. A continuous beam now seats the buffers under the deck, and a centre plate joins each ordinary bogie to its floor.

## Registry and streaming

Import `planTrain` and [buildConsist](consist.ts) from `@scenurgy/vehicles-pack/trains`. Link the exact [manifest](catalog.ts) with [linkTrain](index.ts) or use the vehicles worker entry. This adds one independent namespace. Existing vehicle editions keep their original hashes.

```ts
// registry, scope, input and control belong to the requesting host.
// input carries the common frame, token, budget, seed, pins and dependency reads.
const op = registry.open("trains:Train", "trains:rollingStock", scope);
const params = {
  path: { kind: "path", vertices: [[3, 11], [3, -17], [10, -80]] },
  groups: [{ cars: [
    { kind: "shunter" },
    { kind: "hopper", level: 2 },
    { kind: "sleeper", reverse: true }
  ] }],
} as const;
for await (const outcome of buildConsist(op, { ...input, params }, control, car => car.index ? 1 : 0)) {
  if (outcome.kind !== "Witness") break; // caller discards the incomplete proposal
  const { car, prepared, built } = outcome.value;
  // Stage this car's buffers and construction under the same parent frame.
}
```

The [registry fixture](../../../tests/integration/assets/train.test.ts) supplies a working host and requests levels 0, 2, 1 above. To rebuild just one resident member, prepare the same request with `member: 1`, then build the desired level from that receipt. The [builder](builder.ts) seals one occurrence at a time. This keeps the canonical recipe, construction and cancellation boundary per car, even on a kilometre-long train. Discard a partial chain if a subsequent witness fails. Reuse a single common root when joining the results. Individual part IDs start at `train.car0`. Changes to a neighbour can invalidate the preceding drawbar. Keep the complete plan alongside the member index.

The [traction](../../../tests/unit/train-power.test.ts), [passenger](../../../tests/unit/train-passenger.test.ts) and [freight](../../../tests/unit/train-freight.test.ts) cases check physical details independently of the app. Sparse requests, ordered mixes such as a shunter moving a hopper and a reversed sleeper, and unfamiliar settings use the same stock dispatch. No route name or preset enters the solver. A repeated vertex, an impossible turn, an unknown role or an out-of-range member fails explicitly. The gallery and registry do not grant movement authority to the asset pack.
