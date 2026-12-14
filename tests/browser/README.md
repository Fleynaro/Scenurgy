# Browser tests

[Tests](../README.md) · [Client](../../apps/client/README.md)

[Flight damage](gallery-destruction.spec.ts) uses the [shared Models
fixture](gallery-damage-fixture.ts) to inspect real worker-backed assets.
The Alpine lodge must change on contact without any whole-building drift.
Check the frozen `house-cut` and compare `house-baseline` with `house-reset`
at identical HD settings. The bowl is a passive flight-only control; the
corridor is deliberately no longer one. Run
`npm run test:browser -- gallery-destruction.spec.ts --project chromium-reference`.

[The turning courts](site-turning-courts.spec.ts) opens the editable example
through the public menus and checks the restored World identity. It uses
ordinary W input on the actual ground controller. Read-only frame reports
count the step changes; no camera or actor is injected.

[Live survey amendment](site-amendment.spec.ts) changes a reviewed pin, applies the corrected request and checks the old and new rendered identities against their actual saved construction recipes. It then reopens both in a fresh page via **Continue**. Inspect `parcel-pair.png` for the retained building, new parcel and their connecting road. Run `npm run test:browser -- site-amendment.spec.ts`.

[Retained road grade](literal-grade-continue.spec.ts) saves a real independently verified grade v2 World through the local checkpoint API and opens it with ordinary **Continue**. It checks the rendered pavement and the literal road using ordinary viewport picking, no new authoring tool or walking, and complete refusal when an archived footing is shifted. Run `npm run test:browser -- literal-grade-continue.spec.ts --project chromium-reference`. The offline producer uses the development module server; there is no deployed test endpoint.

[Pinned native Route](native-connect-continue.spec.ts) publishes an opt-in v1 paved connection into an ordinary World journal, recovers it through **Continue**, picks both transitions and the native road, checks measured solid contact, and verifies unchanged archive and no writer or walking. Run `npm run test:browser -- native-connect-continue.spec.ts --project chromium-reference`; inspect `native-route-v1-cold.png`.

[Pinned wet bridge](native-bridge-continue.spec.ts) opens a real reviewed bridge in ordinary **Continue**. It picks the deck and both sloping approaches, compares the optical water with a miss in the independently extracted native terrain, and requires no walking, menu action, or changed save. Run `npm run test:browser -- native-bridge-continue.spec.ts --project chromium-reference`; inspect `native-wet-bridge-cold.png`.

[Portable bridge authoring](native-bridge-authoring.spec.ts) selects the pinned river survey in ordinary Composer, refuses a pier, re-reviews edited exact JSON, publishes once, checks the original saved checkpoint, then opens the replacement in read-only Continue. Run `npm run test:browser -- native-bridge-authoring.spec.ts --project chromium-reference`.

[Imported public-space band](roadside-authoring.spec.ts) uses the ordinary **Custom presets** file picker for the exact roadside survey and reviews a Director draft with a seating count and a hard sign type. Narrower bounds are refused; the accepted review shows both the original and explicit commands before applying. The saved lock and four native types remain exact in read-only **Continue**. Run `npm run test:browser -- roadside-authoring.spec.ts --project chromium-reference`. The artifacts show the review and the starting survey with the cold status, **not** a close-up of the distant fixtures. The [physical market checks](../integration/player/p20-verge-market.test.ts) cover both walkway directions, the gate and native near/far contacts.

[Outfit workbench](outfit.spec.ts) enters a clothing card, switches body, edits ancestry and dye, adds another piece, checks undo, restores a saved file and exercises the original canvas in motion and on a narrow viewport. Run `npm run test:browser -- outfit.spec.ts`.

[Asset Browser](model-library.spec.ts) checks deferred loading, card rotation, manual previews, draft and preset changes, part picking, settings files and return navigation in desktop and narrow layouts. Run `npm run test:browser -- model-library.spec.ts shell.spec.ts`. Compare against the reviewed [catalog](../../apps/client/gallery/library.png) and [workbench](../../apps/client/gallery/workbench.png).

