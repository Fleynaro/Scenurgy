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
  path: {
    kind: "path",
    vertices: [
      [3, 11],
      [3, -17],
      [10, -80],
    ],
  },
  groups: [
    {
      cars: [{ kind: "shunter" }, { kind: "hopper", level: 2 }, { kind: "sleeper", reverse: true }],
    },
  ],
} as const;
for await (const outcome of buildConsist(op, { ...input, params }, control, (car) =>
  car.index ? 1 : 0,
)) {
  if (outcome.kind !== "Witness") break; // caller discards the incomplete proposal
  const { car, prepared, built } = outcome.value;
  // Stage this car's buffers and construction under the same parent frame.
}
```

The [registry fixture](../../../tests/integration/assets/train.test.ts) supplies a working host and requests levels 0, 2, 1 above. To rebuild just one resident member, prepare the same request with `member: 1`, then build the desired level from that receipt. The [builder](builder.ts) seals one occurrence at a time. This keeps the canonical recipe, construction and cancellation boundary per car, even on a kilometre-long train. Discard a partial chain if a subsequent witness fails. Reuse a single common root when joining the results. Individual part IDs start at `train.car0`. Changes to a neighbour can invalidate the preceding drawbar. Keep the complete plan alongside the member index.

The [traction](../../../tests/unit/train-power.test.ts), [passenger](../../../tests/unit/train-passenger.test.ts) and [freight](../../../tests/unit/train-freight.test.ts) cases check physical details independently of the app. Sparse requests, ordered mixes such as a shunter moving a hopper and a reversed sleeper, and unfamiliar settings use the same stock dispatch. No route name or preset enters the solver. A repeated vertex, an impossible turn, an unknown role or an out-of-range member fails explicitly. The gallery and registry do not grant movement authority to the asset pack.

## Model library

Run `npm run dev` and open [Vehicles → Modular train](http://localhost:5173/models.html?model=vehicles%2Fmodular-train). Choose **Browse 48 presets**, make edits and press **Regenerate**. Automatic rebuilding starts disabled for this builder. **Inspect** reports the level distribution, semantic counts, merged draws, CPU geometry and reused cars. There are 285 design controls in the [schema](parameters.ts) plus three preview controls for seed, level and near range. Controls for absent stock are hidden. Change **Leading stock** or add a block member to expose another family's settings.

[![All 48 review renders in the model library's row order](thumbnails.jpg)](thumbnails.jpg)

[Presets](presets.ts) are ordinary editable assignments covering 29 stock types. The [gallery entry](gallery.ts) uses one 1,800 × 1,440 atlas in six columns. Each tile comes from the actual [Babylon viewer](../../../apps/client/gallery/rendering/index.ts) at 700 × 420, with seed 173 and the preset's detail range. Long examples show the lead section at closer range so a kilometre of train does not shrink into a line. Select the preset to inspect the complete formation. See [traction](power/review.jpg), [exterior](passenger/review-exterior.jpg), [cab and interior](passenger/review-levels.jpg) and [freight](freight/review.jpg) for additional angles and LOD comparisons.

The three supplied photographs informed the electric locomotive, high-speed cab and urban tram. The module guides record their additional research. Compare [urban metro ends](https://www.mobility.siemens.com/global/en/portfolio/rolling-stock/metros.html), [Tokyo straddle-beam stock](https://www.hitachirail.com/products-and-solutions/rolling-stock/monorail-solutions/tokyo-monorail/), [JR Central's SCMaglev programme](https://global.jr-central.co.jp/en/company/ir/capital-investment/_pdf/key_measures_and_capital_investment_2026.pdf#page=6) and the [Union Pacific freight guide](https://www.up.com/content/dam/upcom/migration/uprr/customers/documents/ms-nativedocuments/pdf-tr-rail-car-infographic.pdf) for further examples of body and running gear proportions. These models use original geometry, lettering and colours. No manufacturer dimensions or operations are certified.

### Long formations

[The preview assembler](showroom.ts) keeps the first N cars at the requested level, reduces the next N by one and uses far thereafter. Per-car pins win. It reuses geometry for equivalent straight-track occurrences within this job only. Numbered surfaces, cargo variation, different joinery, curve yaw or a different finish must never silently copy the wrong detail. Each repeated car gets its own translated positions and remapped hit ranges. The renderer receives merged buffers. The current gallery SDK exposes no train instance stream.

| Editable preset     | Near / mid / far | Reused | Material batches | Triangles | CPU streams |
| ------------------- | ---------------- | -----: | ---------------: | --------: | ----------: |
| Continental freight | 2 / 2 / 60       |     57 |               21 |    94,440 |    5.34 MiB |
| Desert pipeline     | 2 / 2 / 34       |     33 |               20 |    74,034 |    4.27 MiB |

The first case includes two locomotives and 62 wagons, with 512 rail contacts and 1,336 collision proxies. Counts come from the [48-case worker input test](../../../tests/integration/assets/train-gallery.test.ts). It hashes actual position streams, checks the long train's material count, addresses every member through its triangle ranges and transfers the buffers to a fresh owner. The initial Node 24.24 measurement used one process with Vite module loading, collection before each build and all 48 cases. The largest resident set was 283,952 KiB. The first 64-car build took 4.0 s in that run. CPU stream size excludes temporary arrays, range labels, scene resources and the GPU. The batches measure submitted meshes, not hardware draw events. No phone frame-rate data was collected. Very long all-near designs can exhaust the preview lease. Reduce **Cars at selected detail** or stream individual cars.

Run `npx vitest run tests/integration/assets/train-gallery.test.ts` from the repository root. For a real UI pass run `npm run build` then `npx playwright test tests/browser/train.spec.ts`. The [browser case](../../../tests/browser/train.spec.ts) checks atlas loading, role visibility, switching detail and opening the 64-unit preview in the inspector.

### Independent visibility checks

The [optical oracle](../../../tests/integration/assets/train-optics.test.ts) casts across the actual indexed triangles of two repeated 12 m coaches. It checks the individual owning window at 63% transmission, then proceeds inwards to the first occupied seat or opposite pane. A nearby ray through the post and another through the opaque lower waist distinguish removed geometry from a renamed owner. The [registry cases](../../../tests/integration/assets/train.test.ts) also exercise 58 combinations at the two simultaneous numeric and equipment endpoints across all three levels. Formation count and shape have separate failure cases. A correct surface binding is necessary for Semantic Vision. It does not by itself model observer knowledge or visibility at a particular screen resolution.

Run `npm run test:builder -- --provider modular-train` to execute the [six registered cases](../../../tools/provider-fixtures/README.md) together. The standalone geometry cases use paint phase zero, the registry uses World seed 1729 and the preview fleet uses seed 173. The local software-WebGL UI run disabled gamepad input in the test harness because the container Chromium process exited during input initialization. The app and shipped browser test retain normal input handling.

### Articulation review

[![Market loop on a 60 m bend, with the first connection seen from above and below](articulation.jpg)](articulation.jpg)

**Market loop** uses three 11 / 10 / 10 m modules and a reversed tail. The four captures use the existing Babylon viewer, near detail, seed 173, the perspective and top cameras and two 940 × 560 detail views centred on the first joint. The bottom pair look at (1.05, 2.25, −11.24) and (1.05, 1.00, −11.24) m at distances 7.6 and 6.7 m. The complete model uses 25 material groups and 38,796 triangles.

A centre-to-centre rectangular bridge leaves a wedge beside the sill when the end planes turn. Each threshold now sets two of the four deck corners independently. A lip runs under each rubber fold to cover the little triangular gaps visible from below. [The corner test](../../../tests/unit/rail-formation.test.ts) measures every corner to 10 μm in both directions, at unequal floor heights, across all three representations. [Visibility checks](../../../tests/unit/rail-controls.test.ts) cover skipped roles and adjacency at the repeat boundary. An automatic gangway requires two consecutive passenger units. An explicit open, folded or articulated connection remains an independent authoring choice.

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Modular train · Ural 302**

![Modular train, Ural 302, rendered in the asset inspector](../previews/hd/modular-train.jpg)

### Live rolling stock

Each ordinary rail car gets one full-turn `train.carN/drive/roll` channel. The retained axle rods, wheels, flanges and brake discs follow their own bogie axes; springs, bearing boxes, shoes, body and doors do not spin. [Vehicle drive](../fabrication/drive.ts) resolves one signed distance through each fitted diameter and honors reversed cars. The rail path and body placement themselves are not advanced. Steam drivers with constrained coupling rods, monorails and magnetic suspension do not acquire conventional bogie controls. [Tests](../../../tests/integration/assets/train-wheelsets.test.ts) exercise straight repeats and reversed mixed-radius cars on curves.
