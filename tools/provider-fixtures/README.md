# Provider fixture commands

[Engineering tools](../README.md) · [Provider testing contract](../../docs/TESTING_PLAN.md#4-mandatory-provider-test-manifest) · [Independent geometry oracles](../../docs/TESTING_PLAN.md#5-geometry-and-semantic-correctness-oracles)

Use the pinned Node version with `npm ci`. This test-side harness runs existing production providers through their public registry; it is not a second builder, a scene dispatcher, a release decision, or an asset generator for the client.

## Headless geometry

    npm run test:builder -- --list
    npm run test:builder -- --provider chair
    npm run test:builder -- --provider table --case compact
    npm run test:builder -- --case chair/cold-readback
    npm run test:builder -- --provider arclight
    npm run test:builder -- --provider venator
    npm run test:builder -- --provider invisible-hand
    npm run test:builder -- --provider millennium-falcon
    npm run test:builder -- --provider death-star
    npm run test:builder -- --provider laat
    npm run test:builder -- --provider munificent
    npm run test:builder -- --provider star-destroyer
    npm run test:builder -- --provider modern-car
    npm run test:builder -- --provider civil-aircraft
    npm run test:builder -- --provider motorcycle
    npm run test:builder -- --provider modular-truck
    npm run test:builder -- --provider human
    npm run test:builder -- --provider species
    npm run test:builder -- --provider house
    npm run test:builder -- --provider apartment
    npm run test:builder -- --provider industrial
    npm run test:builder

Without a selector all **registered** cases run, not all engine tests. The [typed catalog](catalog.ts) identifies each by provider/case, stable seed(s), English oracle description and exact test file/title. These are handle names for reproducible tests, not spatial or semantic rules. `--list` does not start a worker. Unknown, ambiguous, duplicate or conflicting selectors never fall back to the full suite. The starter set includes:

| Case                                           | Observations on real output                                                                                                                                                                     |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `chair/windsor`, `chair/country-ash` | Measure the three actual mesh deliveries, seat top and four visible contacts. |
| `chair/cold-readback` | Restore the exact independent recipe and refuse explicit null fields. |
| `table/banquet`, `table/compact` | Read both real leaves, compare the envelope and check clear under-table space. |
| `table/thin-long-boundary` | Compare explicit size and thickness endpoints and independently refused budgets. |

The [chair oracles](../../tests/integration/assets/chair.test.ts) and [table oracles](../../tests/integration/assets/table.test.ts) remain their canonical implementations and already belong to the full integration suite. Keep both their tests and the selectors together when renaming a title. Do not count a second invocation of the same cases as additional release coverage.

The [CLI](builder.mjs) calls the [headless runner](builder.ts) once, with specific files, escaped exact titles, one Vitest worker, 15-second oracle timeouts, two minutes overall and a 4 MiB output cap. No fixture name is a command, regex or filesystem path from the user. The result binds each executed verdict to its public case ID and prints the replay command, full Git revision, npm lock digest, Node version and clean/dirty state. Use the reported clean commit and `npm ci` to reproduce; a dirty-tree result is local feedback, not an exact-candidate attestation. A renamed test, zero/skipped cases, an unexpected executed test, invalid reporter output or child failure exits nonzero.

Run `npm run test:fixture-tools` for the [selection/accounting controls](builder.test.mjs). The local output is not the reviewed assertion manifest, an external authorization, a visual baseline, a physical-device result or a provider matrix for every installed pack. No core runtime or World state participates in this fixture selection.

The [Arclight cruiser](../../tests/integration/assets/arclight.test.ts) registers four headless cases. Select one with `npm run test:builder -- --case arclight/hull-matrix`, or run all four with `--provider arclight`.

The Venator contributes four more cases. `venator/silhouette` measures the hull and towers, `venator/hangar` probes the opening between the doors, `venator/construction` exercises the LODs and resource limits, and `venator/variations` changes the seed and exterior controls. Run one with `npm run test:builder -- --case venator/hangar`. [Venator geometry oracles](../../tests/integration/assets/venator.test.ts)

The Invisible Hand contributes `invisible-hand/silhouette`, `invisible-hand/hangar`, `invisible-hand/construction` and `invisible-hand/variations`. The hangar case probes the opening through both flanks as the shutters retract. Run it with `npm run test:builder -- --case invisible-hand/hangar`. [Providence geometry oracles](../../tests/integration/assets/invisible-hand.test.ts)

The [Millennium Falcon fixtures](../../tests/integration/assets/millennium-falcon.test.ts) use `millennium-falcon/silhouette`, `millennium-falcon/machinery`, `millennium-falcon/construction` and `millennium-falcon/variations`. Run `npm run test:builder -- --case millennium-falcon/variations` for the three seeds. The [browser fixture](../../tests/browser/millennium-falcon.spec.ts) captures the editable freighter separately from the headless runner.

Run `npm run test:builder -- --provider death-star` for [the station probes](../../tests/integration/assets/death-star.test.ts). The five cases cover scale, progressive construction, dish travel, assignment admission and deterministic replay.

The Republic Gunship LAAT/i contributes eight cases. `laat/silhouette` measures the visible canopies, dorsal nacelles, wing slope and flank pods. `laat/troop-bay` compares rays through the rendered doors with their declared colliders at three openings. Four matrix cases each measure 25 assignments, one case per livery (`laat/matrix-crimson`, `laat/matrix-cobalt`, `laat/matrix-ochre`, `laat/matrix-graphite`). `laat/controls` covers cold replay, paint, lighting and a rotated boarding deck. `laat/admission` checks invalid requests, canceled work and the independent resource limits. [LAAT/i geometry probes](../../tests/integration/assets/laat.test.ts)

The [Munificent checks](../../tests/integration/assets/munificent.test.ts) register `munificent/silhouette`, `munificent/machinery`, `munificent/construction` and `munificent/variations`. Select `npm run test:builder -- --case munificent/machinery` to distinguish the frigate from the freighter. Both have a machinery case, so an unqualified selector is ambiguous. Use the [browser fixture](../../tests/browser/munificent.spec.ts) to inspect each preset and a custom hull at three detail levels.

The [Imperial Star Destroyer probes](../../tests/integration/assets/star-destroyer.test.ts) measure the wedge at three detail levels (`star-destroyer/hull`), compare the ventral doors with collision geometry (`star-destroyer/hangar`) and locate the bridge and seven engines (`star-destroyer/bridge`). The two remaining cases check recipe restoration and lighting (`star-destroyer/replay`) and enforce resource limits and cancellation (`star-destroyer/admission`). Use `npm run test:builder -- --case star-destroyer/hangar` to select the ventral bay independently of the Venator's dorsal bay.

| Case                   | Measurements                                                                                                                                                                                     |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `arclight/flight-bay`  | Slice the split prow and the flight bay covers. A dorsal ray hits the closed lid or the deeper, exposed bay as the covers move. Repeat at near, mid and far LOD.                                 |
| `arclight/hull-matrix` | Check 100 independent assignments against indexed metre extents and separate drive outlets. Both extremes run at all three levels. The other 98 rows rotate levels and include off-grid lengths. |
| `arclight/controls`    | Compare geometry bytes across retries and seeds, four livery bindings, navigation lighting, panel triangles, beam ratios and bridge height.                                                      |
| `arclight/admission`   | Exercise invalid inputs, a foreign design, unsupported LOD, cancellation and independently exhausted budgets in preparation and build.                                                           |

The [road vehicle tests](../../tests/integration/assets/automobile.test.ts) register `modern-car/catalog`, `modern-car/contacts`, `modern-car/replay` and `modern-car/admission`. The `modern-car/showroom-even` and `modern-car/showroom-odd` cases build alternating authored presets. An independent matrix runs 25 assignments per seed (17, 79, 193 and 421), partitioned by the same zero-based parity. For example, `npm run test:builder -- --case modern-car/matrix-79-odd` includes the short supercar with a wheel arch near the rear panel joint. Select `modern-car/windows` for the [glazing seam test](../../tests/integration/assets/automobile-cabin.test.ts) and `modern-car/wheels` or `modern-car/rims` for the [wheel and brake probes](../../tests/integration/assets/automobile-wheels.test.ts).

Run `npm run test:builder -- --case house/openings` to inspect the [residential provider](../../tests/integration/assets/house.test.ts). The seed 1729 fixture casts opposing rays through indexed window geometry, checks the nearest frame and door, tests independent solid occupancy near the threshold and measures actual buffer sizes at three levels. Closing the entrance must stop both sight and physical probes. Registry and cold-replay checks run separately with the integration file.

Run `npm run test:builder -- --case apartment/openings` to inspect the [apartment entrances and glazing](../../tests/integration/assets/apartment-openings.test.ts). Seed 6521 generates an L-shaped block with two entrances facing perpendicular streets. The [fixture](../../tests/integration/assets/apartment-fixture.ts) installs a pinned Buildings catalog in a fresh district. The test compares required clearances with physical boxes and first triangle hits, checks the floor behind each door, reads glass and frame ownership from both sides of the façade and measures all three geometry levels. Removing the interior must close both entrances. Use a qualified case ID because houses and apartments share the local case name.

Run `npm run test:builder -- --provider industrial` for the five [industrial building cases](../../tests/integration/assets/industrial.test.ts). The [district fixture](../../tests/integration/assets/industrial-fixture.ts) uses the installed Buildings catalog at seed 9197. `industrial/replay` compares cold worker geometry at each level and changes the seed to 9198. `industrial/editions` checks the published Buildings 1.0 through 1.2 digests and reopens their original providers. `industrial/admission` checks rejection and resource limits. The [physical and optical probes](../../tests/integration/assets/industrial-openings.test.ts) cover closed loading bays and missing panes in `industrial/loading`, then the elevated transfer and both shaft openings in `industrial/bridge`.

The [species fixtures](../../tests/integration/assets/species.test.ts) register `species/hybrid-outfit` for clothed first-hit rays and `species/full-growth` for simultaneous trait extremes, LOD budgets and integrity checks.

The [human fixture](../../tests/integration/assets/human.test.ts) registers `human/rig-lods`. The rehearsal setting exercises an independently chosen build, contact and indexed surface evidence, passive recipe restoration, skeleton identity and nonzero facial deltas on all three levels.

Run `npm run test:builder -- --provider modular-train` for all six [railway cases](../../asset-packs/vehicles/trains/README.md). The [registry and geometry tests](../../tests/integration/assets/train.test.ts) cover wheel contacts, cancellation, mixed car residency, all stock types and 174 endpoint levels. The [optical case](../../tests/integration/assets/train-optics.test.ts) traces two identical coaches through glass. The [gallery case](../../tests/integration/assets/train-gallery.test.ts) rebuilds every preset including the 64-unit transfer. Use `--case modular-train/glazing` for the focused ray check.

## Production Chromium capture for review

    npx playwright install chromium
    npm run test:visual
    npm run test:visual -- --provider chair

The [visual entry](visual.mjs) reuses the selected provider's headless geometry oracles, then builds a fresh isolated Vite site and runs each existing [chair](../../tests/browser/chair.spec.ts) / [table](../../tests/browser/table.spec.ts) Studio test **once** on the [production Chromium settings](../../playwright.config.ts). The [capture profile](visual.config.ts) uses one worker on a separate loopback port (4287); a busy port fails rather than attaching to another candidate. Test discovery is closed to those two files, snapshots cannot be updated, and a diagnostic project name, skipped attempt or retry does not qualify. Each current browser fixture covers its two families together, so the visual command accepts provider selection, not a misleading single-variant selector.

The [artifact reader](visual.ts) checks the exact camera and far-LOD originals. A second, passive [contact-sheet renderer](contact-sheet.ts) decodes the actual PNG bytes, rejects uniform or malformed images, and labels a raster sheet for inspection. Open the generated `index.html` or `contact-sheet.png` under the **new** `test-results/visual/capture-*` directory printed by that invocation. Individual full-size images, semantic picks, browser reports, source/lock metadata, a hashed manifest of the freshly built site and per-image SHA-256 are retained there; never use a previous directory to fill in missing evidence.

**Exit 2 means review required:** the requested images were captured, not approved. **Exit 1 means failure:** a builder/renderer/observation was missing or a check failed. There is no exit-zero visual release verdict, accepted baseline store, pixel diff against an approved original, or acceptance switch yet. Separate authorized review must establish curated baselines and compare candidate/profile-matched originals before any release visual sign-off. Never use screenshots from a browser with local diagnostic workarounds as official-profile evidence. Generated run directories are ignored and can be removed by the developer when no longer needed.

Run `npm run test:fixture-tools` to verify the selectors and evidence collectors separately.
Foundation CI runs these safeguards without capturing or accepting new visual baselines.

The [civil aircraft fixtures](../../tests/integration/assets/aircraft.test.ts) exercise detached worker replay, actual first-hit optics, open exits, retracted contacts and admission failures. Run `npm run test:builder -- --case civil-aircraft/optics` to trace the glazing, power plants and tyres in isolation.

The four [truck fixtures](../../tests/integration/assets/truck.test.ts) bring the registered test count above the former 64-entry CLI ceiling. Both catalog selection and dispatch now admit up to 128 unique cases. This is a test-runner limit. It does not change a provider's runtime lease or allow unregistered tests.

Use `npm run test:builder -- --provider passenger-bus` for the [bus construction fixture](../../tests/integration/assets/bus.test.ts) and [entry, roof and window hit probes](../../tests/integration/assets/bus-openings.test.ts). The signed pivot case also checks tyre contacts, exact LOD owners and repeatable buffers.

The [bus egress probes](../../tests/integration/assets/bus-egress.test.ts) expose `passenger-bus/exit` for the release window and `passenger-bus/leaves` for folded leaves and telescoping plug doors.

Run `npm run test:builder -- --case passenger-bus/capacity` for [detached replay and inventory limits](../../tests/integration/assets/bus.test.ts) on a three-section vehicle with two passenger decks.

Run `npm run test:builder -- --provider commercial` for the [commercial storefront probe](../../tests/integration/assets/commercial.test.ts). The worker restores the exterior, street openings and atrium from the pinned building recipe and tests the same shot against a closed entrance.

## Catalog review captures

The [batch CLI](asset-review.mjs) discovers the same builders and wearables
as Models, builds their real display packets with the normal SDK and
captures native Babylon frames. It is shared across asset packs. No
separate scene code is necessary for a new object.

    node tools/provider-fixtures/asset-review.mjs /tmp/catalog-review --list
    node tools/provider-fixtures/asset-review.mjs /tmp/furniture-review --pack furniture 0 12
    node tools/provider-fixtures/asset-review.mjs /tmp/review-result review-plan.json
    node --test tools/provider-fixtures/asset-review-plan.test.mjs

Enumeration exports the currently installed card/preset catalog. Pack mode
takes a stable sorted slice by offset and count (1–256 frames). Use a new
output directory. A review plan contains `version: 1` and `frames`; each
frame gives `pack`, `model` and a single JPEG or PNG basename `file`. Optional
values: zero-based `preset`, admitted editor `values`, seven-number
`camera` (eye XYZ, target XYZ, vertical FOV radians), `quality`
(material: `eco`, `standard`, `hd` or `ultra`), `geometryQuality` (`eco`, `standard`,
`high` or `ultra`, only on supported standalone cards) and `context` (boolean).
To compare geometry, keep camera, material tier and `values.lod` fixed. Do
not place `geometryQuality` in `values`: it is not a recipe edit. With no camera
override, use the common Models framing. Context changes rendering, not
the asset's collision or source recipe. Set `SCENURGY_REVIEW_SCOPED=1` for
pack or plan runs on a memory-constrained host: only the requested gallery
packs and the wardrobe body dependency are bundled. Scoped results are not
an all-catalog inventory; use unrestricted `--list` for the denominator.
Use `SCENURGY_REVIEW_WIDTH=1280` for a native 1280×720 reproduction. The
default is 1536×864; widths are bounded to 640–2048 and divisible by 16.

The report distinguishes actual captured frames needing human review from
failures. It records revision, dirty state, measured asset buffers,
camera, renderer and frame hash. A `progress.jsonl` journal retains each
completed frame if the host or browser fails before the final report.
A successful capture is not visual approval or a performance benchmark. Use lossless PNG for 1:1 inspection. HD is reported only by a renderer
that supports the tier. Inspect the native frames and keep representative
approved views in the relevant README. Use the gamepad diagnostic shim on
minimal Linux only; no external resources or URLs are fetched.

## Venator review views

The [local in-memory capture command](venator-render.mjs) takes a fresh JPEG path,
the exact Gallery card ID, and a zero-based preset index. It optionally accepts
seven camera numbers: eye XYZ, target XYZ, and vertical FOV in radians. It checks
that Babylon actually painted and held the requested camera.

    node tools/provider-fixtures/venator-render.mjs /tmp/new-belly.jpg venator 0 -650 -650 670 0 -30 25 0.67

These frames are native browser review captures, not release or device benchmarks.

## Human motion

Run `npm run motion:storyboards` to open a temporary Vite server and render every [score](../../asset-packs/animations/catalog/README.md) with the [real Babylon capture path](storyboards.mjs). The default queue is serial. Individual IDs can follow `--`. See [capture options and camera names](../../asset-packs/animations/previews/README.md). Install Playwright Chromium first.

Run `npm run motion:benchmark` to sample [CPU costs](motion-benchmark.mjs) for compilation, independent seeks and visible batches against the current palette. This command writes no fixtures.

Append `-- --sweep` to `npm run motion:benchmark` for an additional deterministic continuity and stance pass at 60 Hz. See [scope and measured timings](../../asset-packs/animations/README.md#playback-cost-and-reproducibility).

After `npm run build`, run `npx playwright test motion.spec.ts` to check the editor, reversible poses and the actual painted light at the edge of a two-person shot. On minimal Linux images affected by the Chromium gamepad probe, `SCENURGY_NO_GAMEPADS=1` opts these tests and the storyboard runner into the same [input shim](no-gamepads.js). It runs only on the Playwright page. Other peripherals, Babylon, the worker and the application build are unchanged.

## Interior inspection

For a regional family with a gallery module and an `interior` toggle, start `npm run dev -- --port 5186 --strictPort`. Run `node --experimental-strip-types tools/provider-fixtures/interior-views.mjs russia khrushchyovka 0`. The [capture](interior-views.mjs) loads the first native card in that folder, installs the requested preset at all three LODs, waits for HD shaders, and records the four sides, perspective and installed camera locations. PNGs and a contact sheet go to the ignored `test-results/interiors` tree. Only promote individually inspected images. The fixture measures core streams and draws, with no mobile or gameplay claims.

Pass `--resident` after the preset number to inspect a Buildings occupied
projection with its real doorstep camera. For example, run
`node --experimental-strip-types tools/provider-fixtures/interior-views.mjs buildings houses 0 --resident`
against the development server on port 5186. This invokes the same native
survey as explicit vector occupancy, with the selected gallery dimensions.
The separate vector tests check actual resolver admission and contacts.

For vector-only providers, pass `--pins` to [interior views](interior-views.mjs).
A numbered entry in the provider's [fixture list](../../asset-packs/buildings/masonry-town/interior-views.json)
contains a sparse native request and interior camera stations. The Playwright
page calls the ordinary vector resolver at all three tiers. A rejected plot
fails the run. The same viewer and contact sheet are used for Models cards.