[Flight surface response](gallery-surface-damage.spec.ts) opens the installed car and oak in Models, enables damage in safe flight and taps the fitted HD view. The status must identify the actual windshield or stem. A small glass edit must not detach a vehicle assembly; a broader cut must release tree sections without moving the rooted body. Reset must clear all counters and restore the exact initial PNG. Run `npm run test:browser -- gallery-surface-damage.spec.ts` and compare the `intact`, `contact`, `flight` and `reset` captures. The [provider checks](../integration/assets/vehicle-fracture.test.ts) and [tree checks](../integration/nature/tree-fracture.test.ts) cover more presets than these two UI cases.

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

[Free flight](free-flight.spec.ts) checks same-document navigation, cancellation, worker ownership, fullscreen and browser exit, windowed fallback, actual surface ownership and camera handoff. It also exercises a touch viewport. Run `npm run test:browser -- free-flight.spec.ts shell.spec.ts`. Inspect the menu, form, selected surfaces and touch captures at the configured scale. [Reviewed menu](../../apps/client/ui/menu.png) · [Reviewed selection](../../apps/client/player/flight-inspector.png).

[Large linked Composer reopen](site-large-linked-review.spec.ts) measures real normalized World admissions on the ordinary **Edit spatial sketch** action. A 43 × 43 authored survey with a retained metric parcel needs one original proof and one independent rejoined check; a palette edit retains exact parcel tokens. The `admission-work` attachment counts canonical digest calls and bytes; elapsed time is diagnostic. Actual World and cold geometry are checked separately in [the issued-review integration](../integration/player/site-issued-review.test.ts).

[Large Composer preview](site-large-preview.spec.ts) checks the actual 48 × 48 map with 14 overlapping authored regions, two courses and three populations. It counts real cell-label probes for palette and keyboard paint, restores the paint with Undo, verifies accessible cursor and overlap labels, then saves all 13 selected owners. `editor-work` contains handler measurements; the stable gate is the number of probes, not wall-clock time.

[Scoped Director defaults](director-scoped-defaults.spec.ts) checks the ordinary text review, deliberate Apply and saved exact gate pin in Standard. The bounds are existing prepared input; the local mock only proposes typed scopes. `scoped-default-review.png` shows the declared parent and hard exception. A duplicate scope must leave the prior archive unchanged.

[Independent region populations](site-regional-populations.spec.ts) draws two named polygons in ordinary Standard, applies one objects-per-hectare range to both, and proves one Undo removes both declarations. Instead of listing or pinning five trees, the form submits two groups. Actual generation creates and saves five owners. `separate-populations.png` shows the settled local survey; check [the geometry and density integration](../integration/player/regional-populations.test.ts) for per-region membership and the original intersection refusal.

[Exact parcel bounds](director-precise-volume.spec.ts) uses the ordinary Standard text review with a local scripted transport response, opens the linked spatial sketch, moves one house and saves the generated survey. A conflicting edit cannot change the saved checkpoint. See `linked-survey-volumes.png` for the read-only operands beside the editable map and `bounded-populations.png` for the settled local survey. Run the single `chromium-reference` case; full-scope geometry and feeder verification is in [the headless tests](../integration/player/director-precise-volume.test.ts).

[Signed Composer](site-signed.spec.ts) paints an ordinary street, authors and revises a district outside the survey, and checks the resulting Director scope and a real pick after moving the origin. [Opposite districts](site-district-flight.spec.ts) refuses a blocked approach without exposing either site. Opening one station admits both plans but only the occupied 5×5 window may publish the corresponding building. The tests exit, save, close all workers and reopen the same world in a fresh tab. Check `signed-inspection.png` against `signed-cold.png`, and `west.png`, `east.png`, `east-cold.png` for the surveyed bearings, owner and signed position. Run `npm run test:browser -- site-signed.spec.ts site-district-flight.spec.ts`. These are exterior contact and optical ownership checks, not a claim of traversable interiors or mobile performance.

