# Browser tests

[Tests](../README.md) · [Client](../../apps/client/README.md)

### Chromium on minimal Linux hosts

Only when the native gamepad monitor is unavailable, set
`SCENURGY_NO_GAMEPADS=1` before running the browser tests. The
[render fixture](render-test.ts) installs the existing [no-gamepads page
hook](../../tools/provider-fixtures/no-gamepads.js) before a rendering
context navigates. It suppresses controller polling and controller
connection events, not WebGL, Havok, workers, keyboard or pointers.
Leave the flag unset for regular hardware and input checks. Worker-only
suites and tests requiring native input do not opt into this fixture.

[Outfit workbench](outfit.spec.ts) enters a clothing card, switches body, edits ancestry and dye, adds another piece, checks undo, restores a saved file and exercises the original canvas in motion and on a narrow viewport. Run `npm run test:browser -- outfit.spec.ts`.

[Asset Browser](model-library.spec.ts) checks deferred loading, card rotation, manual previews, draft and preset changes, part picking, settings files and return navigation in desktop and narrow layouts. Run `npm run test:browser -- model-library.spec.ts shell.spec.ts`. Compare against the reviewed [catalog](../../apps/client/gallery/README.md) and [workbench](../../apps/client/gallery/workbench.png).

[Species mixing](species.spec.ts) loads the [36 portraits](../../asset-packs/characters/species/portraits.jpg), edits two weights, changes to a suit with gloves, then verifies the walk phase and smile on a far mesh and checks the narrow viewport. Run `npm run test:browser -- species.spec.ts`. Inspect `species-picker.png` and `hybrid-smile.png` for both module delivery paths.

[Character playback](character.spec.ts) uses the installed human, a real gallery worker and its isolated Babylon viewer. The test counts outgoing build jobs, compares PNGs from paused native poses, checks all 52 sliders, edits the left eyelid independently and verifies separate resets. A single explicit near-to-mid rebuild carries the walk phase, smile and jaw settings into the new topology. A phone-sized viewport checks that the face stays visible while scrolling to the last channel. Run `npm run test:browser -- character.spec.ts` and inspect the front, portrait and mobile captures in each profile.

