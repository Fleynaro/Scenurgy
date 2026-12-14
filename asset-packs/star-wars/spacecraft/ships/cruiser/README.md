# Arclight cruiser

![Arclight cruiser · Fleet standard · Babylon HD, orbit](hd.jpg)

Use the open spine to check the difference between the almost black channel and its separate crimson lips. Switch between Studio and Day: the raised rails, not a painted stripe of shade, should define that edge.

[Reproduce this view and compare LOD costs](../../README.md#native-gallery-review).

[Star Wars pack](../../../README.md) · [Manifest](../../../worker-assets.ts) · [Provider link](../../../index.ts) · [Shared exterior adapter](../../shared/exterior.ts) · [Gallery examples](gallery.ts) · [SDK lifecycle](../../../../../packages/asset-sdk/README.md) · [Setting contract](../../../../../docs/adr/0002-setting-content-and-first-generator.md)

The Arclight is an original split-prow carrier with a recessed flight deck, a single raked command island and a variable bank of annular drives. The design is a repeatable class, with no unique character, named vessel, or imported geometry. It does not satisfy a request for a different ship class.

![Arclight in the Babylon model viewer](arclight.png)

## Try it

Run `npm ci` then `npm run dev`. Open `/models.html?model=star-wars%2Farclight-cruiser` or select **Model library → Star Wars → Arclight cruiser**. Try **Fleet standard** with the flight bay at 0%, 50% and 100% in the top view. **Deep survey** uses three engines and a taller island. **Docked refit** uses seven engines, a full opening and no running lights. Inspect the same preset in all three detail modes to compare geometry at fixed dimensions. The [review sheet](views.jpg) includes all six orthographic directions.

The [registered operation](builder.ts) is `star-wars:arclightCruiser`, producing `star-wars:Cruiser` in `star-wars:galaxy`. The trusted link constructs one stateless provider from the host-verified package digest. No dependencies on other packs, external model files, runtime renderer or World objects are needed. The host selects and places an instance. The builder solves the local exterior only.

## Flight inspection

Enable **Destructible** in Models. The raked bridge contains pressure equipment, the keel and island have bundled conduits, and the sponsons use cellular stock. These are procedural section finishes, not hidden models. The original [tower drawing](decks.ts) emits its mast boundaries to a [range-only counter](inspection.ts) on request. Each mast, its livery and its lens have local ownership without a second mesh. The mounting feet enter the tower lid: they are real external attachments, not the opposite wall of an empty tower.

The deck well remains open from the pan to the underside of the sliding doors. The gap between the bow prongs is real too. [Flight tests](../../../../../tests/integration/assets/arclight-fracture.test.ts) verify both openings, two overlapping contacts on the tower, and unchanged geometry and finish identities in the inspected and registered editions.

## Native assignments

Pass any subset of these inputs, for instance `{"length":835.5,"beam":115,"engineCount":4,"bayOpening":40}`. The [decoder](parameters.ts) and the gallery use shared domains. Unknown assignments, explicit null, invalid choices and out-of-range measurements fail with `InvalidRequirement`. The optional `design` pin must equal [the Arclight edition](identity.ts).

| Key | Allowed | Default | Effect |
| --- | --- | --- | --- |
| `length` | 600–1,500 m | 1,000 | Uniform drawing scale, measured from forward lights to aft rims. The gallery steps by 10 m. |
| `beam` | 80–120% | 100 | Transverse scale of the complete ship, including the drive bank and contact stock. Full width is 0.53 × length × beam / 100. |
| `bridgeHeight` | 80–120% | 100 | Stretches the island vertically about its mounting deck. |
| `bayOpening` | 0–100% | 80 | Slides two rigid leaves symmetrically over their tracks. Full width between leaves is 68 drawing metres. |
| `engineCount` | Integer 3–7 | 5 | Changes nozzle number, pitch and radius within a 308 m reference transom. |
| `livery` | crimson, cobalt, ochre, graphite | crimson | Changes the finish bound to the identification bands. |
| `panelDensity` | 0–100% | 75 | Threshold on seeded raised-panel sites. Distant geometry omits relief. |
| `runningLights` | Boolean | true | Toggles the bridge, navigation and approach lights. Drive cores stay illuminated. |

The gallery additionally exposes `seed` (1–99,999) and `lod` (near, mid, far). These become SDK request fields. Preparation derives a 32-bit detail key from the full World seed, feature path, provider version and purpose. Surface sites use independent addresses. A job retry cannot reroll the panel pattern. Changing paint or running lights cannot move a vertex. A sealed v1 recipe retains the complete assignment, variation key, catalog and dependency pins, construction and package address. The linked registry verifies the envelope again on rebuild.

## Construction and costs

In the right-handed drawing, +Y is up and +Z is forward. A reference metre becomes `length / 1000` metres before beam scaling. All seven parts share the asset-local datum. The measured bounds and compound contact proxies are described in [construction.ts](construction.ts).

1. [Wings](wings.ts) loft corresponding cross-sections between 14 stations. A port reflection reverses winding. Inset returns meet the adjacent shell directly. Staggered seams stay ordered because each joint moves by at most 0.325 of its cell. The two prongs remain separated forward of the deck.
2. [Decks](decks.ts) connect the flight well, covers, command tower, keel and docking collar. A common translation controls both door faces and their contact stock. The ventral port faces down at the centre of the docking pad with a 1 mm attachment tolerance. Its interface survives all levels.
3. [Drives](drives.ts) revolve the axial profile around each engine. The radius is capped at 39 drawing metres and 42.3% of the pitch, leaving space between adjacent rims. Ring resolution decreases from 32 to 16 to 10. The outermost rim always ends at the same station.
4. [Mesh emission](mesh.ts) counts each part and finish before allocating exact-size transferable buffers. A second, identical traversal writes hard faces with shared quad corners, inverse-transpose normal scaling and 16-bit indices. The owner takes the buffers. No per-cell Babylon meshes are created. [Materials](materials.ts) bind triplanar slots, opaque metal or lens responses and PBR inspection swatches. Far geometry combines related finishes before allocation while retaining all seven pick identities.

Measured from the gallery provider for **Fleet standard**, seed 1729, using the same parameters at all levels. The byte count covers positions, normals and indices.

| Level | Triangles | Vertices | Buffer bytes | Part/finish batches | Triangle ceiling |
| --- | ---: | ---: | ---: | ---: | ---: |
| Near | 26,640 | 53,608 | 1,446,432 | 54 | 48,000 |
| Medium | 10,416 | 21,068 | 568,128 | 51 | 15,000 |
| Far | 3,026 | 6,250 | 168,156 | 24 | 3,500 |

Cost scales linearly with the number of plated cells and engine profile segments. Only the requested level is built. Each level reserves 78 bytes per allowed triangle, the unshared worst case. Preparation requires the reference allowance. Building needs the selected allowance and 14 traversal work units. Insufficient budgets return `Unknown/BudgetExceeded`, other levels return `Unknown/Unsupported`. The worker checks cancellation around hashes and between bounded assemblies. The [registry](../../../../../packages/asset-runtime/registry.ts) owns operation spans and SDK validation.

This is an exterior with approximate kinematic box proxies, opaque viewing glass, no ground support and an explicit rigid fracture policy. The aperture is a generated pose. Interior traversal, door animation, propulsion simulation, docking actions, physical damage and measured handset frame rates are outside this provider's evidence.

## Verification

Run with the repository's pinned Node version and Chromium installed.

- `npm run test:builder -- --provider arclight` runs the [geometry oracles](../../../../../tests/integration/assets/arclight.test.ts) through the public registry. The 100 assignments include a 600 m wide-beam, seven-engine configuration and a 1,500 m narrow hull with sparse plating. Check the actual outlet count, indexed extents, ray depth, door proxies, dock plane, LOD budgets and retry determinism.
- `npx vitest run tests/integration/assets/arclight-catalog.test.ts tests/unit/pack-gallery.test.ts tests/unit/gallery-render.test.ts` exercises [setting and pin admission](../../../../../tests/integration/assets/arclight-catalog.test.ts), editor boundary assignments, buffer transfer and self-light.
- `npm run test:browser -- arclight.spec.ts` runs the [Playwright fixture](../../../../../tests/browser/arclight.spec.ts) in development and production. It opens the pack card, saves seven native views at Studio intensity 1 and exports two additional cobalt views at 1,500 m. The [sheet](views.jpg) is a diagnostic contact sheet of gallery exports. The larger perspective render uses the Night rig without grid. Local software Chromium needed its unavailable gamepad API disabled. These captures have no approved pixel baseline.