[Raster coverage](site-coverage.spec.ts) draws only the provider's indexed
ground and water in an off-axis map projection. No canopy, fog, lighting,
depth competition, contact or occlusion can paint into the test. The central
308² pixels must lie inside the continuous survey. Any exposed samples must
meet oppositely directed, overlapping edges with unequal end cuts. Comparing
a CPU 4× coverage model at 1/16 px is diagnostic: hardware sample locations
vary, and no renderer is required to exhibit a crack. See `survey-coverage.json`.

On Linux Chromium/SwiftShader (2026-12-12), the three independently oriented
surveys (seeds 127/617/421; 2/3.25/1.5 m pitches) exposed 26/13/24 pixels.
All 63 coincided with split edges and the rounded CPU coverage count; the
continuous projection missed no corresponding sample. Separately, an 820 × 560
[required river flight](site-frontier.spec.ts) at seed 127, captured at dawn,
clear noon and storm noon, showed 18 isolated quarter-horizon candidates on
the retained ground and 50 to the west. Projecting the actual camera and
uploaded triangle pairs reproduced all 68 at 4×/1⁄16 px including one exact
right-edge tie, none before rounding. This isolates subpixel raster gaps,
not open physical terrain.

A second pass draws [bounded, owner-local subdivisions](../../apps/client/rendering/site/raster-edges.ts)
of the same planes. It requires zero exposed samples, without moving source
vertices or creating a fill surface. [Range and geometry checks](../integration/settlement/site-raster-edges.test.ts)
exercise 32 retained and signed blocks, including non-binary pitch and
far signed addresses. This isolates raster coverage, not contact physics or
a physical-phone measurement.

[Foundation test](foundation.spec.ts) runs real Chromium against the Vite server and captures the canvas after explicit readiness, then requests resource disposal. Run npx playwright install chromium and npm run test:browser. Review the resulting PNG; no golden has been accepted. This desktop reference does not substitute for a physical mobile device.

The browser fixture additionally checks real round-trip transferable ownership, actual Havok sphere/floor contact height against the analytic radius, and attaches a positive/negative echo report plus on-demand performance counters. These are a small reference workload, not an optimized world benchmark.

The foundation fixture checks that the actual Chromium worker survives completion of the startup job and exits when the client releases its resources.

The opt-in logical probe performs a real finite solve against detached World facts in both Chromium profiles. Equality selects the second eligible site. A conflicting equality and distinctness request refutes, and a tampered canonical hash fails without replacing the worker. The probe checks the returned worker span, one-worker ownership and explicit cleanup. Run `npm run test:browser -- --grep "one real compute worker"`.

The static asset probe in [foundation.spec.ts](foundation.spec.ts) checks the public generation path through that same single worker. It publishes a real four-contact chair and queries the entity at revision one. The separate raised candidate has no floor contact and cannot change the observed revision. The browser recovers the accepted prefixes, then captures the rebuilt and placed chair under five cameras. A triangle pick checks where the World translation actually puts the seat. Run `npm run test:browser -- --grep "publishes a supported asset"` to exercise the real dev and production worker and viewport paths.

[Chair review](chair.spec.ts) renders real worker-generated ladder/oak and upholstered/walnut assets from four orthographic sides and a perspective. It checks actual uploaded part, material and triangle counts, reopens the upholstered recipe at the far level, and verifies worker cleanup after each preview. `chair-report.json` records the version pins and capture filenames. Run `npm run test:browser -- --grep "Studio reviews the actual chair"` to regenerate the PNGs in both profiles. Inspect the contact and material appearance separately from pass/fail assertions.

The front-view pick asserts the seat slot, finish, semantic type, parent chain, sitting port and an asset-local intersection. An empty corner must miss. Repeating the upholstered probe at the cheaper LOD checks identity against different triangle buffers.

[Table review](table.spec.ts) captures two actual joinery families at four canonical sides and a perspective. The front hit resolves the tabletop's material, placement and load ports. The far variant keeps those contracts with 96 emitted triangles.

