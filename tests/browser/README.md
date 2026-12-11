# Browser tests

[Tests](../README.md) · [Client](../../apps/client/README.md)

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

[River house review](river-house-review.spec.ts) commits the five-role request for two different setbacks, recovers each World from its saved event/receipt prefix, and only then uploads [the actual site geometry](../../apps/client/river-house-render.ts) in an [isolated venue](river-house-review-scene.ts). The near site is captured beside the water; the farther site adds four exact elevations, perspective and threshold close-up. Each screenshot shows real indexed geometry, not a generator mock. Native picks identify the jamb, lintel and interior floor, clear a small entrance-ray grid and compare the supported approach datum; they are not a character controller or Havok navigation proof. Every uploaded shell triangle and material binding is checked after [grouping 27 construction parts into four draws](../../apps/client/river-house-render-batches.ts). The case checks teardown and optional telemetry exporter failures. Run `npm run test:browser -- --grep "cold river house"` and inspect the PNG/JSON attachments in both pinned Chromium profiles. These neutral PBR review swatches are not a release art fixture.