[Commercial](commercial.spec.ts) exports the six camera positions of Helix Exchange at three detail levels, decodes the 36-preset sheet and opens Lantern Arcade at storey two. The inspector must reflect the occupied cut and return to a closed shell after disabling interiors. Compare with the [exterior and section captures](../../asset-packs/buildings/commercial/README.md#babylon-inspection).

[Industrial buildings](industrial.spec.ts) captures all seven cameras at each level, tests preset selection, material isolation, a storey cut and a prompt edit with undo and invalid input. Run `npm run test:browser -- industrial.spec.ts`. Compare the attached PNGs with the [reviewed views](../../asset-packs/buildings/industrial/verification.md) and [floor cuts](../../asset-packs/buildings/industrial/sections.jpg).

[Apartments](apartment.spec.ts) switches three LODs, captures four elevations and a perspective, selects a decoded preset tile, isolates a material and opens a floor plan with editable rooms and lift. Run `npm run test:browser -- apartment.spec.ts`. Compare the attached frames against the [visual review](../../asset-packs/buildings/apartments/README.md#visual-review-and-reproduction).

[Residential house](house.spec.ts) opens the Buildings → Houses card and checks the Alpine lodge at seed 41017. It verifies the installed provider, decreasing triangle counts and the presence of rooms and stairs only in the detailed interior. It disables and restores the near interior, then exposes the ground floor. Run `npm run test:browser -- house.spec.ts`. Compare the four elevations and perspective in `near-*.png`, `mid-*.png` and `far-*.png` under each Chromium profile’s `test-results/browser/house-*/` directory. Compare `near-top.png` with `cutaway-top.png` to check the four-room layout. Inspect the stair and openings in `cutaway-perspective.png`. A second test opens a legacy bookmark and verifies old favorites and saved settings. The [independent geometry tests](../unit/house-interior.test.ts) measure supported travel and clearance.

[Arclight cruiser](arclight.spec.ts) opens the Star Wars pack's gallery model and exports the Fleet standard hull from all six orthographic directions and in perspective. It stretches the cobalt Deep survey variant to 1,500 m with the hull slider, checks the measured geometry in Inspect and verifies that switching from mid to far detail reduces triangles at the same length. Run `npm run test:browser -- arclight.spec.ts`. Each Chromium profile writes seven `fleet-*.png` views and two `survey-1500m-*-perspective.png` comparisons under `test-results/browser/arclight-*/`.

The **Venator-class Star Destroyer** test opens the gallery card, checks the selected provider and measures the 1,137 m hull. Each Chromium profile exports the **Republic fleet** preset in perspective and from six orthographic directions as `republic-*.png`. The test then regenerates the low-density **Scarlet hull** and cobalt **Open hangar** presets and checks the reduction in triangles at far detail. Run `npm run test:browser -- venator.spec.ts`. [Venator browser fixture](venator.spec.ts)

The **Invisible Hand** test opens the flagship card, checks the linked Providence provider and measures the 1,088 m hull. Each Chromium profile exports seven `separatist-*.png` views, the half-open **Blockade stripes** port profile and the closed **Graphite patrol** perspective. Run `npm run test:browser -- invisible-hand.spec.ts`. [Invisible Hand browser fixture](invisible-hand.spec.ts) · [Shared native camera exports](ship-gallery.ts)

The [Millennium Falcon test](millennium-falcon.spec.ts) measures the 34.75 m YT-1300, checks the linked freighter provider and saves seven `classic-*.png` views. It then checks the two sensor profiles and their angles, verifies that the new presets change the image and measures the triangle reduction at far detail. Compare `blue-perspective.png` and `graphite-back.png` with the corresponding standard views. Run `npm run test:browser -- millennium-falcon.spec.ts`.

The [Death Star fixture](death-star.spec.ts) opens the station card and exports seven views each of the complete and unfinished hull, two raised-dish profiles and a combined configuration at three detail levels. Run `npm run test:browser -- death-star.spec.ts`.

The **Republic Gunship LAAT/i** fixture opens the catalog card, measures the 17.69 m transport and exports the standard open troop bay in perspective and all six elevations. It then captures the closed cobalt patrol in profile and the podless ochre medevac in perspective, switches that same medevac to far detail and checks its 16.8 m length and reduced triangle count. Run `npm run test:browser -- laat.spec.ts`. [Gunship browser fixture](laat.spec.ts)

The [Munificent frigate fixture](munificent.spec.ts) measures the standard 825 m ship and exports seven `separatist-*.png` views. Compare `banking-perspective.png` and `graphite-perspective.png` for the span and marking changes, then check the dimmed drives in `graphite-back.png`. The `custom-near-*.png`, `custom-mid-*.png` and `custom-far-*.png` sets repeat all seven views with seed 2603 on a 630 m picket at maximum wing span and fin height. Check the tip profiles, central openings and engine spacing across the same view at each level. Run `npm run test:browser -- munificent.spec.ts` for both Chromium profiles.

The [Imperial Star Destroyer fixture](star-destroyer.spec.ts) captures the 1,600 m **Imperial fleet** hull in perspective and from six orthographic directions. Compare `fleet-bottom.png` with `sealed-bottom.png` to see the closed hangar, and `fleet-back.png` with `silent-back.png` to inspect the unlit stern. The test restores the fleet controls before capturing the mid and far perspective views and checking that each level uses fewer triangles. Run `npm run test:browser -- star-destroyer.spec.ts`.

[Foundation test](foundation.spec.ts) runs real Chromium against the Vite server and captures the canvas after explicit readiness, then requests resource disposal. Run npx playwright install chromium and npm run test:browser. Review the resulting PNG; no golden has been accepted. This desktop reference does not substitute for a physical mobile device.

The browser fixture additionally checks real round-trip transferable ownership, actual Havok sphere/floor contact height against the analytic radius, and attaches a positive/negative echo report plus on-demand performance counters. These are a small reference workload, not an optimized world benchmark.

The foundation fixture checks that the actual Chromium worker survives completion of the startup job and exits when the client releases its resources.

The opt-in logical probe performs a real finite solve against detached World facts in both Chromium profiles. Equality selects the second eligible site. A conflicting equality and distinctness request refutes, and a tampered canonical hash fails without replacing the worker. The probe checks the returned worker span, one-worker ownership and explicit cleanup. Run `npm run test:browser -- --grep "one real compute worker"`.

The static asset probe in [foundation.spec.ts](foundation.spec.ts) checks the public generation path through that same single worker. It publishes a real four-contact chair and queries the entity at revision one. The separate raised candidate has no floor contact and cannot change the observed revision. The browser recovers the accepted prefixes, then captures the rebuilt and placed chair under five cameras. A triangle pick checks where the World translation actually puts the seat. Run `npm run test:browser -- --grep "publishes a supported asset"` to exercise the real dev and production worker and viewport paths.

[Chair review](chair.spec.ts) captures two editable Spindle dining chair examples and exercises real seat hits, independently transferred geometry levels and explicit worker release.

The front-view pick asserts the seat slot, finish, semantic type, parent chain, sitting port and an asset-local intersection. An empty corner must miss. Repeating the upholstered probe at the cheaper LOD checks identity against different triangle buffers.

[Table review](table.spec.ts) does the same on the Extension dining table, with tabletop hit attribution preserved across detail levels.


Both the dev server and built production preview are exercised with one Chromium worker at a time. `npm run test:browser` builds before launching both servers. This explicitly catches WASM delivery differences. The software WebGL profile is not a mobile GPU result.

[Shell tests](shell.spec.ts) check keyboard focus, appearance persistence, responsive width, disabled unavailable actions, cold renderer isolation, and the standalone Studio preview. They save desktop/mobile-emulated/Studio screenshots, not physical-device evidence. Echo and performance reports now have explicit JSON filenames for the replay CLI.

The browser evidence JSON includes exact source revision, dependency-lock digest, fixture seed, profile, Node/browser versions and observed results. Reproduce in a matching clean checkout with npm run test:reproduce -- --report PATH. CI separately replays the independent positive and injected-negative oracle reports after both browser profiles.

[Vegetation worker vectors](vegetation.spec.ts) run the public nature kernel and Web Crypto inside a real Chromium module worker. The dev server supplies the [test entry](vegetation-vector.worker.ts); the production profile bundles the same entry separately, without shipping a test endpoint in the client. No game scene, renderer, tree mesh or physical-device behavior is measured. Run `npm run test:browser -- --grep "independent vegetation draw vectors"`.

For the tree review, run the Chromium reference case from a fresh checkout as well as a warm dev server. The fixed review camera is imported from outside Vite's client HTML graph, so [the optimizer inputs](../../vite.config.ts) include its exact Babylon entry point. Discovering it halfway through the first render can invalidate split shader modules while the hidden trees are compiling; a warm-cache run alone missed that regression. Keep the original 12-second readiness deadline and actual instanced WebGL draw/pick assertions in both profiles.

[Checkpoint slot schedules](checkpoint-slot.spec.ts) run the [real root-archive adapter](../../apps/client/world/root-checkpoint-store.ts) in separate Chromium tabs using [the fixture module](checkpoint-slot.worker.ts). Both profiles exercise an actual shared IndexedDB, a receipt-only race at equal World revision, exact restored prefixes, rollback after successful put requests and the stale A→B→A case. The injected abort is not a physical disk failure or proof of live journal fencing. Run `npm run test:browser -- --grep "checkpoint slots"`.

[Subtractive terrain inspection](terrain-portal.spec.ts) uses the [production surface renderer](../../apps/client/rendering/static-surfaces/README.md) in an [isolated venue](terrain-portal-review.ts) to directly view the nature pack's actual terrain aperture, probe the internal roof/end wall, and capture seven site/orthographic views. This pack-level check is not a streaming acceptance gate.

The [static optical batch proof](optical-worker.spec.ts) invokes the real shared module worker with two translucent panes and a shifted opaque square. Compare the independent attenuation/distance oracles, CPU reference parity, cold coverage, stale returned tick, eviction, cancellation and teardown in both module profiles. Run `npm run test:browser -- --grep "static optical batches"`.

The passage walk test watches the live movement sample on each animation frame while W is held. It checks the saved eye is between 6 and 7 m along the reference passage and compares the restored yaw, pitch and centre. Slower assertion polling previously allowed several extra metres of travel before release, occasionally filling a portrait capture with the blind wall. The central image contrast threshold remains unchanged.

The [grounded input regression](walking-input.spec.ts) covers changing modifiers before releasing a movement key, cancelled touch gestures and loss of pointer capture. A tap contributes one step. Completing a held input cannot enqueue a trailing synthetic click.

[Modular truck](truck.spec.ts) opens the Vehicles workbench and checks that the full 48-tile atlas loads, a dormant tank profile survives replacing its body and a single-deck carrier hides the truss count. It then applies two containers at opposed joint angles, compares geometry sizes and exports seven camera views at each level. Run `npm run test:browser -- truck.spec.ts`. Inspect `jetty-<detail>-<camera>.png` in both profiles. The [truck review](../../asset-packs/vehicles/trucks/README.md) includes orthographic contact sheets for all 48 near-level silhouettes.

The [motorcycle browser check](motorcycle.spec.ts) converts a passenger outfit to electric, verifies dormant controls, and exports 21 indexed worker views. Run `npx playwright test tests/browser/motorcycle.spec.ts --project=chromium-reference` and compare the [three detail rows](../../asset-packs/vehicles/motorcycles/levels.jpg).

The [bus browser check](bus.spec.ts) opens the worker-backed selector, checks the 48-image sheet, removes and restores a section, changes the trailing bend and exports 21 PNGs of the resulting three-section vehicle. Compare the seven angles across all levels with `npm run test:browser -- bus.spec.ts`.

The [rail editor](train.spec.ts) opens the [Modular train gallery](../../asset-packs/vehicles/trains/README.md), loads a rendered preset sheet, checks tank-specific visibility, rebuilds at a different detail and inspects a 64-unit train. Run `npm run build` followed by `npx playwright test tests/browser/train.spec.ts` for both delivery paths.

The [aircraft workbench](aircraft.spec.ts) loads [48 aircraft previews](../../asset-packs/vehicles/aircraft/thumbnails.jpg), switches through the final cell, preserves a dormant tail setting and edits canard incidence and flap deflection. Run `npm run test:browser -- aircraft.spec.ts`. The [comparison sheet](../../asset-packs/vehicles/aircraft/levels.jpg) uses seven angles at each of the three levels.

The [Motion editor test](motion.spec.ts) opens the public Asset Browser shortcut, seeks an event, composes movements with repeated IDs, edits a style layer, undoes a change and reimports a downloaded request. A second test checks exact solved values and canvas pixels after an out-of-order seek to a two-person contact. A third imports an independent gaze study, isolates a body chain, drags its projected target, checks undo and diagnostics, and verifies overlay removal on leaving the tab. Run `npm run build` then `npm run test:browser -- motion.spec.ts` for both module delivery paths. See [editor controls](../../apps/client/gallery/motion/README.md).

[Mature mixed woodland](tree-grove.spec.ts) installs the
[shared nine-tile fixture](../integration/nature/tree-grove-fixture.ts)
in an isolated [WebGL review](tree-grove-scene.ts). Compare the attached
tree-line, understory and overview PNGs and the `grove.json` native draw
counts, including shadow work. Use `npm exec -- playwright test tests/browser/tree-grove.spec.ts --project=chromium-reference`.
The five mature stocks include an unnamed, blended parameter vector and a
bare snag. These are not measurements from a physical phone.

[Indoor Gallery](indoor-gallery.spec.ts) changes an actual kettle preset and loads
furniture through the ordinary model-browser entry. The [catalog integration
check](../integration/assets/indoor-catalog.test.ts) verifies discovery and an
actual build for all 150 objects, and checks the generated images in every
item folder.

## Vector world generator

[The production route](vector-editor.spec.ts) starts at **New world** on
Home. It checks reversible polygon, line and object authoring, JSON round
trip, narrow controls, native Worker-to-Babylon rendering, stale frame
protection, and signed flight transitions with one and nine active pages.
Run `npx playwright test tests/browser/vector-editor.spec.ts --project chromium-production`.

The [shell checks](shell.spec.ts) additionally exercise the only world
authoring action with scripting disabled. The dedicated
[Asset Browser prompt](model-prompt.spec.ts) exercises model parameter
patches without generating or saving a world.

[Six modern worlds](urban-worlds.spec.ts) exercises the Example selector,
native workers, a JSON round trip, camera controls and real keyboard
movement. Run the [opt-in matrix](../../docs/URBAN_WORLDS_EDITOR_QA.md)
for uncropped comparisons and the corresponding page budgets.

[Timber Merchant Town](timber-town.spec.ts) is also opt-in via
`SCENURGY_URBAN_QA=1`. It verifies two real editor starts, one through
JSON export and re-import, and a deliberately incompatible replacement
for the well. Switching to global context before generating checks that
the failure reselects the originating feature, not just the last edit.

The opt-in `rural-town.spec.ts` checks a fresh editable croft-hamlet scene through the production worker, including signed start, HD, Horizon, an exported map and two seeds. It is a renderer check, not a walking simulation.

[City RPG](city-rpg.spec.ts) uses the normal City menu, keyboard and scene.
It requires independent post-publication counters for two hits, glass loss
and the equipped state. The replay captures a sight view and the resulting
opening after the second reload. No injected projectile or timing sleep is used.

The third City shot turns the actual view to an adjacent pier and checks
that a second loaded span is released. The expected count is specific to
the stock, bearing distances and daylight fixture. The solver contains no
seed, bay index or camera checks.