[Courier review](courier.spec.ts) captures both original Atlas liveries from four orthographic sides and a perspective. Both GPU and worker paths are exercised from the pinned GLB bytes. The coarse Rescue ship renders 540 triangles and retains the attributed hull slot. Run `npm run test:browser -- --grep "reviews the pinned original Atlas courier"`.

Both the dev server and built production preview are exercised with one Chromium worker at a time. `npm run test:browser` builds before launching both servers. This explicitly catches WASM delivery differences. The software WebGL profile is not a mobile GPU result.

[Shell tests](shell.spec.ts) check keyboard focus, appearance persistence, responsive width, disabled unavailable actions, cold renderer isolation, and the standalone Studio preview. They save desktop/mobile-emulated/Studio screenshots, not physical-device evidence. Echo and performance reports now have explicit JSON filenames for the replay CLI.

The browser evidence JSON includes exact source revision, dependency-lock digest, fixture seed, profile, Node/browser versions and observed results. Reproduce in a matching clean checkout with npm run test:reproduce -- --report PATH. CI separately replays the independent positive and injected-negative oracle reports after both browser profiles.

[Vegetation worker vectors](vegetation.spec.ts) run the public nature kernel and Web Crypto inside a real Chromium module worker. The dev server supplies the [test entry](vegetation-vector.worker.ts); the production profile bundles the same entry separately, without shipping a test endpoint in the client. No game scene, renderer, tree mesh or physical-device behavior is measured. Run `npm run test:browser -- --grep "independent vegetation draw vectors"`.

[Coarse tree review](tree-review.spec.ts) uses a test-only [WebGL scene](tree-review-scene.ts) with the public scatter and native client lease. It checks real WebGL2 instanced draw counts, picks an actual crown triangle and resolves its logical key, captures four orthographic sides plus perspective and grove views, then releases its leases. Run `npm run test:browser -- --grep "coarse evergreen"`; these are reviewed coarse visuals, not a mobile benchmark.

For the tree review, run the Chromium reference case from a fresh checkout as well as a warm dev server. The fixed review camera is imported from outside Vite's client HTML graph, so [the optimizer inputs](../../vite.config.ts) include its exact Babylon entry point. Discovering it halfway through the first render can invalidate split shader modules while the hidden trees are compiling; a warm-cache run alone missed that regression. Keep the original 12-second readiness deadline and actual instanced WebGL draw/pick assertions in both profiles.

[River house review](river-house-review.spec.ts) commits the five-role request for two different setbacks, recovers each World from its saved event/receipt prefix, and only then uploads [the actual site geometry](../../apps/client/rendering/previews/cottage.ts) in an [isolated venue](river-house-review-scene.ts). The near site is captured beside the water; the farther site adds four exact elevations, perspective and threshold close-up. Each screenshot shows real indexed geometry, not a generator mock. Native picks identify the jamb, lintel and interior floor, clear a small entrance-ray grid and compare the supported approach datum; they are not a character controller or Havok navigation proof. Every uploaded shell triangle and material binding is checked after [grouping 27 construction parts into four draws](../../apps/client/rendering/previews/cottage-batches.ts). The case checks teardown and optional telemetry exporter failures. Run `npm run test:browser -- --grep "cold river house"` and inspect the PNG/JSON attachments in both pinned Chromium profiles. These neutral PBR review swatches are not a release art fixture.

[Two-storey hall review](hall-review.spec.ts) generates the reference hall, actual stepped flight and exterior apron through one public request. A cold journal read supplies the only meshes uploaded to [Babylon](../../apps/client/hall/render.ts). Native triangle picks check 15 treads across three shoulder lines, the lower floor, the apron and the upper landing-to-deck seam. The test verifies each triangle, material and source ID survives draw batching. Its [fixed cameras](hall-review-cameras.ts) capture the four elevations, an exterior perspective, and the real interior from both floors. Only the explicitly diagnostic Section and WellPlan images use a shader cut; they never change the solid geometry, clearance or pick source. Run `npm run test:browser -- --grep "cold two-storey hall"` and inspect the PNGs and `cold-hall.json` in both browser projects. This fixture uses neutral review materials; it is not a character controller, mobile GPU benchmark or final art pass.

[Joined river crossing review](crossing-review.spec.ts) sends one public request for two streets, a bridge, land and water, then drops live generation state before [uploading the cold result](../../apps/client/crossing/render.ts). Four unchanged-scene views capture the full site, both joins from 1.55 m eye height, and the underside above the passive river. [Actual native triangle probes](crossing-review-picks.ts) check all five position/normal/index/material streams, 27 first contacts across the route, open and sheltered water, its bed, and both banks. Only the explicitly bridge-filtered probes inspect the **buried** masonry abutments; the screenshots do not pretend those faces are visible through earth. Inspect the attached PNGs and `cold-crossing.json` from both profiles with `npm run test:browser -- --grep "one cold World.Generate crossing"`. This bounded fixture uses neutral inspection materials; it is neither final art nor a driving simulation.

[Checkpoint slot schedules](checkpoint-slot.spec.ts) run the [real root-archive adapter](../../apps/client/world/root-checkpoint-store.ts) in separate Chromium tabs using [the fixture module](checkpoint-slot.worker.ts). Both profiles exercise an actual shared IndexedDB, a receipt-only race at equal World revision, exact restored prefixes, rollback after successful put requests and the stale A→B→A case. The injected abort is not a physical disk failure or proof of live journal fencing. Run `npm run test:browser -- --grep "checkpoint slots"`.

[Stopped composition recovery](site-recovery.spec.ts) keeps an earlier world in the player slot, asks for a pinned light while forbidding all lights, and observes the admitted attempt before planning refuses it. Replaying the retired address with the count fixed still fails. Only changing the count on the freshly issued draft succeeds. Read-only IndexedDB checks compare the prior save, the replacement pointer, terminal receipt, one geometry-producing batch and one light creation independently. A new page must render the fork without adding a second receipt. Run `npm run test:browser -- --grep "stopped composition"`.

The [retained site worker](site-appendix.worker.ts) drives six authorized commands under one catalog. It reopens the saved slot through a separate store and timeline. The 48 by 48 survey, one original owner, five cumulative restrictions and the inherited final receipt must all survive a real IndexedDB write and read. Both browser profiles use the regular archive budget.

[Subtractive terrain inspection](terrain-portal.spec.ts) uses the [production surface renderer](../../apps/client/rendering/static-surfaces/README.md) in an [isolated venue](terrain-portal-review.ts) to directly view the nature pack's actual terrain aperture, probe the internal roof/end wall, and capture seven site/orthographic views. This pack-level check is not a cold World.Generate or streaming acceptance gate.

The [player world test](player-world.spec.ts) also starts a non-default terrain passage from **New world**, rejects a protected-column cut, closes the page and uses the real menu's **Continue** action. It checks the saved World ID, new continuation timeline, recipe and geometry witness. Both opened viewports must produce a nonblank screenshot independently of their DOM status. Run `npm run test:browser -- --grep "player opens a terrain passage"` to obtain fresh and restored captures in each Chromium profile. The test also uses keyboard input to move under the roof, saves and cold-restores the actual grounded centre, then holds a native touch button until the capsule reaches its independently measured rear wall. The interior screenshot supplements the orbital inspection. The complete underground labyrinth and physical mobile performance remain separate gates.

[Explicit sight demand](sight-demand.spec.ts) uses a different X-directed 3 × 4 m opening in Terrain passage. Its [passive counters](sight-counters.ts) require at least five distinct display epochs with real indexed viewport submissions at each barrier. Opening, orbit drag and grounded walking must create no optical snapshot or rays. A requested forward glance must reach the rear wall with the authorized slot; looking back out sees three floor samples and six coverage gaps, not a claim about the sky. Cancelling a warm request while returning to orbit must not submit another batch. This is a desktop correctness check, not an FPS, room-scale or general recognition result. Run `npm run test:browser -- --grep "terrain passage runs optical work"`.

[Fresh world prompts](world-prompt.spec.ts) exercise automatic type selection, the editable composer sketch, Director follow-up, cancellation and real generation after approval. [Model prompts](model-prompt.spec.ts) verify the rendered dimensions, single-step undo, heavy builds, narrow controls and stale requests. Run `npm run test:browser -- world-prompt.spec.ts model-prompt.spec.ts`. These suites intercept the local translation route and exercise the normal rendering and generation paths.

[Player interpretation](player-translation.spec.ts) enters text in the ordinary player menu, inspects the proposed additions and source phrases, then creates a World through the existing generation gateway. Scripted host responses cover a missing translator, focused clarification, explicit discard, late replies, seed changes and handoff to the exact-JSON editor. The captured review panel is a desktop UI sample, not a model-quality evaluation.

[Furniture layout](furnishing.spec.ts) generates a table with four assigned seats, one reversed and differently finished. Inspect the perspective and all four elevations, the nearest surface pick and the narrow viewport after closing the page and reopening the same bindings. Both Chromium projects run the real planner and render jobs on one persistent worker. Run `npm run test:browser -- --grep "scoped furniture"`.

[Portable custom presets](player-presets.spec.ts) captures a real JSON download, opens it in a separate player document that starts on a different capability, rejects file-based authority fields without changing the draft, and launches the freshly rebound World. The fixture inspects original numeric tokens, distinct command/root identities and the admitted World seed.

[Editing named connections](graph-editor.spec.ts) enters two interior junctions through Standard's structured controls, checks the linked map, downloads and reopens the preset, then corrects a rejected cycle without changing the last valid bytes. The [dialog capture](../../apps/client/player/site-editor/README.md#name-the-rooms-and-connect-them) shows the editable request, not a player-world rendering. Run `npx playwright test graph-editor.spec.ts`.

The [static optical batch proof](optical-worker.spec.ts) invokes the real shared module worker with two translucent panes and a shifted opaque square. Compare the independent attenuation/distance oracles, CPU reference parity, cold coverage, stale returned tick, eviction, cancellation and teardown in both module profiles. Run `npm run test:browser -- --grep "static optical batches"`.

[Structured player requirements](player-requirements.spec.ts) selects actual request-local roles and renamed geometry, edits a length/unit pair without opening Director JSON, reads the operation schema, cancels a preference change and fences a stale Apply. Both profiles capture the real desktop and narrow editor and use ordinary generation.

[Built-in examples](player-examples.spec.ts) opens each [shipped portable request](../../apps/client/player/examples/README.md) without an external translator. It checks the seed, initial World revision, submission barrier and teardown, then records the actual canvas. These are small runnable examples within three installed capabilities.

The passage walk test watches the live movement sample on each animation frame while W is held. It checks the saved eye is between 6 and 7 m along the reference passage and compares the restored yaw, pitch and centre. Slower assertion polling previously allowed several extra metres of travel before release, occasionally filling a portrait capture with the blind wall. The central image contrast threshold remains unchanged.

The [grounded input regression](walking-input.spec.ts) covers changing modifiers before releasing a movement key, cancelled touch gestures and loss of pointer capture. A tap contributes one step. Completing a held input cannot enqueue a trailing synthetic click.

The [furniture fixture](furnishing.spec.ts) also asserts ten reference probes for five freshly placed objects and five for the same reopened floor. It checks actual render output and part picking after the fresh path omits the redundant recovery pass.

[Player role editing](player-roles.spec.ts) adds stock, assigns a new role in the predicate editor, preserves the draft after a rejected removal and renders all six owners through the usual generation path.

[Camera-distance switching](player-detail.spec.ts) sends real wheel events, waits for five settled distant and five settled close resources and compares the triangle counts of live Babylon meshes. It repeats the center pick after clearing the previous selection and verifies unchanged owner relations, recipe and World revision. Run `npm run test:browser -- --grep "wheel distance"`. Both projects capture near and far images and a JSON attachment. Triangle counts cover object meshes only. These measurements are independent of physical mobile frame timing.

[Portable player examples](player-examples.spec.ts) opens each shipped input in both delivery profiles and captures its visible canvas after publication. For [A seated workspace](../../apps/client/player/examples/seated-workspace.json), the request supplies no role list entries and the player must report two measured pieces at revision one. [The headless checks](../integration/generation/furnishing-goals.test.ts) also inspect the actual assignment, rule supports and retained identities.

[Site sketch authoring and exploration](site-editor.spec.ts) uses the normal player to paint layers on desktop and touch, pin and constrain a named role, add a relationship, re-open reviewed data, inspect a placed object, walk on measured ground and restore a checkpoint. Each delivery profile captures the desktop and narrow editors and their actual generated viewport.

[Ordinary Standard districts](site-standard-feeder-bands.spec.ts) submits two disjoint hard frontage bands on one side of the survey without defining their approaches. The real worker and native flight must expose all four measured owners in one signed window, then reproduce those identities after Save and a fresh **Continue**. Its canvas captures supplement the owner checks; neither is a city-scale or mobile performance result. Run `npm run test:browser -- site-standard-feeder-bands.spec.ts`.

[Choosing a tool](composer-tools.spec.ts) exercises the normal World composer at narrow width. It tests detached drafts and undo, a retained-only import, marker versus service entrance guidance with an unsaved section, and a separate full launch: draw a two-turn required path, block one station, observe refusal, undo, commit and reopen the corrected scene. [Prompt selection](world-prompt.spec.ts) uses a scripted local response to test active grammar replacement and a stale offer, not an external model. Run `npm run test:browser -- composer-tools.spec.ts world-prompt.spec.ts`.

The [installed walk](site-course-deployment.spec.ts) imports an ordinary file from independently authored public constraints, recovers the map and generates through a real browser worker. After saving, another tab loses the native engine and must refuse the World, not reuse a previous walk. A clean fresh tab must then restore the same revision on a new timeline and actually display the site. Run `npm run test:browser -- site-course-deployment.spec.ts`.

The [live regional inspector](course-editor.spec.ts) also uses the same isolated Composer host with a separately installed regional grant. Rebuild the exact hard fields, drag a child across a shoulder, inspect a conflict, then release just one layer on a phone-sized grid.

The [opt-in directed course editor](course-editor.spec.ts) mounts the actual Site parameter on an isolated test origin with explicitly installed bridge and journey programs. Select two regions for one deck, require a reverse road slice and compare the admitted hash to the [cold native test input](../integration/player/course-fields-input.ts). It checks the rendered direction, desktop/phone layouts, conflict diagnosis, lossless rename, protected deletion and undo. It never changes the shipped player menu, or claims a renderer or controller measurement from this UI test.

The [prompt flow](world-prompt.spec.ts) uses an intercepted model reply, inspects a named course and clearing, adjusts an exact population in the visual editor and reads the resulting World details. The [menu matrix](player-examples.spec.ts) includes ten mixed-scale requests, ten earlier site requests and five other inputs. Expected counts and seeds are test data, never planning inputs. Inspect the [production contact sheet](../../apps/client/player/examples/mixed-sites.jpg) in menu order.

[Generation inspector](generation-inspector.spec.ts) checks the [player report](../../apps/client/player/inspector/README.md) against real commits, edited drafts, direct measurements, old editions, a stopped launch and a cold checkpoint. Run `npm run test:browser -- generation-inspector.spec.ts` for desktop and phone-sized captures.

[Occupied circulation](circulation-review.spec.ts) cold-loads three committed commands before sending the terrain, water, shell, staircase, paving and bridge triangles to Babylon. The venue reads material ranges from each live role, ray-picks all four constructions and adjacent water, captures the overview, doorway, interior staircase and crossing, then checks native teardown. Run `npm run test:browser -- circulation-review.spec.ts`. The [scene fixture](circulation-review-scene.ts) declares the input goals, camera positions and inspected contacts.

[Modular truck](truck.spec.ts) opens the Vehicles workbench and checks that the full 48-tile atlas loads, a dormant tank profile survives replacing its body and a single-deck carrier hides the truss count. It then applies two containers at opposed joint angles, compares geometry sizes and exports seven camera views at each level. Run `npm run test:browser -- truck.spec.ts`. Inspect `jetty-<detail>-<camera>.png` in both profiles. The [truck review](../../asset-packs/vehicles/trucks/README.md) includes orthographic contact sheets for all 48 near-level silhouettes.

The [motorcycle browser check](motorcycle.spec.ts) converts a passenger outfit to electric, verifies dormant controls, and exports 21 indexed worker views. Run `npx playwright test tests/browser/motorcycle.spec.ts --project=chromium-reference` and compare the [three detail rows](../../asset-packs/vehicles/motorcycles/levels.jpg).

The [bus browser check](bus.spec.ts) opens the worker-backed selector, checks the 48-image sheet, removes and restores a section, changes the trailing bend and exports 21 PNGs of the resulting three-section vehicle. Compare the seven angles across all levels with `npm run test:browser -- bus.spec.ts`.

The [rail editor](train.spec.ts) opens the [Modular train gallery](../../asset-packs/vehicles/trains/README.md), loads a rendered preset sheet, checks tank-specific visibility, rebuilds at a different detail and inspects a 64-unit train. Run `npm run build` followed by `npx playwright test tests/browser/train.spec.ts` for both delivery paths.

The [aircraft workbench](aircraft.spec.ts) loads [48 aircraft previews](../../asset-packs/vehicles/aircraft/thumbnails.jpg), switches through the final cell, preserves a dormant tail setting and edits canard incidence and flap deflection. Run `npm run test:browser -- aircraft.spec.ts`. The [comparison sheet](../../asset-packs/vehicles/aircraft/levels.jpg) uses seven angles at each of the three levels.

[The installed layered walk](site-course-deployment.spec.ts) imports a separately admitted survey, makes a conflicting road default over a named bridge, corrects only that value and checks actual failure, fresh publication, a missing-physics cold refusal and a genuine reload. [Tool switching](composer-tools.spec.ts) checks separate edits and undo histories across three choices in one form. A successful control check is not a claim about natural-language interpretation or real-device performance.

[Handmade Standard valley](site-handmade.spec.ts) starts empty and uses the public drawing tools, one brush value on each of two layers, and the regional terrain, grouping and relationship controls. It reads the resulting Director JSON without replacing it. An independent seven-provider admission checks the entire normalized request. The [read-only checkpoint probe](player-checkpoint.ts) verifies the resulting receipt, immutable archive and exact [cold survey exercised by the native walks](../integration/player/handmade-valley.test.ts). The fresh tab must restore on a different timeline and enter native walking mode. The browser captures the form, restored overview and first-person view; the companion test makes the complete journeys. This edition binds ordinary polygons and samples, not region-wide paint defaults. Run `npm run test:browser -- site-handmade.spec.ts`.

The [Motion editor test](motion.spec.ts) opens the public Asset Browser shortcut, seeks an event, composes movements with repeated IDs, edits a style layer, undoes a change and reimports a downloaded request. A second test checks exact solved values and canvas pixels after an out-of-order seek to a two-person contact. A third imports an independent gaze study, isolates a body chain, drags its projected target, checks undo and diagnostics, and verifies overlay removal on leaving the tab. Run `npm run build` then `npm run test:browser -- motion.spec.ts` for both module delivery paths. See [editor controls](../../apps/client/gallery/motion/README.md).

[Linked population authoring](site-linked-population.spec.ts) uses a real imported Standard mixed draft, reviews its separate exact density and member rows, refuses deleting the linked member, then changes the ordinary palette, builds, displays and saves the verified workshop.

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
