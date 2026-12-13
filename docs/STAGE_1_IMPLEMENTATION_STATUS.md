# Stage 1 implementation evidence

[Stage 1 plan](STAGE_1_WORLD_GENERATOR_PLAN.md) · [Issue register](PROJECT_ISSUES.md) · [Root](../README.md)

[Rule and specialist refactor](GOAL_DRIVEN_MIGRATION.md#rule-and-specialist-refactor--2026-12-12) maps the eleven implementation decisions to source, production paths, checks and remaining installation limits.

## Standard world generation increment · 2026-12-13

Stage 1 and P20 remain open. These are focused software observations, not release
sign-off; no full suite, GitHub Actions or physical handset run was used.

| Production path | Observed result | Boundary |
| --- | --- | --- |
| [Provider discovery](../tests/integration/generation/site-provider-projection.test.ts) | Standard chooses a compatible, physically built apartment offer even when more than 64 raw rows precede it. Explicit invalid pins and broad over-budget requests publish nothing. | Finite, bounded provider search is not a globally optimal world search. |
| [Precise Director input](../tests/integration/player/p20-author-pins.test.ts) | Across two seeds and orientations a four-storey pinned property retains the exact placement and finish while a neighbouring residence and their street are selected. A contradictory hard water mark leaves the journal untouched. | This constrains individual geometry; it does not prescribe an entire neighbourhood. |
| [Native exterior stock](../tests/integration/assets/site-native-fixtures.test.ts) and [rural stock](../tests/integration/assets/rural-site.test.ts) | Standard composes native ground-verified fences, lights, planters, public-space, utility, transit fixtures and rural structures with Buildings, retaining exact slots and cold catalog pins. A narrow barrier may select a bollard but cannot replace a pinned fence. | Static fixtures do not imply utilities, traffic, or an automatically furnished street network. |
| [Terrain and underground](../tests/integration/settlement/highland.test.ts) and [ordinary browser](../tests/browser/p20-mountain.spec.ts) | The current highland provider varies ridges, vegetation and rock, and a cold-restored underground entrance is traversable both ways with native contacts. Ordinary Chromium generation and Continue open the same World. | The browser covers creation and recovery, not full art or mobile performance. |
| [Connected block streets](../tests/integration/settlement/site-block-streets.test.ts) | One mixed held-out survey commits 13 apartment buildings and six stores, served by transverse and longitudinal local streets joining an artery. A second survey rotates to distant signed coordinates and retains a separate hard local pin. Tests rebuild indexed support and reject altered evidence. | The first block grant retains finite frontage and page budgets. This is not an arbitrary size or grade-separated metropolis. |
| [Distant Worker terrain](../tests/browser/terrain-parallel-flight.spec.ts) | Local Chromium generated a signed 25-cell terrain window 149.5 km from origin with two workers, then reopened the same cells with one. [Out-of-order receipts](../tests/integration/nature/landscape-worker.test.ts) agree at all 65 shared vertices. | Distant terrain residency is not authority to make or simulate unrequested city owners. |
| [Urban scale and portable requests](../tests/integration/player/four-districts-preset.test.ts) | A normal Composer example at seed 41208 reopens 110 premises in four signed districts of differing uses and palettes. [Independent checks](../tests/integration/settlement/site-block-streets.test.ts) build and measure all 110 cold pages, not only a representative sample. | The first larger grant has one premise per signed page. This demonstrates count and bounded paging, not downtown density or multilevel interchanges at city scale. |
| [Modular interiors](../tests/integration/settlement/wing-services.test.ts) and [roadside stock](../tests/integration/player/p20-roadside.test.ts) | Standard publishes a real modular two-storey hall and independent desk, chair and chest with checked sight and contact. Another request follows the declared side and setback of a real dry street and cold-restores its fittings. | Multi-frame city-to-interior composition remains limited; the tested roadside band does not write to remote signed pages. |
| [Cold distant city](../tests/browser/p20-far-city.spec.ts) | Ordinary Continue rebuilds a signed 25-page window about 6,250 km from the initial survey, using its unchanged World receipt, with measured solid dwellings and pavement. | The test relocates only the camera bookmark; it does not simulate continuous travel or infer unsurveyed city plots. |
| [Local Stage 1 profile](../tools/stage1/README.md) | Three GD02 provider-substitution cases and four GD04 signed-frontage feedback cases run in separate one-Worker source profiles with exact source and dependency identity. | The release preflight still requires a manifest, complete assertion mapping, release profiles and signed external evidence. |

The [parcel-pressure holdout](../tests/integration/settlement/site-block-streets.test.ts)
checks the independently emitted slabs on every page of four mixed districts.
The 5.6 m-pitch case fits over a hundred buildings without increasing the
existing page limits. Gross ground-floor slab coverage exceeds 12%; the larger
graded parcel/approach percentages are not building coverage. A denser city
still needs multi-owner streetfront parcels, richer public space and full
native streets/interchanges, not just more repeated plot templates.

A [compound Standard request](../tests/integration/player/p20-composed-world.test.ts)
combines a furnished two-storey Level, traversable rock-provider geometry,
native fence and lighting, and a signed residential band in one World.
It cold-rebuilds every local owner's geometry. A second seed whose exact
rock supply has no certified shape refuses the whole request; it does not
publish the easy subset or invent a cave. The regular Chromium menu also
[launches the larger preserved example](../tests/browser/p20-four-district-menu.spec.ts).

## Regional planning and parallel reads

The planner searches the finite, authorized working region, not all world
coordinates. It can reuse unchanged frontage when testing another placement.
For example, the [unchanged-prefix holdout](../tests/integration/settlement/city-directions.test.ts)
keeps the existing twelve owners and adds one infill owner. Its largest
unbuilt frontage at seed 70112 drops from about 190 m to 164 m. This is measured
in an optional edition; it is not evidence of a dense city or a new default.

The [portable regional read test](../tests/integration/settlement/site-regional-portable-page.test.ts)
starts two independent reads from the same authorized retained scope in cold
workers and releases the second result first. Both results match their serial
counterparts without generating intervening terrain. The same operation works
with one worker. Reading an already authorized page is not permission to
extend the signed territory or publish a city placement.

Open for unbounded play: derive new regional intent from a world seed and
Director constraints without a whole-map scan, and make neighboring regions
share the same commitments for features that cross their border. Verify that
loading regions in different orders preserves those features and that explicit
Director constraints still win. The current parallel read does not prove this
planning or publication behavior.

## P20 continuation checkpoint · 2026-12-13

**Stage 1 and P20 remain open.** Use the exact retained edition when replaying
these cases. The new placement capabilities below do not change the default
Standard catalogue. These are focused local checks, not a release or mobile
benchmark.

| Concern | Current proof | Boundary for the next implementation |
| --- | --- | --- |
| Denser connected streets | [Two-page foundation tests](../tests/integration/settlement/site-block-streets.test.ts) place one indexed building across a signed chunk boundary, retaining its owner and entrance. [Actual Babylon capture and coverage measurements](../asset-packs/settlement/site/regions/README.md#one-building-across-a-signed-page-seam-urbanpairs-120) show the advantage and the opposing-street trade-off. [Mixed verge fixtures](../tests/integration/spatial/signed-sidewalk-verge-group.test.ts) retain a planted bed, fence and independently provided clock with both walks clear after restore. | A tested district still has sparse frontages. Variety, density and grade-separated interchanges across a metropolis have not been accepted. Mixed fixture locations are explicitly reviewed, not autonomously populated. |
| Rooms and vegetation | [Signed Levels turns](../tests/integration/settlement/room-turns.test.ts) restore an 11-room furnished graph with two loops and one traversed curved passage. [Slope contacts](../tests/integration/settlement/shoulder.test.ts) preserve lower branches on the downhill side without adding triangles or bytes in the measured cases. | The curve is one terminal connection; no arbitrary curved graph. Asymmetric tree shaping still needs a reviewed capture, CPU comparison and device evidence. |
| Far world and retained intent | [Continue](../tests/integration/settlement/site-paired-road-continue.test.ts) opens two existing owners in 25 chunks; shared source reuse lowers input bytes from 218,839 to 166,174 in that case, with resident size unchanged. [Ranked raised pair](../tests/integration/settlement/site-regional-selection.test.ts) separately accepts an existing hold and atomically births a verified road and house, then cold-reconstructs the transition. | [Optional flight review](../tests/integration/settlement/site-flight-region.test.ts) now selects one bounded window from the viewport and reads the saved hard continuation declaration; missing intent does not grant default permission. G still streams terrain. Eligible live roots can now explicitly approve a hold and separately publish the pair. The old live viewport is not updated immediately; ordinary Continue → Free flight → G reopens the verified pair at the far bookmark with 25 terrain pages and actual native support. No generic automatic distant metropolis or all-world Continue yet. |

Follow-up checks use distinct, explicitly installed editions and local native
receivers. None silently changes the default or adds a release attestation.

- [District crossing](../tests/integration/spatial/urban-overpass-world.test.ts):
  two retained apartment-and-shop districts, in different orientations, keep
  their verified lower roads and their owners. Each admits a separate 16 m
  deck with 3.955 m of measured clearance. A 4 m requirement and an unrelated
  road are refused. This does not yet provide an upper approach or a connected
  driving interchange.
- [Three-storey rooms](../tests/integration/player/interior-relays.test.ts):
  the experimental relay edition restores nine furnished rooms, two selected
  curves and two distinct stair flights. Native walking after recovery covers
  all 62 risers in each direction without a position reset. The public
  two-storey option is unchanged.
- [Two far writes on one timeline](../tests/integration/settlement/site-regional-sequence.test.ts):
  independently reviewed reserve and build commands publish two road-and-home
  pairs 576 m apart, both over 7,700 km from the start, without generating the
  intervening chunks. Both recover together; overlap, edited evidence and
  out-of-budget history are refused. No default Continue renderer or flight
  writer reads this experimental sequence yet.
- [Native terrain](../tests/integration/settlement/signed-basin.test.ts) and
  [derived services](../tests/integration/generation/site-relational-treatment.test.ts):
  separate local integrations exercise a remote exterior basin and a retained
  local cavern, and verify an exact native alternative after a real
  first-provider refusal. Neither proves a remote excavation or an unrestricted
  semantic search.

The focused release preflight still reports seven blockers: the release manifest,
assertion mapping and local suite profiles, plus independent architecture,
physical mobile, reviewed visual and configured text-adapter evidence.
See the [migration priority](GOAL_DRIVEN_MIGRATION.md#continuing-a-bounded-world-from-flight)
and [P20 issue](PROJECT_ISSUES.md#p20).

## Current production checkpoint · 2026-12-12

**Stage 1 and P20 remain open.** These are focused local results; the older full regression below applies only to its named snapshot.

| Area | Production evidence | Remaining boundary |
| --- | --- | --- |
| Connected districts | [Ordinary Standard generation and Continue](../tests/browser/site-standard-feeder-bands.spec.ts) derive separate roads to two frontage districts and cold-recover all four measured owners. [Two compound layouts](../tests/integration/settlement/site-compound-districts.test.ts) add real apartments, factories, a bus, a lorry, and a required river crossing without supplied feeder approaches or individual pins; a conflict cannot narrow an existing river outlet. [Capacity feedback](../tests/integration/settlement/site-feeder-capacity.test.ts) adds an approach only when the existing signed roads cannot serve the required count. | The local reference browser showed housing, factories and roads, but no single view of the whole mixed scene; not metropolis-scale interchanges. |
| Layered roads | [Reviewed crossings](https://github.com/Fleynaro/Scenurgy/commit/8d26e0046c2747effe8972363393535bc2544bb1) find an unpinned outlet and reopen the approved crossing; [the ordinary viewer](../tests/integration/spatial/committed-road-display.test.ts) includes its deck and piers in the solar shadow map. The [versioned grade reader](../tests/integration/spatial/literal-grade-replay.test.ts) restores the separate ramp, upper deck and four piers through actual source remeasurement and native support. | The [ordinary Continue check](../tests/browser/literal-grade-continue.spec.ts) shows and picks the recovered grade; this reader does not add ordinary grade authoring or locomotion. |
| Mixed precision | The [Standard Composer volume test](../tests/browser/director-precise-volume.spec.ts) combines exact three-dimensional population bounds with editable map fields. [Shifted fields](../tests/browser/director-shifted-field.spec.ts) remain exact, and [typed text refinement](../tests/browser/director-rule-refinement.spec.ts) can add a local rule without replacing retained requirements. Contradictions leave the prior checkpoint untouched. [Separate regional density](../tests/integration/player/regional-populations.test.ts) computes independent populations rather than intersecting the chosen zones. | Uses a scripted Director, not a configured model endpoint. |
| Shared search | [One real shared search](https://github.com/Fleynaro/Scenurgy/commit/cd9cf1e77e7f409a254481c7135e00a61dd3779b) resumes unused trials without duplicating candidates. [Independent reader tests](../tests/integration/generation/site-conditional-budget.test.ts) explore a new place after a candidate-local cap; exact pins and the shared cap remain binding. | These bounded searches do not establish completeness for arbitrary dependent providers. |
| Independent assets | [Exact dependent providers](../tests/integration/generation/floor-dependency-discovery.test.ts) compose transitively. [Installed PBR materials](../tests/integration/generation/furnishing-appearance-pack.test.ts) restore their exact native bindings, [inspection LOD](../tests/integration/generation/furnishing-lod-slots.test.ts) keeps named visible slots, and [two-provider support proof](../tests/integration/generation/furnishing-solid-support.test.ts) rejects a visible foot whose own solid does not support the measured floor point. | Static material factors and analytic solid support are proved; arbitrary shaders, native dynamic contacts, and all pack lifecycles are not. |
| Streaming and perception | [Overlapping terrain windows](https://github.com/Fleynaro/Scenurgy/commit/b308c43c1a6b75ed28b0a085e382d980f663e233) reuse exact contacts; [flight demand and habitat tests](../tests/integration/nature/flight-demand.test.ts) protect live windows, including [cold mixed-shore identity](../tests/integration/nature/mixed-flight-habitat.test.ts). [Player sight and terrain](../tests/integration/perception/player-compute.test.ts) share one worker budget; [deferred admission](../tests/integration/generation/shared-compute.test.ts) can wait for credit before preparing a heavy packet. [Optical receipts](../tests/integration/perception/worker-optical-rays.test.ts) independently check the reported blocker and full covered extent for a clear result. | No common pool for every Site operation, continuous full mixed-world streaming, independent complete opacity or lighting oracle, or physical phone benchmark. |

Release acceptance still needs independent architecture and visual review, the full gate evidence, physical handset measurements and configured translation. The [release preflight](../tools/stage1/README.md) is read-only and remains separate from the development checks.

## Follow-up local verification · 2026-12-12

- [`921f14f`](https://github.com/Fleynaro/Scenurgy/commit/921f14fc099d62a325b3c0fd6ab29927bf473162): **2,655 Vitest tests in 462 files** passed in 960.42 s, serially on Node 22.16.0. Reproduce with `npx vitest run --minWorkers=1 --maxWorkers=1 --no-file-parallelism --testTimeout=45000`. This run covers that exact commit, not later changes or browser profiles.
- [`fefdaca`](https://github.com/Fleynaro/Scenurgy/commit/fefdaca29e51e74158460069d543845f98529394): clean full `npm run typecheck` passed. The read-only `npm run verify:stage1` still exits 1: there is no manifest, the release assertion mapping and local suite profiles are not complete, and reviewed architecture, reviewed views, physical-mobile and configured-adapter evidence are unavailable. Neither test run closes these gates.
- **One continuous held-out trip.** The [North switchback test](../tests/integration/spatial/north-native.test.ts) starts at the ordinary supported spawn in a freshly recovered World on an explicitly installed profile. One continuous player state travels both independent district streets in both directions, reaches the signed home frontage and Shop apron, crosses the assigned bridge, enters the cavern and returns to the same spawn. It records 308 road legs, 1,424.5 m horizontally before frontage and chamber movements, 14,596 movement ticks and 40 carried handoffs. A late 0.125 mm cut in one signed shoulder refuses a candidate replacement while the previous support, actor and checkpoint remain intact. This is a Node/Havok test, not an ordinary editor or browser deployment.
- **Coarse and hard crossing intent.** Two independently fixed surveys in [deck options](../tests/integration/generation/director-translation/deck-options.test.ts) use the same mixed installation and independently measure both potential crossings. A river-only route uses the remaining legal span when one approach is forbidden. A declared bridge is never silently replaced by the other; forbidding both is refused without publishing World changes. Ten restored route checks walk the actual geometry, not just the graph. The [farther-bridge regression](../tests/integration/generation/director-translation/mixed-survey.test.ts) now retains the original request and uses only available entrance orientation; it does not substitute the nearer bridge.
- **Independent delivery limits.** [The paired worker tests](../tests/integration/assets/site-connector-worker.test.ts) check matching, independently installed client and receiver kits with actual structured-clone transfers under an in-process scheduler. [Road display preparation](../tests/integration/spatial/road-display.test.ts) keeps the original survey live while preparing one hidden signed page and a cut copy. Neither activates a new ordinary window or proves responsiveness on a phone. The [two-window scene witness](../tests/integration/spatial/road-frame.test.ts) uses real Babylon NullEngine camera, shadow and pick hooks with native contacts. It keeps the elected frame through a thrown preparation observer, refuses stale or mid-draw publication and retires only unshared pages after a successful swap. This is test-only, not a production renderer or a GPU-pixel measurement. [The optional cavern aperture](../tests/integration/settlement/descent-geometry.test.ts) is measured before contact, including folds and thin shapes, with old locks unchanged. Reviewed software images still show lateral ribs and a flat floor in places.

- **Materials and attribution.** Two independently restored [furnished rooms](../tests/integration/perception/furnishing-rays.test.ts) use the actual owner-local reference meshes for 44 CPU optical rays. Changing one chair's specified finish and facing does not silently replace it; the directed probes distinguish exterior panel and inner padding. The checks refuse a stale stamp, an unobserved interval and nonreference LOD, and do not imply that the full room fits one optical Worker packet. The optional [evergreen installation](../tests/integration/settlement/site-evergreen.test.ts) keeps rooted physical ownership, uses fewer indexed bytes at the measured near and distant tiers, and preserves the checked old-edition receipts. It does not change Standard, certify photoreal silhouettes or measure a handset.

## Signed terrain, streets and caves · 2026-12-12

- **Full local regression.** On clean [`79abf424`](https://github.com/Fleynaro/Scenurgy/commit/79abf4247bb98c283bd3909fbe1ae96aa4c7832b), Node 22.16 ran all **2,530 Vitest tests in 429 files**, serially in 850.03 s. Reproduce with `npx vitest run --maxWorkers=1 --no-file-parallelism --testTimeout=45000`. This count excludes newer commits and does not include the browser suite.
- **Authored layers in the editor.** [`6464648`](https://github.com/Fleynaro/Scenurgy/commit/64646483eb402ffce5db1f589270734ef584e948) adds the optional **Layered regions** tool while preserving Standard as the default. The region, nested rule and per-cell exception remain separate constraints. Local Chromium exercises a conflicting road rule that refuses publication, its correction, the selected bridge, and native cold reopen. No configured model endpoint was used.
- **Two distinct road checkpoints.** [Signed cross streets](../tests/integration/assets/site-avenue.test.ts) add an unpainted second street between two original junctions in an explicitly installed district. World and worker cold reads reconstruct both directions and reject a dropped arm before commit. [Independent road preflight](../tests/integration/assets/site-avenue-support.test.ts) also rejects a 0.125 mm break in either indexed stream, including at a cross-page seam; it does not exercise a live actor. [Measured layered stock](../tests/integration/spatial/road-stage.test.ts) comes from a separate bounded writer: it restores the selected deck and foundations, authenticates land and street, and parks unbound visible and native shapes. Neither checkpoint activates these roads in the ordinary game window or establishes city-scale coverage.
- **Branching dry caves.** [`e22681c`](https://github.com/Fleynaro/Scenurgy/commit/e22681ccedbdf938f79d3e98bec00974d1f1f424) installs an optional karst builder. The [cold integration](../tests/integration/settlement/karst.test.ts) walks to the actual ends and back in five Worlds, checks cap refusal, and [compares separate geometry samples](../tests/integration/settlement/karst-geometry.test.ts) against prior layouts. The inspected software-Chromium frames show real shelter and daylight but also overly regular floors and angular rock. This is not public player integration, a multilevel natural system or a physical-device measurement.

At this earlier checkpoint the compound city–bridge–cave holdout had not yet been proved. The newer North test above joins cold identity, native movement and rejection in one installed World; it does not close public deployment, city-scale coverage, the independent release review, the phone run or configured translation.

## Continuous evidence checkpoint · 2026-12-12

The original Stage 1 plan remains the acceptance contract. The current work is
scoped separately: destruction is deferred, and no desktop test stands in for a
physical phone, architecture review or configured model. These are verified
increments, not a Stage 1 release.

- **Local regression.** Clean [a7ceaea](https://github.com/Fleynaro/Scenurgy/commit/a7ceaeaf5f3356a3052535af648a46b971b9f431) passed all 2,399 Vitest tests in 400 files in a serial Node 22.16 run. Reproduce with `npm exec -- vitest run --maxWorkers=1 --minWorkers=1 --testTimeout=45000` at that revision. Full TypeScript passed separately at [206bd60](https://github.com/Fleynaro/Scenurgy/commit/206bd603f28da1caef563e36be0c6fade5dd4b41). These snapshots do not certify later commits.
- **Public grounded boundary.** [The walking-window browser check](../tests/browser/site-ground-window.spec.ts) uses **Prepare road**, **Continue on foot**, and **Return to survey**. The same restored World crossed the original boundary and back on verified native support, with an ordinary unextended walk as a negative control. A local desktop Chromium run (environment-only Gamepad workaround) walked 26.4 m fresh and 26.8 m after reopening; total measured holds were 46.5 s and 47.7 s respectively, including automatic loading, explicit consent and no-input intervals. The software-rendering result establishes continuity, not a playable latency or a physical-device pass.
- **Combined authoring and recovery.** [World Composer](../tests/browser/composer-tools.spec.ts) now exposes ordinary map requirements and **Measured walks** in one editor, with separate reversible drafts. Manual turns, assigned deck selection, missing entrances, real support and save/reopen are checked. [Compact prompt tests](../tests/integration/player/course-prompts.test.ts) use scripted translation, not a live configured provider. [Workrooms](../tests/integration/player/venue-fields.test.ts) and [district packing](../tests/integration/settlement/site-packed-district.test.ts) remain opt-in; the latter compares actual worktop triangles in two previously untested layouts and refuses a contradictory local area without a revision.
- **Layered transport.** [Three-level layout](../tests/integration/spatial/metro-three-level.test.ts) and [independent retained-road holdouts](../tests/integration/spatial/frontier-road-choice.test.ts) check correctly separated elevations, a graded crossing, real foundations and a protected lower route. Cold choices do not switch to a cheaper alternative. A [signed source reader](../apps/client/rendering/site/transport/README.md) authenticates the retained survey and gives separate indexed visible and native streams for one authorized page. It does not grant new pavement, publish a crossing or integrate a city-scale layout into the editor.
- **Terrain and water.** Fresh terrain flight requests generated canopy stock; optional [ground cover](../apps/client/terrain/rendering/README.md) places independently measured stock without changing supports or earlier saved editions. Reflected sky color and ripples are not full scene reflections. Tests distinguish optical identity from collision support; desktop visuals are not final realism or mobile performance evidence.

Remaining evidence includes repeatable responsive grounded paging, city-scale
layout and a World writer for layered roads, general combined P20 under real
authority, physically measured phone performance, independent reviewed views and
architecture, and configured translation.
Continue to use the [read-only preflight](../tools/stage1/README.md); a successful
software regression run is not release approval.

## Latest local evidence · 2026-12-12

- **Fresh terrain and route counterexamples.** [Below the pines](../tests/integration/player/valley-example.test.ts) checks an actual unpinned walking route from settlement to its designated river crossing and onward to a cavern. Removing one necessary crossing station defeats the proof. The [two habitat editions](../tests/integration/settlement/site-basin-edition.test.ts) retain distinct stock definitions and cold mesh evidence. Variants check foliage and water separately rather than treating one screenshot as proof of player support. The [held-out tributary walks](../tests/integration/settlement/site-wet-traverse.test.ts) add three more restored climates and routes with real support and attributed rail stops.
- **Support-aware roads.** The [local district network finder](../asset-packs/settlement/transport/README.md#choosing-a-local-district-network) can reject the affordable but ungrounded elevated option, try a legal alternative, and preserve actual clearance for the lower route. Required corridors and authored junctions do not disappear. Tests independently vary the orientation, signed offset, bearing fault and direction of travel. This is not an automatic city-scale road layout.
- **Recovered circulation.** The [single-scene native proof](../tests/integration/generation/circulation-rock-native.test.ts) cold-restores two connected exterior, stair, upper-opening and subterranean routes, checks both movement directions and refuses a real sealed alternative. [Terraced passages](../apps/client/player/capabilities/README.md) now offers ordinary local walking where [authentic native contacts](../tests/integration/physics/terrace-walking.test.ts) are available. A [local Chromium check](../tests/browser/player-terrace.spec.ts) walks from the street up the stairs, under rock, then recovers the same eye after closing and reopening. Unsupported native backends keep only the review mode. This does not complete P20 or establish mobile performance.
- **Combined World Composer.** [The active installation](https://github.com/Fleynaro/Scenurgy/commit/44e08f3f4de281f4b37247a3bf8c1dec878c3fb5) includes scoped watersheds, routes through a specific named crossing and signed districts together. Ninety-eight local checks cover existing and retired editions, admission, menu fixtures and cold recovery. Two distinct [public signed-flight checks](../tests/browser/site-district-flight.spec.ts) through the local Chromium reference reached different sides, matched the visible pick to the live physical owner and reopened without stale stock. They use an environment-only Gamepad startup workaround and are desktop evidence.
- **More independent composition.** [Explicit crossings on one river](../tests/integration/settlement/site-reaches.test.ts) now have measured distinct approaches and deck footprints in the spatial library. Two real contact journeys pass; the ordinary Director and Composer do not yet expose this new multi-deck vocabulary. [Independent compact, manual and metric inputs](../tests/integration/generation/director-translation/estuary.test.ts) recover the same measured world and both halves refuse together when a road stops one cell short. These tests use scripted translation, not a live configured model.
- **Reproducible local gate.** Clean [cd121d7](https://github.com/Fleynaro/Scenurgy/commit/cd121d7c4ec430271c3b696b7c95546e19b4aa4c) passed 2,100 Vitest tests in 341 files in one serial Node 22 run. At [6fd26af](https://github.com/Fleynaro/Scenurgy/commit/6fd26af8b122caa6ccd69a0bd2394ef259adf22d), 2,188 of 2,189 passed together; the time-limited 48 × 48 retained archive check then passed unmodified on a separate run. Neither snapshot includes all later changes.
- **Release preflight remains pending.** On [72279d4](https://github.com/Fleynaro/Scenurgy/commit/72279d415d47a9953dbbbea230387ce5e70be32d), the [read-only command](../tools/stage1/README.md) found no candidate manifest, incomplete assertion mappings, unwired release profiles and missing architecture-review, physical-mobile, reviewed-view and configured-adapter authorities. This is separate from the product tests. No device result, external review, release sign-off or unrestricted world-scale generation is inferred.

## Integrated editor and world expansion checkpoint · 2026-12-12

This checkpoint begins from [the character-review merge](https://github.com/Fleynaro/Scenurgy/commit/eedcc5358f13efe30fb12f4329d36aff6ca1aa82). It records incremental local evidence, not Stage 1 release acceptance.

- **One requirements path.** [Named vectors](../apps/client/player/site-editor/README.md#shared-polygons-and-courses), the [map controls](https://github.com/Fleynaro/Scenurgy/commit/c7970d12bf126d300247dd44ee3d19a71ba3ef14) and [linked terrain and bridge constraints](https://github.com/Fleynaro/Scenurgy/commit/f82195759ea483d2680c1dd38abc60ca9840e557) use the ordinary site IR. The advanced editor is installation-gated. A partial translated proposal and a separately authored map admit exactly the same requirement hash and regenerate the same cold world. The tests use a local transport, not a paid endpoint. [Mixed holdouts](../tests/integration/settlement/site-holdout.test.ts) verify equivalent input order and a minimally contradictory request over the same recovered checkpoint without mutating the rejected branch's durable world.
- **Expansion and nature.** The [public Site flight path](https://github.com/Fleynaro/Scenurgy/commit/064fcd0bfe8a5c43482a9647785b528a7130ff82) grows a bounded resident view across signed cells, with actual river and road continuation, new native contact staging, and identical cold recovery at the same logical eye. Unsupported wet bearings refuse. This is not evidence of new city stock beyond a closed grant or player walking throughout a moving window. [Optional district caverns](../tests/integration/settlement/site-cavern.test.ts) use real subtractive geometry, optical parts and near/far native support.
- **Environment and stock.** The [atmosphere renderer](../apps/client/rendering/atmosphere/README.md) is mounted in normal site and terrain views. Its adaptive cloud workload has independent WebGL controls and preserves fixed output tiers. [Native stock](../tests/integration/assets/site-frontage.test.ts) supplies buildings and transport through the player registry. Cold geometry and native probes verify frontage without implying that a closed door offers interior access. Old catalog pins still open without substitution.
- **Transport and P20.** [Physical road evidence](../packages/generation/spatial/routes/README.md) covers separate levels, supported ramps, directed turns and exact external landings, checked against real visible and contact meshes. The grade-separated local network is not a city-scale auto-layout. [Independent walk joints](../packages/generation/spatial/routes/README.md) and the [upper doorway](../asset-packs/settlement/hall-shell/README.md) have standalone physical evidence. This earlier checkpoint had not yet demonstrated a compound command or an authoritative recovered exterior-to-underground route. See the newer local evidence above; P20 is still open.

**Visual counterexamples.** A local Chromium review of seven baseline scenes showed an almost flat high country, a canal-like river, and isolated shell meshes in the three-hollow scene. Structure checks and screenshots therefore remain distinct from visual acceptance. An environment-only Gamepad startup workaround was used in temporary diagnostic specs where needed; it was not added to the app. The pinned Chromium checks are desktop reference evidence, not a physical phone benchmark. Destruction is intentionally deferred at the owner's direction for this Stage 1 continuation.

## Recovery validation · 2026-12-12

[Architecture review](../reviews/2026-12-12-p20-recovery.md) · [Incremental fixes](GOAL_DRIVEN_MIGRATION.md#reproducible-extensions-and-recovery) · [P20](PROJECT_ISSUES.md#p20)

### Combined local checks

The clean [820939e snapshot](https://github.com/Fleynaro/Scenurgy/commit/820939ee72dc89441ae24d03184f2aa11783fb65) passed all **1,512 tests in 234 files** in one 211.30 s Vitest run, with 98.46% lines and 90.58% branches. Reproduce on Node 22.16 with `npm ci` followed by `npx vitest run --coverage --maxWorkers=2 --minWorkers=1 --no-isolate --testTimeout=30000 --hookTimeout=30000`. Per-case limits remain in force. Documentation, fixture tools, TypeScript and production build passed. This revision included a concurrent vehicle change with three ESLint failures in two truck modules. The [next vehicle integration](https://github.com/Fleynaro/Scenurgy/commit/a224f07b4aeb9f4772c91f008b9f0ef3b36bb1c3) fixed those callbacks. A separate clean worktree at that revision passed full ESLint, documentation checks, strict TypeScript and production bundling. The `scene` bundle still triggers Vite's size warning at 619.40 kB minified. Ten focused Vitest cases passed across trucks, installation of a third-party presentation and retained obligations.

The six [IndexedDB tests](../tests/browser/checkpoint-slot.spec.ts) passed again in 40.3 s on `a224f07` across the native reference and production browser configurations. The earlier `6c445c4` save and vehicle browser run passed ten checks in two profiles. Browser checks span revisions. Neither a complete browser sweep on one final revision nor a physical phone performance result is claimed. Prompt checks used local OpenAI-compatible transports without a paid endpoint. Stage 1 preflight on `820939e` still reports a missing release manifest, incomplete assertion mappings, unwired release suites and unavailable authorities for GD06, G24, Q03 and GP02. The [writer review](../reviews/2026-12-12-p20-recovery.md#follow-up-review-of-the-writer-and-recovered-scopes) and [next physical discriminator](GOAL_DRIVEN_MIGRATION.md#current-recovery-boundary) describe the outstanding P20 work.

### Recovery tests by change

The [follow-up review](../reviews/2026-12-12-p20-recovery.md#follow-up-review-of-the-writer-and-recovered-scopes) covers compressed obligations and foreign metadata. On the `6c445c4` production sources, the full local coverage invocation passed 226 of 231 files initially. Six tests timed out and another file timed out while loading. The five affected files passed all 48 tests in serial with default timeouts, covering all 1,498 cases across runs. Strict TypeScript, production build, ESLint, documentation checks and fixture tools passed locally. [Foundation on this snapshot](https://github.com/Fleynaro/Scenurgy/actions/runs/48908790042) passed 1,497 tests and timed out in the five-second Munificent variations case. The six [native IndexedDB checks](../tests/browser/checkpoint-slot.spec.ts) published in `820939e` passed locally on the reference and production profiles without a gamepad override. This included a real write and reopen of all five restrictions on the same retained resource.

The [retained constraints](../tests/integration/settlement/retained-obligations.test.ts) published through `9a652e5` passed 27 World checks and 29 site checks in focused runs. New service activation, an unchanged second observation and a retained type ceiling go through the installed registry. A separate test damages only the saved appendix digest. The installed reader rejects it even though poses and edges remain unchanged.

### Earlier validation snapshots

A clean Node 22.16 installation at `3793141` passed ESLint, documentation and fixture checks, 1,482 tests in 228 files, with 98.39% line and 90.31% branch coverage. TypeScript and production bundling passed. Both Chromium profiles passed eight focused vehicle and save checks, including a longer IndexedDB prefix. Thirty-two further checks exercised prompt selection for the world and individual models, workers, measured traversal, site and circulation, with positive and negative replay evidence on both profiles. GitHub Actions caught an unprivileged Vite config lookup in the simulated legacy import test. The [fix](https://github.com/Fleynaro/Scenurgy/commit/283dd82262efdfcabbfcf12d498e7ffd17467c39) passed all six build-graph cases locally without changing their assertions.

The [combined occupied survey](GOAL_DRIVEN_MIGRATION.md#a-retained-interior-and-a-new-crossing) reached cold recovery at three seeds and refused a blocked channel without leaking any changes. The local review included 36 Chromium images at two detail levels. The [comparison](images/p20-crossing.webp) condenses the near-detail run. Twenty-three separate site addition, foundation and budget tests passed on `37c322b`. The production build on `8fa2f8c` passed ten focused Playwright checks for recovered circulation, flight and focus, inspection, the editor and reviewed prompts.

A full intermediate coverage run passed 1,433 tests in 222 files on two workers with a 30 s local test and hook timeout. The complete two-profile browser run at `94e60aa` passed 200 of 206 on the first run. Five passed on serial retry. The remaining reference flight test passed at `7ddab89` with tracing disabled. The pinned Linux headless Chromium crashed on the native gamepad API here. The local launch exposed no gamepads and suppressed gamepad event subscriptions. No repository assertion or gamepad implementation was changed. A single all-green browser run on the final tree remains separate evidence.

The [integrated P20 audit](GOAL_DRIVEN_MIGRATION.md#integrated-recovery-audit) maps executable evidence through `7ddab89`. The interior review inspected six views with and without the enclosure at two detail levels. [Captured views](images/README.md#p20-engine-captures) include retained furniture, additive survey stock and recovered circulation. The final provider fault and conditional assessment group passed 25 tests plus strict TypeScript and targeted lint. The preceding branch snapshot passed production build, full ESLint, documentation links and seven fixture-tool checks. A local Chromium run exercised positive and intentionally invalid replay evidence on both browser profiles. These checks use software rendering and do not certify a mobile frame budget.

[Generation pack dependencies](GOAL_DRIVEN_MIGRATION.md#recovery-from-ec971b2--2026-12-12) passed 15 local tests in `pack-composition` and `furnishing-semantics` on Node 22.16.0. The checks cover module order, refusal before loading, type hierarchy, measured rejection, effective rules and cold reconstruction. This is incremental P20 evidence.

[Physical feedback](GOAL_DRIVEN_MIGRATION.md#physical-feedback-and-installed-stock) passed 19 graph, scheduler and negotiation tests, with 160 exhaustive comparisons. A further 30 tests covered survey planning, independent custom stock and worker transport. An early negative fixture marked a mandatory road over water and correctly produced a crossing. The corrected input explicitly forbids road coverage on the cut. The geometric oracle checks 120 survey variants.

[Incremental generation](GOAL_DRIVEN_MIGRATION.md#occupied-generation-and-policy-feedback) passed targeted floor, circulation, portal, survey and access checks. The new extension tests compare three survey seeds with the same host input, reverse module loading and reject a missing reading without publication. The local prompt and linked-policy run passed 38 checks including the loopback API, secret isolation, subset selection and refusal before a second provider call. TypeScript and targeted ESLint passed. No live model credentials were required.

## Playable checkpoint · 2026-12-12

**Release status is pending.** Choose **World composer** on the main menu, or **New world → Ready-made examples** for the [twenty-five portable inputs](../apps/client/player/examples/README.md). The four installed player capabilities cover streaming terrain, a measured passage, furniture layouts and site generation. A retained furniture edition can still read the old inputs. The full P01–P10 release compositions remain open.

### Inspecting a generation

Open [Rule explorer](../apps/client/player/inspector/README.md) to browse the full shipped policy inventory. Inspect draft reviews the formal command before launch. Generation report links the input to observed effects and readback, with a separate diagnostic export. Direct terrain hosts report measurements. The [browser tests](../tests/browser/generation-inspector.spec.ts) cover fresh and recovered sessions. This change keeps the saved format and existing catalog locks.

The [reviewed screenshots](../apps/client/player/inspector/README.md) cover catalog filters, the single-activity report and mobile entity details. Local verification on top of [27a09c0](https://github.com/Fleynaro/Scenurgy/commit/27a09c02305b08b6aecbefa74a67f338d72de9f2) passed the build, lint, formatting of the changed TypeScript and CSS files, documentation checks and seven fixture-tool tests. Vitest passed 1,143 tests in 189 files with 98.10% line and 88.58% branch coverage in the configured scope. All 38 targeted production Chromium cases passed, including eight for this inspector. Running coverage alongside software rendering initially timed out the Arclight sample and the free-flight case. The full Vitest rerun and separate free-flight rerun passed without changing the tests. The headless browser harness disabled gamepad discovery and its connection events. Physical phones and gamepads remain untested.

Reproduce with `npm run build`, `npm run lint`, `npm run test:docs`, `npm run test:fixture-tools` and `npx vitest run --coverage --maxWorkers=3 --minWorkers=1 --testTimeout=15000`. Then run `npx playwright test generation-inspector.spec.ts player-world.spec.ts player-presets.spec.ts player-roles.spec.ts player-requirements.spec.ts world-prompt.spec.ts furnishing.spec.ts site-editor.spec.ts shell.spec.ts free-flight.spec.ts --project=chromium-production --workers=1`.

### Mixed-scale composition

[Site catalog 1.4](../asset-packs/settlement/specialists/site/README.md#bounded-populations-and-named-terrain-in-14) accepts quantified roles, named individual members, actual provider caps and named terrain. It chooses a population, derives dependencies, tests placements and verifies the selected plan as one publication. The [ten new input files](../apps/client/player/examples/mixed-intent.md) and [reviewed renders](../apps/client/player/examples/mixed-sites.jpg) accompany four revised requests. Use the matching historical application for site checkpoints taken before the catalog change. The [migration record](GOAL_DRIVEN_MIGRATION.md#mixed-scale-checkpoint) covers the review findings, evidence and limits.

The production build succeeded locally. After incorporating the concurrent [Arclight update](https://github.com/Fleynaro/Scenurgy/commit/15afd520423fb8980d5158f0fe60e19d115ae1a6), 1,120 Vitest tests passed across 185 files, with 97.96% line and 88.03% branch coverage in the configured scope. [Sixty additional launches](../apps/client/player/examples/mixed-intent.md#seed-variation-after-integration) varied the seeds on every new input and checked recovery. The targeted Chromium run covered all 25 menu inputs, furnishing recovery, the editor and the prompt workflow in 36 tests. The [editor labels](../apps/client/player/site-editor/features.png) received a separate prompt rerun. Six browser checks passed again after integration, covering Arclight, furnishing and prompt authoring. On this headless host the test harness disabled gamepad discovery and its connection events to avoid a Chromium crash. The application does not include that workaround. The [translation checks](../apps/world-host/director-translation/README.md#mixed-scale-site-prompts) used isolated model replies and a scripted HTTP response. No live provider credential or physical phone was used. Stage 1 release verification is pending.

Run `npm run build`, `npm run lint`, `npm run test:docs`, `npm run test:fixture-tools` and `npm run test:coverage -- --maxWorkers=3 --minWorkers=1` from the repository root. The browser subset uses `npx playwright test player-examples.spec.ts furnishing.spec.ts world-prompt.spec.ts site-editor.spec.ts --project=chromium-production`. The repository-wide formatting check still lists 124 files. Comparing changed inputs against the incoming branch found no newly failing file. Unrelated reformatting is outside this checkpoint.

### Prompt authoring

[Optional Chat Completions](../apps/world-host/director-translation/README.md) supports [fresh worlds](../apps/client/player/world-prompt.png), additions to existing Director drafts and [edits to the current model](../apps/client/gallery/model-prompt.png). The local host reads server settings from the repository root. [Loopback tests](../tests/integration/generation/director-translation/vite-host.test.ts) cover both servers with a scripted responder. The configured MixRoute account and physical phones remain untested.

**What if? review.** The common goal is to propose validated editor input. An upland request and a site with directed services reuse installed form definitions and the same admission path as manual input. A new compatible provider appears through scoped discovery. A new compound form needs a codec. The [composer checks](../tests/unit/site-prompt.test.ts) reject reversed dependencies. An independent model trial with a Russian village description exposed a review failure when compact strokes expanded above the raw array limit. The [regression](../tests/integration/generation/director-translation/world-prompt.test.ts) keeps the external bound while admitting large local paint. A gallery chair and vegetation patch use their respective builder schemas and no World writer. A stale reply changes neither editor. One optional follow-up bounds context costs. This work adds no semantic rule, solver or geometry exception and closes no GD01–GD06 or P20 migration gate.

### Model library

The [catalog](../apps/client/gallery/README.md) exposes 35 renderable entries and 75 named examples across all six installed packs. The [grid](../apps/client/gallery/library.png) uses worker-generated views. The [workbench](../apps/client/gallery/workbench.png) opens one isolated Babylon scene. Local production Chromium review covered two examples and picking for each entry. The [browser suite](../tests/browser/model-library.spec.ts) checks lazy loading, card rotation, filtering, settings validation and model inspection. Physical-device timing and release acceptance remain open.

**What if? review.** A procedural chair, a surveyed site and a pinned courier use the same inspector contract. [Discovery tests](../tests/unit/model-library.test.ts) add an independent pack with an overlapping local ID and exercise invalid values, duplicate definitions and a failed import. Only the pack adapter knows how to emit its geometry. Examples live beside the builders. They never enter semantic planning or World state. The gallery supplies no new placement rules or evidence toward the P20 recovery gates.

### Navigation and free flight

The [player menu](../apps/client/ui/menu.png), generation workspace, terrain demo and diagnostics share a React document. The [read-only inspector](../apps/client/player/README.md#free-flight-and-selection) runs over the existing Babylon canvas. [Browser checks](../tests/browser/free-flight.spec.ts) exercise route retirement, fullscreen, flight from a walking view, real surface selection, misses and touch input. Development and production use the same route handling.

**What if? review.** A view lends the camera and resolves the nearest resident surface through its own geometry bindings. A renamed site object and a batched furniture part share the same controls. A streamed tree also needs a current instance index. [Foreign instances](../tests/integration/nature/tree-lease.test.ts) and [invalid material bindings](../tests/unit/static-surface-projection.test.ts) cannot identify a selection. Compatible content needs no new UI branch. A new projection can supply the optional [flight capability](../apps/client/player/capabilities/contract.ts) with its own ownership resolver. Without that capability the toolbar omits the action. No placement rules, publication gates or GD01–GD06 acceptance claims change. Physical-device performance and full [P15](PROJECT_ISSUES.md#p15) verification remain open.

### Site composition

The [spatial editor](../apps/client/player/site-editor/README.md) provides a 5–48 cell square grid with 1–10 metre spacing, sparse layers, hard positive and negative samples, bounded parcels, exact pins, batch additions and relationships. Compatible custom presets can return to the grid after a semantic hash comparison. Other requests retain their structured and JSON editors. The [World host](../asset-packs/settlement/specialists/site/README.md) accepts typed shapes, including aligned coarse fields, polylines, polygons and undirected networks. An optional translator can propose further constraints for review. Installation and input budgets limit which requirements can be admitted.

- [Twenty director requests](tests/GENERATION_GENERALIZATION.md) enter [the same World protocol](../tests/integration/generation/site-composition.test.ts), then reconstruct the published survey in a new journal. Six use independent recombinations. Negative controls include conflicting pins, a dry mooring, substitutions after a failed realization, rejected worker output and final offset checks. This is a regression set. New work needs new independent combinations.
- [Site stock](../asset-packs/settlement/site/README.md) offers thirteen functional interfaces and eighteen shape families. A [joint](../asset-packs/settlement/site/contact.ts) keeps a single seated work surface in reach as the survey spacing changes. Terrain and routes have a second checker. A hundred and twenty additional variations exercise [the spatial specialist](../tests/integration/settlement/site-spatial.test.ts).
- The [worker](../apps/client/compute/site/README.md) prepares the survey and both available construction levels. The [viewport](../apps/client/rendering/site/README.md) shows the active detail, provides named framing, picking and actual Havok movement. Use **Inspect ahead** to query the nearest visible surface. [Independent checks](../tests/integration/settlement/site-exploration.test.ts) cover openings, a bridge, blocked sight, the absence of support over open water and steep ground.
- Twenty of the examples are bounded sites. The largest featured region here spans 180 metres. A cave mouth does not prove a multi-level interior. A crossing does not prove watershed continuity across chunks. Full underground connectivity, nested cold interiors, city-scale streaming, prepared fracture, external pack coverage and measured physical-device acceptance remain open.

[Independent combinations](../tests/integration/generation/site-variants.test.ts) add 125 positive samples and ten contradictions through the public gateway. [World details](../asset-packs/settlement/specialists/site/decisions.ts) exposes grounded role decisions on a cold replay. A role can have several minimum interfaces before role creation. A compatible directed service links the two selected providers. [Catalog 1.3](../asset-packs/settlement/specialists/site/README.md#service-truth-and-versioning) refuses earlier 1.0 through 1.2 site previews. It separates a requested activity from the capabilities of an idle implementation and grades the full terrain patch below a land placement. It unifies pedestrian dimensions with [deck construction](../apps/client/rendering/site/README.md#walking-and-sight). Both the 40-workplace and 40-trade requests reach 80 separate roles on the full grid. A 41st independent request exceeds this installation's role budget before publication. Inspect the [sketch](../apps/client/player/site-editor/composer.png), [ten canvases](../apps/client/player/examples/sites.jpg) and [architectural matrix](../asset-packs/settlement/builders/site/stock-styles.webp). These are development captures.

### Goal-driven recovery

Open **A seated workspace** to request a functional use without specifying any objects. The [portable input](../apps/client/player/examples/seated-workspace.json) declares no roles. The engine derives a work surface, compatible seating, the exact assignment and its access and clearance checks. [The migration inventory](GOAL_DRIVEN_MIGRATION.md) maps each current generation path to implementation, evidence and remaining limits. P20 and T05g are still open. The [access API](../asset-packs/settlement/specialists/access/README.md#request-a-connection-without-enumerating-roles) shares the same goal planner and can infer both roles for a dry path or water crossing. Access and furnishing still have separate spatial policies. The default dispatcher excludes the finite hall and crossing readers.

### Rules, geometry and readback

- [Typed formal roles](../packages/solver/rules/README.md) let installed programs bind differently named request variables by type. Positive direct obligations may activate another rule within the same owner. Truth still requires independent evidence. The finite default policy checks one nominated default and keeps uncertainty when its alternatives are unproven. With multiple groundings, the finite solver needs a specific loss common to all feasible assignments and a witness preserving all other groundings. A [512-model independent oracle](../tests/unit/finite-search.test.ts) covers small competing cases. Multiple interacting default priorities and arbitrary recursive role generation remain open.
- [Functional assignment](../asset-packs/interior/layout/README.md) gives a station an assigned user, followed by access, clearance and ordinary orientation. A mandatory contrary direction excludes that default only for that pair. The workstation installation supports existing Table and Chair providers. An unassigned spare receives its own floor pose. No venue, profession or prop name is a special case in the solver. Automatic staffing and unbounded type-to-role synthesis remain unimplemented.
- A fresh intent can now attach [one local construction rule](../asset-packs/interior/specialists/furnishing/README.md#construction-choices-for-a-functional-group) to an entire assigned set. The two-station example uses separate timber and upholstery obligations. Changing the rule owner changes the reference builds. An incompatible exact requirement on one assigned seat prevents all stock work and publication. The supported scope is unconditional hard choices of timber and construction, with independent verification of the original rule against measured stock.
- The [furnishing host](../asset-packs/interior/specialists/furnishing/README.md) measures support ports and transformed bodies independently of the worker's layout search. The 8 × 8 m survey admits up to eight new objects in one publication. Duplicate ownership, unrelated exceptions, a rejected gap, contact failure and overlapping supported furniture cannot publish. Both fresh and continued views use the retained bindings. Five fresh owners require ten reference builds. A cold view performs five new probes. A copied receipt, changed writer or foreign journal cannot reuse the immediate launch path. The [public protocol tests](../tests/integration/generation/furnishing.test.ts) distinguish certified empty lists from ungranted reads and reuse existing owners with new variable names, no movement and one durable command receipt. They do not cover adding objects to an occupied floor.
- In the [reviewed single-table view](../apps/client/player/furnishing.png), over forty individually selectable parts use nine native object submeshes across five owners. The draw count excludes the backplate and shadow pass. [Worker finish grouping](../apps/client/rendering/finish-batches.ts) preserves triangle identity. [Babylon view matrices](../tests/unit/preview-framing.test.ts) check all corners for 160 camera configurations. The [second view](../apps/client/player/examples/workshop.png) has two separate use groups and a spare.

### Camera-driven provider detail

The [furniture viewport](../apps/client/player/README.md) uses [projected geometric error](../apps/client/rendering/README.md#adaptive-provider-levels) to request real near and far provider geometry. The [browser exercise](../tests/browser/player-detail.spec.ts) changed five owners at seed 41001 from [37,632 object triangles up close](../apps/client/player/furniture-near.png) to [768 in the distant shot](../apps/client/player/furniture-far.png), with the original recipe, revision and all four assigned seats after returning. These are actual active mesh index counts. They exclude extra render passes and imply no particular device frame rate.

The [lease regression](../tests/unit/detail-stream.test.ts) holds the previous level during an upload failure, discards late replies on camera reversal or binding changes and counts two simultaneous owners plus at most one staged replacement. This bounded display path uses a single live camera. Multi-camera choice is tested separately. City-scale upload timing, visible damage across levels, terrain and cave replacement guarantees and G23 acceptance remain open.

### Input and observation

[Schema editing](../apps/world-host/request-editor/README.md) uses the active catalog, request-local entity and shape arguments and exact dimensional input. The [role editor](../tests/browser/player-roles.spec.ts) adds a fifth seat and assigns it through a regular predicate. Renaming or removing a referenced role is refused without losing the draft. A construction rule selected by the form also governs the new seat. Downloading or importing a custom preset retains the seed and original numeric tokens while allocating a fresh host-owned identity. The [translator](../apps/world-host/director-translation/README.md) is opt-in. Browser tests cover the review and discard UI, errors and stale responses. Deterministic CI uses scripted responses. A separate [live development run](../apps/world-host/director-translation/README.md#scoped-vocabulary-and-live-development-check) exercised Russian requests through a temporary language model relay, including one browser generation after review and one clarification. Unrestricted language quality, a deployed operator service and release-grade evidence remain unverified.

[Walking](../apps/client/player/grounded-view.ts) uses the accepted native static contacts. [Sight](../apps/client/player/perception/README.md) runs on demand with a retained [worker index](../apps/client/perception/worker/README.md). Nine rays yield observer-approved surface cues. Movement retires the old readout. Two sheets with transmission 0.8 give 0.64 in the independent fixture. This covers a bounded observer and static surfaces. The full perception RPC, fracture interaction and two-bay window acceptance are pending.

### Independent residency

[Detail scheduling and frontier handoff](../packages/generation/spatial/detail/README.md) retain live support until a proposed destination is resident and separately verified. One caller can release its demand without evicting a sibling's dependencies. The [64-shell exercise](../tests/integration/generation/interior-demand.test.ts) builds a hall and 63 cottages before any interior or underground materialization. Four later requests add one slab, stair, chair and underground sector. The selected cold revisit requires just five calls. CPU arrays, reservations and cancellation are measured separately from GPU or native residency. The [native seam tests](../tests/integration/settlement/detail-frontier.test.ts) hold a capsule on the source during an unready or superseded load, then cross each verified cottage or rock seam in 16 steps of 125 mm and measure the destination support before releasing the source. Browser-driven streaming across these seams and a playable 64-building town remain open.

### Remaining work by task

Use the [full dependency table](STAGE_1_WORLD_GENERATOR_PLAN.md#task-dependencies) for exit criteria. Each row below has open acceptance work. A positive example alone cannot certify every setting, seed or device.

| Tasks | Available now | Important remaining checks |
| --- | --- | --- |
| T01, T01u | Foundation CI, diagnostics and a responsive player shell | Device baseline, collector deployment, full preview lifecycle and reproducible release environment |
| T02, T03 | Typed admission and catalog queries, World transactions, fenced publication, replay and bound direct-scope reads | Complete starter vocabulary and full authorization and live persistence schedules |
| T04 | Finite assignment, propagation, role aliases, typed program matching and bounded default trials | General role demands and coupled choices with several interacting exceptions |
| T05, T05m | Chair, table and two authored couriers, PBR profiles, worker construction, batch picking | Independent walkway installation, two settings with a guest and named subject, slot overrides and complete material graph evidence |
| T05p, T05l | Native contacts and grounded sweeps, adaptive furniture levels, retained picking and port checks | Cross-chunk live replacement, damage-aware detail, physical response and resource cleanup at load |
| T05u | Standalone Studio and real builder views | Theme packs, mixing and fallback, all required labs and presentation isolation |
| T06, T07 | Measured site and portal operations, elevation tiles, water and vegetation, bounded camera demand | Region-scale shared feature ownership, full watershed, protected routes and mixed-detail joins |
| T06v, T06d | Worker-based optical checks, retained construction and physical references | Complete observer RPC, prepared fracture, physical detachment, idempotent damage and recovery during a split |
| T08, T09 | Joined building and crossing proofs, demand-driven interiors, a walkable cut and a separate closed chamber network test | One authoritative river-town composition with an alternate layout, continuous stacked caves and a cellar route |
| T09p, T10u | Fifteen editable examples, a painted map, structured edits, custom files, optional text review and a common menu | Ten complete playable presets with alternates and classified failures, input parity and a configured model smoke |
| T10, T10a | Per-demand resource leases, verified native handoff, cold root and child recovery | Live browser handoff across detail units and the complete two-bay repaint, damage, activation and restart sequence |
| T11 | Read-only release preflight | Accepted assertion coverage, trusted evidence and executable profiles for the same candidate including a physical phone |

For commands, outstanding criteria and independent evidence see the [release checklist](STAGE_1_RELEASE_CHECKLIST.md#integrated-player-evidence). Subsequent sections preserve the sequence of earlier checkpoints and their limitations at the time.

## Earlier checkpoints

T01 software foundation and initial T01u GUI are tested but remain open for physical mobile, collector deployment, broader coverage and preview lifecycle. T02 provides strict typed admission, scoped catalog and pins, symbolic rule/override/quantifier IR, exact polygon admission and authored identity metadata; release vocabulary, complete authority and form/schema parity remain open.

T03 now adds immutable World snapshots, persistent entity/subject/relation indexes, an in-memory fenced journal, exact logical closure, replay, authorized current-revision queries, a transient observation fence and common discovery/query/generation admission. No physical verifier, complete persistence adapter or generation execution is claimed.

T04 is in progress. The [current local checkpoint](#local-t04-identity-cuts-rule-budgets-and-seeded-ties) connects admitted identity constraints to branch-local propagation, applies cumulative rule limits and resolves comparable objective ties from the World seed. T05 onward and the Stage 1 release gates remain open.

The [latest implementation checkpoint](#integrated-stage-1-checkpoint) records partial T05m/T05p/T06/T07 work and an explicit T10 checkpoint archive. These increments do not close the Stage 1 release or its physical-mobile gate.

The [terrain viewer checkpoint](#world-terrain-viewer-and-bounded-nature-specialists) adds a reachable terrain demo and separate verified hydrology, vegetation and physical-contact building blocks. The general Stage 1 generator and release gates remain open.

The [streaming scenery checkpoint](#camera-demand-visible-water-and-vegetation) extends the bounded viewer and adds independent terrain approach evidence. It is not release acceptance.

The [joint river-site checkpoint](#joint-river-site-through-worldgenerate) binds and verifies terrain, river, plot and approach in one public command for one finite surveyed edition. Cities, generalized waterways and walking/road release gates remain open.

The branch incorporates the 2026-12-11 main-branch plan revision. Continue from the [pre-T05 regressions](STAGE_1_WORLD_GENERATOR_PLAN.md#before-integrating-the-first-builders), including canonical units, commitment groups, command receipt and cancellation semantics, revision policy and shared first genesis.

## Demand-led access and scoped relational rules

The [composition ADR](adr/0003-demand-led-composition.md) separates authored semantics,
contextual evaluation, capability enumeration, spatial evidence and the World writer. The
[client map](../apps/client/README.md#which-layer-owns-what) shows each owner. Authored
[settlement access rules](../asset-packs/settlement/semantics/README.md) quantify only over the
admitted area's own passage; complete observed water adds a crossing obligation. A single
catalog and public World.Generate dispatch resolve dry support or a feasible spanning
solution, with no request-selected implementation or named scenario. The host reconstructs
the selected mesh and collision, rechecks the logical binding at F11, and can recover the
retained result without another write. The
[access integration cases](../tests/integration/generation/access-policy.test.ts) include
wrong-owner, unknown water, an unsupported span and an additional hard bounding shape.
Specialist preparation and readback report low-cardinality OpenTelemetry operations.

The solver's [scoped relational-rule tests](../tests/integration/generation/relational-rules/README.md)
exercise another axis: a declared relationship can activate a second rule for exactly the
bound owner (for example one table's seats), without becoming evidence that the resulting
spacing constraint is satisfied. The same rules also apply to a different furniture context.
Unrelated branches and incomplete reads cannot become inherited permissions or negative facts.

These are finite increments towards T04/T05: one fresh surveyed strip in the access install,
and positive acyclic relational composition in the solver. No arbitrary or occupied-World
synthesis, recursive rule closure, native movement proof or full Stage 1 acceptance is
claimed. The historical cottage, hall and crossing records keep their existing pins;
they are not a template for adding a directory or solver path per scenario.

## Headless parcel and entrance placement migration

The old [four- and five-role river editions](../asset-packs/settlement/compatibility/river-site/README.md)
live in the headless host. The browser only [projects accepted geometry](../apps/client/rendering/previews/README.md).
The same two published catalogs and canonical command format remain available. The
[legacy integration](../tests/integration/settlement/semantic-river-house.test.ts) checks the
original catalog locks and exact cottage witness, as well as command replay and failure fencing.

[Settlement frontage policy](../asset-packs/settlement/semantics/building-frontage.ts) owns
support and entrance obligations. Assigned membership triggers an obligation; it does not
prove physical support or grant placement permission. The historical lock registers only its
original operation metadata. The settlement [geometric builder](../asset-packs/settlement/parcels/frontage-placement.ts)
checks bounded candidate transforms against the surveyed parcel, triangulated support, approach
and roof clearance envelope. Alternate insets and directions are supported by this one algorithm
without referring to rivers, cottages or caller role names. The pack [flush entrance verifier](../asset-packs/settlement/geometry/flush-entrance.ts)
joins separately measured shell and exterior data. F11/cold readback verifies the exact
selected pose and retains the original World evidence. OTel covers geometric planning and verification.

This is bounded frontage migration evidence, not a general route planner: only straight,
at-grade approaches and cardinal placement are covered. Fresh generalized frontage rules are
tested under a separately installed catalog; the legacy public gateway does not silently
enable those rules or change its saved contracts. Multi-entrance, obstructed or sloped sites,
and the rest of F05's general coupled worker orchestration remain open.

## Painted fields guide measured placement

A sparse, bounded cell-constant field already admitted by the normal schema now has an exact
runtime read. Exact decimal cell ownership and positive-area rectangle coverage prevent a
painted anchor, a local frame with matching coordinates, or an unpainted cell from standing
in for known whole-footprint evidence. The dimensionless `spatial:fieldAtLeast` operation
reuses ordinary hard and soft constraints. It does not assign the geometry or reserve space.

The [painted placement integration](../tests/integration/settlement/painted-placement.test.ts)
passes the same admitted semantic program real frontage alternatives for two different roles
and physical frames. Moving paint selects a different pose; a hard painted restriction wins
over a different preference. Missing coverage and mismatched frame do not satisfy the
hard root. The side supplying geometry rechecks the exact chosen placement. Pack modules have
no scenario-specific route, vegetation or building names, and the older frontage plan/readback
keeps its published behavior.

This is prepublication evidence through admission, logical search and specialist readback,
not a Studio brush UI or a new durable painted World format. It does not close
[SL02–SL10](SPATIAL_LAYOUT_PLAN.md#7-implementation-scope-and-regression-gates), solve
arbitrary polygons or interpolate categorical hints. New installed public generation needs to
retain the exact admitted field and chosen evidence at the F11 boundary before publishing.

## First player launch and cold resume

The [player route](../apps/client/player/README.md) now opens from the normal cold menu, without
the diagnostic probe. The explicit seed form starts the real offline terrain World.Generate,
then installs the measured near/far terrain and independently checked static contact window.
The same window already exposed by the terrain viewer supports camera movement and resource
release. The menu itself still loads no runtime terrain renderer, Babylon, or worker.

The user can save the accepted root World to one named local checkpoint and use Continue after
opening a fresh document. IndexedDB compares the slot stamp observed by the opening tab and
updates the archive and pointer in the same transaction; a stale tab cannot silently replace
the previous save. Continue checks the installed catalog against the stored identity, then
replays events and receipts into a fresh continuation timeline, without generating a replacement
World. Camera pose is presentation, not a save event; continued forks are read-only in this
terrain slice. [Browser tests](../tests/browser/player-world.spec.ts) cover a cold start,
exploration, save/reopen, missing checkpoint and explicit cancel.

This starts the player portion of T10u but does not close it. The three required creation paths,
ten presets, runtime movement/recovery, joined T10a, and physical G24 remain gates in the
[release checklist](STAGE_1_RELEASE_CHECKLIST.md).

## Terrain passage from the player menu

**New world → Terrain passage** sends the same bounded declarative requirements as the
headless installation: a directed path, minimum clear width and headroom in its admitted
frame. The selected installed editor and presentation are keyed by an exact catalog lock,
not by a particular scene name. The ordinary World.Generate editor, writer and first-view
fences still apply. The renderer consumes the exact retained still geometry; it does not
build a cave or publish World facts.

Saved roots share the existing local slot without replacing an earlier good save on a
rejected attempt. **Continue** opens a separated child timeline and validates the original
World evidence before materializing its view. The derived fork does not grant the old
writer's authority. The browser witnesses are linked from the
[player test documentation](../tests/browser/README.md).

This is one finite authored terrain-passage scope, not the full six-room P07 preset or
multilevel natural cave. Orbiting a rendered view is not physical player traversal,
demand-led underground streaming, or mobile acceptance. The current bounded passage
runs the host in the browser realm; the surface terrain installation retains its compute
worker. A small checked first view does not establish an off-main-thread/mobile budget.

In the reviewed development and built browser captures, the approach sees a distinct
opening, shaded inner wall, and continuous floor. This neutral 12 m survey does not
represent final terrain, materials, landmarks or art quality.

## Original T01 bootstrap history

T01 has started. The initial workspace pins direct dependencies and includes strict TypeScript, ESLint, Prettier, Vite, Vitest, fast-check and Playwright; a real Babylon/Havok smoke path, one worker echo with explicit W3C context, a test clock, an independent negative-control oracle and README presence/local link checks. These are code changes, not verified outcomes.

The authoring environment could not resolve github.com or registry.npmjs.org. Local execution remains unavailable. [First CI run](https://github.com/Fleynaro/Scenurgy/actions/runs/48597391586) installed npm dependencies and Chromium successfully, then failed TypeScript checking on Playwright's reducedMotion option (TS2769). The follow-up moves it to contextOptions. A generated lockfile is in the first run artifact, not yet committed. Lint, Vitest, browser screenshot and mobile measurement remain unverified. The selected provisional mobile reference profile is a physical Android phone with a midrange GPU, 4 GB RAM, Chromium, 60 Hz and native resolution; the exact available model/OS/browser build must be recorded before measurement. Do not claim G24 from desktop emulation.

T01 remains open: dependency lock and CI results, actual capture and inspection, physics and rendering validation, worker/transfer/frame/long-task/resource counters, structured fixture reports/repro CLI, full documentation checks and telemetry collector/metrics/export failure evidence are required. T01u through T11 are not implemented. No issue or release gate is marked VERIFIED. No owner-approved architecture invariant or acceptance threshold has been changed.

## Second CI run

[Run 2](https://github.com/Fleynaro/Scenurgy/actions/runs/48597757415) passed strict TypeScript checking but failed lint with 11 diagnostics. The next commit replaces the callback-mutated boolean with an AbortController, types OpenTelemetry carrier callbacks, and corrects void-returning test callbacks without suppressing any lint rule. All downstream checks await rerun.

## Extended T01 probe

Implemented bounded frame timing, long-task availability and counts, live scene resource counts, a real 4 KiB round-trip transfer, abort fencing, an analytic sphere/floor contact check and versioned positive/negative fixture reports with an oracle replay CLI. The metrics are diagnostic and not a G24 pass. Full report environment pins, device run, telemetry export stack and provider fixtures remain pending. CI evidence will be recorded after execution.

[Run 3](https://github.com/Fleynaro/Scenurgy/actions/runs/48598305591) reduced lint failures from 11 to 2, both caused by static narrowing across asynchronous lifecycle checks. The following change reads the live signal through a predicate instead of removing cancellation checks. A temporary branch-scoped bootstrap workflow is added to commit npm's generated lockfile; ordinary validation remains read-only.

## Locked dependencies and first executed test suite

The [one-time lock run](https://github.com/Fleynaro/Scenurgy/actions/runs/48598920999) successfully committed package-lock.json ([e89eb38](https://github.com/Fleynaro/Scenurgy/commit/e89eb38fe042f25cf9563e7c364ac39534ec13b7)). Removed its write-enabled workflow; normal CI now uses npm ci. [Run 5](https://github.com/Fleynaro/Scenurgy/actions/runs/48598920114) passed typecheck, strict lint, current documentation checks, 15 Vitest cases and the production build. Coverage was 100% for the two included test-harness modules only. Browser failed due to ambiguous status role and a double-escaped seed regex, confirmed from the downloaded Playwright trace. The follow-up fixes both and adds a negative seed case. Build warned of a 5.19 MB minified entry bundle; direct Babylon imports and dynamic renderer loading are introduced and must be measured again. Browser and mobile evidence remain pending.

[Run 6](https://github.com/Fleynaro/Scenurgy/actions/runs/48599551469) used npm ci successfully and passed typecheck, lint, docs, 15 Vitest tests and production build. The initial JS chunk fell from 5190.93 kB minified / 1152.91 kB gzip to 42.07 kB / 13.42 kB; the lazy renderer is 1201.52 kB / 299.94 kB, with separate shader and WASM assets. This is bundle-size evidence, not an FPS improvement claim. Invalid seed test passed; real worker trace correlation succeeded in the downloaded Playwright trace. The actual browser then failed Havok initialization because Vite dev dependency prebundling served HTML in place of the adjacent WASM file. The next commit excludes Havok from dev prebundling and adds separate dev/production browser cases, right-handed scene mode and FPS/P99 counters. The documented Babylon/Vite workaround is referenced in vite.config.ts and verified only by the next run.

## First passing end-to-end foundation candidate

[Run 7](https://github.com/Fleynaro/Scenurgy/actions/runs/48600166554) on [9a11456](https://github.com/Fleynaro/Scenurgy/commit/9a114566dd36cab5e51f324cfd271b625f73665a) completed npm ci, strict typecheck/lint, documentation check, 16 Vitest tests, production build and four Playwright tests across dev and production. Real worker trace correlation and 8192 transferred bytes, actual Havok sphere/floor contact, PBR rendering and cleanup command succeeded. Coverage 100% applies to the two harness modules only, not the whole engine. [Artifact](https://github.com/Fleynaro/Scenurgy/actions/runs/48600166554/artifacts/16430652038) contains the captured PNGs and reports. Both original 1068x520 screenshots were opened and inspected: sphere and floor rendered with expected material distinction, but contact looked visually ambiguous without a shadow. A reference-lighting shadow improvement remains pending. Original SHA-256: dev `9f7b5adbbc42acc463bd7c7dcb33d79147fed73258337c1ade4b56854ac39fbe`; production `13301c1b0026a4b06bc6b2c78674a4a8fe4b5f5c473d061e32d94cff50570867`. Actual contact heights were approximately 0.70001 m and 0.70000 m against the independent 0.7 m expectation. Short software-renderer samples (38/44 intervals) are not physical performance evidence; P99 was about 83/82 ms and long-task counts 2/1. Do not certify G24.

[Run 8](https://github.com/Fleynaro/Scenurgy/actions/runs/48600505124) introduced repository-wide README/local link/anchor checks with two parser tests; both passed, but four valid directory links ending in `/` were incorrectly rejected. [899a002](https://github.com/Fleynaro/Scenurgy/commit/899a00245886603d1d48223f3e31729af23de3cf) normalizes trailing separators. Recheck the new candidate. Automatic CLI replay in CI and explicit report-file export remain pending. A multi-file branch ref update failed; unpushed candidate commits do not count as implemented changes.

T01 remains in progress: no full release gate, actual physical mobile profile, complete report pins/reproduction, whole-production coverage, or OTLP collector/metrics backend is verified. No T02–T11 features are claimed.

## T01u initial shell and reference visual improvements

[Run 11](https://github.com/Fleynaro/Scenurgy/actions/runs/48600969364) passed the updated documentation check and all preceding foundation checks. Implemented the neutral DOM/vector cold menu, cosmetic preferences, keyboard-accessible native settings dialog, separate Studio HTML entry with a lazy one-engine fixture, and actual directional shadow mapping for the contact reference. Player generation/save controls remain disabled with an explicit reason. Added browser tests and explicit fixture JSON files. These changes require fresh CI and visual review; U1/UI01 is not yet verified. T01's mobile and telemetry gaps remain open; the shell work builds only on the already passing browser prerequisite, without asserting T01 release completion.

[Run 12](https://github.com/Fleynaro/Scenurgy/actions/runs/48602176617) passed typecheck, lint, 19-directory/41-file documentation checks, 16 Vitest tests, build, both reference physics cases, both menu cases and the production Studio preview. Three browser cases failed: invalid-seed tests still targeted the old menu URL, and the dev Studio HTML referenced a source file outside the Vite root as a browser URL. Correct the test route and add a root module bridge without merging Studio into the player bundle. Rerun all eight cases.

## OTLP and visual review follow-up

Run 12's actual desktop/mobile player, production Studio, and both reference-scene PNGs were opened. The neutral menu is readable but the desktop title wrapped excessively and the primary action was below the 800px viewport; tighten layout and add an independent bounding-box check. The first directional shadow was still not visibly distinguishable, so use a fixed finite shadow projection and Poisson sampling, then recapture. Do not approve the visual gate until new screenshots are reviewed.

Added the official opt-in OTLP/HTTP trace, log and metric exporters and a pinned local-only Grafana LGTM Compose stack. The receiver tests check actual wire requests and error isolation. Dependency lock refresh is required, then CI and actual collector validation. Network export remains disabled by default. No mobile evidence or release gate is claimed.

[Run 13](https://github.com/Fleynaro/Scenurgy/actions/runs/48603007715) completed successfully: 16 Vitest, two documentation parser tests, 19 maintained directories/41 Markdown files, and eight Playwright cases in dev/production. Cold player JS was 1.42 kB minified / 0.65 kB gzip (plus HTML, CSS and shared module preload helper); Studio entry was 0.74 kB / 0.45 kB. The [telemetry dependency resolution](https://github.com/Fleynaro/Scenurgy/actions/runs/48603803723) committed the exact lock at [124e790](https://github.com/Fleynaro/Scenurgy/commit/124e7907721b4f9643b102bd83e13d5375a67643); remove the write-enabled helper and rerun. Added exact build/lock/profile/seed browser evidence and a replay CLI that refuses mismatched source or lock instead of silently using new code. The new positive/negative replay check is part of verify:foundation.

## First shared deterministic contract primitives

Added the dependency-free @scenurgy/contracts workspace as an M0/T02 prerequisite: bounded canonical JSON encoding and SHA-256, JSON Pointer errors, canonical decimal World seed (safe integer shorthand and lossless 128-bit entropy), versioned logical seed digest independent of scheduling, and unit/property vectors against Node's independent hash implementation. The lock adds only a dependency-free workspace/link entry. This is not a full T02 gateway/catalog/units implementation or a G01 pass; full strict wire decoding and schema-aware normalization remain pending. Initial coverage includes these new pure modules; tests and browser-worker parity must be verified before closing the corresponding task.

The real browser transport now also computes the same logical seed digest in the worker and main realm and compares against an independent Node SHA-256 reference vector. This is cross-runtime contract evidence when both browser profiles pass, not a complete generation solver or dense sampler.

## Verified code candidate 9f2f583 — GUI, OTLP and deterministic contracts

[Foundation run](https://github.com/Fleynaro/Scenurgy/actions/runs/48605503430) on [9f2f583](https://github.com/Fleynaro/Scenurgy/commit/9f2f583887da1f7b6ea1579e926c8483dfbe47ee) passed locked installation, strict TypeScript and ESLint, two documentation parser tests, 22 maintained directories/44 Markdown files, 26 Vitest tests (8 files), production build and 8 Playwright tests in dev/production. Positive oracle CLI replay passed in both profiles; both injected-negative CLI runs intentionally returned code 1 with expected 1729/actual 1728. The aggregate verification passed. Coverage for the included contracts and test-harness modules: 99.09% statements/lines, 98.36% branches, 100% functions. This is not whole-production coverage. Three OTLP tests verified actual HTTP JSON traces, correlated logs, metrics and failure isolation using an independent local receiver; no actual Docker/Grafana backend or opt-in browser collector path has been run yet.

[Evidence artifact](https://github.com/Fleynaro/Scenurgy/actions/runs/48605503430/artifacts/16433099102) includes PNGs, exact browser-evidence JSON, positive/negative reports and performance counters. Environment Linux x64, Node 22.16.0, pinned Chromium 134.0.6998.35, desktop viewport 1280x800. Lock SHA-256 `63f22b4809cbd3b0e3449683409ad76302530c5bb0515536db73a6c1f6168d6a`. Both actual main/worker logical seed hashes agreed with the independent Node SHA-256 vector `e60bc2eda47801558b187964876d5837c630eabaf5dd3cd83e6efe6cbed54e74`. Both physics contact heights were 0.6999999284744263 m. The revised desktop menu and 360x800 high-contrast mobile-emulated menu were opened and visually inspected. The primary action now fits the 800px desktop viewport; no horizontal overflow on the emulated phone. The actual rendered contact shadow is visible in both profiles. Both Studio screenshots were opened and inspected. Dev/production menu and reference PNGs have identical byte hashes, while Studio capture timing differs. No golden baseline has been promoted.

| Capture | SHA-256 |
| --- | --- |
| Desktop menu (both profiles) | `5d9dadaabd9397a424a8d18d517cd0237f34145f4ba79c1e424204b826c478bb` |
| Mobile-emulated high-contrast menu (both) | `fc7009e2b26d8c67901b233dceca8ae9fdb548e4afda9f96b10737702f3647a5` |
| PBR/physics reference (both) | `2ba9ea302878b8c4e611e849110fc43b28085cfa9d793fd6fa218dcb7d86e70c` |
| Studio production | `def0ee0af6f1b4b4053d3ec4b1cfe16d4fca7a15b05e2b2ccb15eab2e49e6718` |
| Studio dev | `f578b7045c350d532f5f78c2fbd42b1319841663ba4e37b5383cd38ec1fcf961` |

Software-rendered short samples after shadow changes are slower: dev 32 intervals, P95 61.3 ms/P99 159.5 ms, 17 delivered long tasks; production 35 intervals, P95 69.1 ms/P99 169.6 ms, 34 long tasks. These are uncontrolled CI/startup samples, not a steady-state or physical mobile comparison; do not claim a performance improvement or G24. Shadow quality/budget requires real GPU profiling. Keep the 1.42 kB cold menu JS separate from Babylon. Replay CLI validates exact source/lock/profile/version, but full browser replay as a separate invocation was not executed in CI; only the real browser fixture and its positive/negative oracle replays were run.

**Task state at 9f2f583.** T01 software foundation is substantially implemented and tested, but remains open for physical mobile baseline, actual LGTM and enabled browser export smoke, broader production coverage, and complete reproducibility/environment evidence. T01u initial neutral menu/standalone preview is tested, but reusable preview composition, repeated open/close/recovery and full UI01/mobile evidence remain pending. T02 deterministic primitives and cross-realm seed parity are tested; strict wire decoder, IDs/units, catalog/lock/aliases, typed IR, public gateway and ten preset metadata remain unimplemented. T03–T11 are not implemented. No owner-approved gate was weakened or marked complete.

## T02 strict wire boundary

Added a bounded duplicate-aware JSON grammar pass, distinct branded request-local/durable/catalog IDs and initial canonical SI quantity normalization with source pointers. No generation provider is invoked. This is a partial G01 prerequisite, not the director fixture or complete unit vocabulary. CI evidence pending.

## T02 metadata registry

Added immutable metadata catalog with exact version/digest pins, namespace ownership, type cycle checks, scoped aliases and bounded lock/query-bound discovery. The installed manifests are trusted metadata; actual artifact-byte verification, typed operand schemas, gateway and fixture registration still require implementation. CI pending.

[Wire CI](https://github.com/Fleynaro/Scenurgy/actions/runs/48607960516) passed typecheck and stopped at five lint diagnostics (literal-control regex and unsafe Vitest asymmetric matcher typing). Follow-up explicitly checks raw control code points and uses typed catch/match assertions; no lint rule is suppressed.

## T02 first typed director admission

Registered operation signatures and property applicability/ownership; shared JSON/TS gateway admits the full documented c1–c12 river-town request into a typed role/term IR and computes a canonical command digest. Host authority fences World, timeline, scope, seed, catalog and setting. Discovery uses the same boundary. Tests use synthetic metadata, not content providers. Rule/override/field/graph, full schema generation, polymorphic operands, subject/design compatibility, durable query and commit are incomplete. No G01/G05/G14 gate is claimed; fresh CI pending.

The [wire/catalog CI](https://github.com/Fleynaro/Scenurgy/actions/runs/48608467436) passed typecheck/lint, 34 Vitest tests, eight browser tests and positive/negative replay. Scoped coverage was 99.59% statements/lines, 97.93% branches and 100% functions. Added all ten planned preset metadata entries in the test harness (P01–P10, exact documented seeds, initial focus, expected producer responsibilities and evidence). No preset is runnable or advertised as generated. The concrete pinned capability mapping, witness, request and provider tests remain pending.

[Director admission CI](https://github.com/Fleynaro/Scenurgy/actions/runs/48609210783) passed 37 Vitest, eight browser cases, strict lint/typecheck and replay. Coverage for included contracts/harness was 97.32% statements/lines, 86.63% branches, 100% functions; gateway branches alone were 66.9%, below the eventual critical-kernel floor. Follow-up adds domain-variable signatures, explicit membership relation metadata, metric dimensions, temporal property rejection and correct scope-unit diagnostics. No solver/World mutation is implemented. Recheck all new behavior.

## Verified T02 boundary candidate b6891e5

[CI run](https://github.com/Fleynaro/Scenurgy/actions/runs/48609881421) passed locked install, strict typecheck/lint, documentation, 39 Vitest tests (12 files), production build, eight Playwright cases and positive/negative replay. Scoped coverage: 97.20% statements/lines, 86.15% branches, 98.73% functions; gateway alone 95.15% lines and 69.48% branches, below the planned critical-kernel branch target. The test verifies the documented river-town constraints, JSON/object parity, canonical order and seed, explicit quantity conversions, incompatible dimensions, alias isolation, reciprocal membership relations, static/temporal separation and ten preset metadata entries. The typed authoring facade on [246f8ad](https://github.com/Fleynaro/Scenurgy/commit/246f8add5ef2ff4f2bd0666a3796a09744145c76) delegates to the same gateway and uses the same fixture; [its run](https://github.com/Fleynaro/Scenurgy/actions/runs/48610127808) was in progress when this evidence entry was prepared.

Remaining T02 work: complete schema-derived JSON Schema export, scoped rules/overrides and quantifiers, sparse field/graph and robust geometry validation, registered complete units and unknown/absence domains, content byte/dependency/edition/design/subject validation, richer evidence/provider discovery, full input-form parity, host telemetry integration and diagnostic branch coverage. No G01/G05/G14 gate is marked complete. T03 awaits the durable World authority/journal; no success or commitment is returned by admission. Existing T01 physical mobile, actual collector and reusable preview gaps are unchanged.

## T02 lexical rule and quantifier admission

Added host-authorized request-local rules (including the documented roof preference), lexical binders, guard/predicate validation and metadata-registered forall/exists over bounded memberships. The IR retains symbolic collection and stable effect identities; no evaluation or expansion is claimed. JSON and typed authoring share the same decoder. CI pending; catalog overrides and solver closure remain pending.

Added sparse field and bounded graph shapes with registered channel dimensions, sparse zero/unknown distinction, stable topology keys and schema-specific normalization. No physical realization or connectivity claim is made. CI pending.

[Initial lexical rule CI](https://github.com/Fleynaro/Scenurgy/actions/runs/48613392916) passed typecheck and stopped at one lint diagnostic on redundant literal-union comparison. Replaced the runtime guard with a membership check, preserving defensive validation of trusted metadata without suppressing lint.

Added scoped catalog-effect override admission: explicit host allowlist, immutable effect metadata, invariant protection, exact local role selectors and duplicate-target rejection. Replacement remains an independent symbolic record; T04 must perform authorized match/suppression and rollback with original supports. No global rule or committed fact is mutated. CI pending.

[Field/graph CI](https://github.com/Fleynaro/Scenurgy/actions/runs/48613751725) found TS2448 due to a shadowing variable in the shape operand decoder. Renamed it to resolvedShape; the next run exercises the full rule/shape/override slice.

Added shared wire record grammar and self-contained draft 2020-12 JSON Schema export, plus catalog operation-specific structural schemas from the registered signatures. The decoder shares exact field sets; dynamic lexical/authority/unit/geometry checks remain runtime validation. Independent external JSON Schema validator parity has not been run. CI pending.

[Combined rule/field/override CI](https://github.com/Fleynaro/Scenurgy/actions/runs/48614068580) passed typecheck/lint/docs and 42 of 43 Vitest cases, including lexical rules, quantifiers and effect replacement. The field/graph test had asymmetric allowed kinds in the two operands of its synthetic equality registration (only the first had field/graph). Corrected both operands' metadata, without loosening the generic decoder. Recheck all cases.

Added optional dependency-free gateway instrumentation port and real OpenTelemetry adapter with explicit parent-child phase spans, bounded failure classifications and diagnostics failure isolation. Unit and actual OTLP receiver tests assert identical outcomes and no raw private input export. CI pending.

[Combined schema/rule CI](https://github.com/Fleynaro/Scenurgy/actions/runs/48614592479) passed 45 Vitest, eight browser tests and replay; scoped coverage 98.40% lines/statements, 86.09% branches, 100% functions. Gateway 98.09% lines/76.68% branches. Added actual bounded SHA-256 artifact-byte verification primitive and authority/IR immutability. Full integrated package loader, signature/trust policy and catalog dependency validation remain pending. New CI pending.

[Gateway instrumentation CI](https://github.com/Fleynaro/Scenurgy/actions/runs/48614872529) passed 47 Vitest, eight browser tests and replay; scoped coverage 98.44% lines/statements, 86.41% branches and 100% functions. Actual OTLP receiver confirmed gateway phase traces, parentage, classified rejection and no private request payload. Added exact design/type/edition and named-subject design metadata, with setting/type compatibility validation and independent role identity semantics. Persistent subject binding, genesis/replica permission and exact asset realization remain T03/T05 work. CI pending.

## Verified T02 boundary candidate cb18bc3

[CI run](https://github.com/Fleynaro/Scenurgy/actions/runs/48615251326) passed locked installation, strict TypeScript/ESLint, documentation checks, 50 Vitest tests (14 files), production build, eight Playwright cases and positive/negative replay. Scoped coverage: 98.47% statements/lines, 86.76% branches, 100% functions; gateway alone 98.15% lines and 78.38% branches. Tests independently verify actual bytes against Node SHA-256, distinguish missing bytes from a wrong digest and prove that the copied byte snapshot and admitted IR do not change with caller mutation. This is not a full package loader or asset-realization verification. The subsequent authored-design increment [940bccd](https://github.com/Fleynaro/Scenurgy/commit/940bccddb15f4ffc02f147f9ef159d49e29292d4) has its own [CI run](https://github.com/Fleynaro/Scenurgy/actions/runs/48615696697); no result is assumed here.

Remaining T02 work: integrated package loader and exact dependency/edition/eligibility validation, full supported units and explicit unknown/absence domains, robust polygon validation, broader discovery/provider evidence, independent JSON Schema validator and full form parity, bounded host work envelope, diagnostic branch coverage to the planned critical-kernel floor. The symbolic rule/override/quantifier IR is not a solver; T04 must actually expand, close, retract and validate it. T03 must establish immutable durable World state, authoritative subject bindings and atomic events. T01's real mobile and collector deployment gaps remain. No release gate or project issue is declared resolved.

## T02 verified manifest loading

Added actual pinned data-only manifest loading, nested wire decoding and exact dependency pin checks with aggregate budgets. The direct trusted catalog API remains for linked metadata. Executable pack loading, independent binary realization, and cross-setting edition policies are not implemented by this loader. CI pending.

Added exact simple-polygon boundary validation with shared aggregate pair-work limit (initial host default 250000), preserving authorial coordinates and winding. This does not implement geometry containment, clipping, frames or physical witnesses. CI pending.

## T03 logical projection prerequisite

Introduced @scenurgy/world with immutable head/event/entity/outcome contracts, persistent AVL index and pure genesis/destruction reducer. Prior read views share unchanged subtrees; subject bindings remain after tombstones. Exact-type lookup is bounded and does not claim complete spatial coverage. This is not yet authoritative append, genesis authorization or a persistence adapter; T02 remains open. The lock only adds a workspace link and its existing contracts dependency. CI pending.

Added the first T03 in-memory atomic journal: immutable attempt/host grant, captured candidate bytes and pure post-state, trusted external verifier, exact revision/writer/cancel fencing and atomic publication of batch/view/dedup outcome. Initial competing-command and lost-reply tests; no transient pose/geometry verifier, durable IndexedDB transaction or full replay yet. CI pending.

[Manifest CI](https://github.com/Fleynaro/Scenurgy/actions/runs/48618278425) passed 54 Vitest and eight browser tests; [polygon CI](https://github.com/Fleynaro/Scenurgy/actions/runs/48618505934) passed 57/8; [World view CI](https://github.com/Fleynaro/Scenurgy/actions/runs/48618848412) passed 59/8 and scoped coverage 98.44% lines/statements, 86.84% branches, 100% functions. All ran full foundation verification. Added strict proposal decoding, explicit named genesis grant, runtime-frozen index/view wrappers, pure batch replay with counter/identity validation and cancellation-during-verification tests. Replay requires already verified storage bytes; no persistent storage, fork, integrity or physical proof gate is claimed. CI pending.

[Initial journal CI](https://github.com/Fleynaro/Scenurgy/actions/runs/48619198945) passed 62 Vitest, eight browser tests and full foundation verification, with 98.56% scoped lines/statements, 86.63% branches and 100% functions; journal alone 100% lines/80% branches. Added typed edge add/remove, bidirectional persistent relation indexes and explicit host edge grants, including atomic genesis-plus-relation, historical snapshot and pure replay tests. No query completeness or inverse semantic relation expansion is claimed. CI pending.

[Replay CI](https://github.com/Fleynaro/Scenurgy/actions/runs/48619521365) passed typecheck but stopped at one ESLint literal comparison in defensive replay version validation. Kept the runtime version guard using membership, with no rule suppression. Re-run the replay and relation slice together.

Added explicit logical membership closure evidence (`Scope.Close`) and separate unknown/closed query state. Exact edge edits invalidate affected witnesses with historical snapshot preservation; closure is host-authorized and verifier-dependent, never inferred from empty/residency. This is only direct logical membership, not complete spatial coverage or future obligations. CI pending.

## Verified T03 identity and transaction candidate bc064b6

[CI run](https://github.com/Fleynaro/Scenurgy/actions/runs/48619864155) passed locked installation, strict typecheck and lint, documentation, 67 Vitest tests, production build, eight Playwright cases and positive/negative foundation replay. Scoped coverage (contracts, test-harness and World): 98.35% lines/statements, 86.82% branches, 100% functions; journal alone 100% lines/86.17% branches. The World tests cover persistent ordered index insertion/deletion and immutable old views, exact revision races on the same subject, cancellation both before publication and during async verification, stale writer epochs, command replay and hash conflicts, explicit named genesis and relation write grants, typed event decoding, direct relation indexes and pure restoration of tombstones and command outcomes. Replay currently assumes integrity-verified input batches; no real persistent adapter is verified. The closure increment [e66ce32](https://github.com/Fleynaro/Scenurgy/commit/e66ce322baf6b0c77e37f9f8aa33e221f91c788d) is under [separate verification](https://github.com/Fleynaro/Scenurgy/actions/runs/48620086176).

Remaining T02: broader vocabulary/units, explicit unknown/absence operand semantics, full manifest eligibility/dependency policy and independent schema/form parity, full work budgets and critical branch coverage. Remaining T03: public authorized query/generate integration, complete-scope authority and physical/protected obligation semantics, worker/session/branch fencing and transient observation barriers, replay integrity and historical dependency retention, broader race/coverage testing and eventual IndexedDB adapter. Neither G11 nor G14/G15 is closed. T01 mobile/collector gaps are unchanged.

## T03 authorized read API

Added current-revision read-only entity/subject/direct membership query with a host visibility grant, exact catalog/timeline/revision, snapshot capture and bounded cursor-fenced pagination. Unknown remains distinct from verified closure. No query path starts genesis or calls a provider. [Closure CI](https://github.com/Fleynaro/Scenurgy/actions/runs/48620086176) previously passed 68 Vitest and eight browser cases. New query CI pending.

Added a conservative transient observation epoch to the World journal. Current-observation invalidation fences checked and suspended attempts without changing durable revision; fresh retries bind the new epoch in their fingerprints. Tests inject invalidation before commit and during verification. Actual simulation barrier integration remains pending. CI pending.

Added common World protocol dispatch for discovery/query/generation admission, with explicit query-only generation denial and pending tickets bound to the head and canonical command identity. No generation success is returned; coordinator/solver and checked proposal integration remain pending. CI pending.

## T04 finite feasibility kernel prerequisite

Introduced dependency-light @scenurgy/solver with canonical finite scalar domains, boolean and bounded integer constructors, trusted dependency-declared predicates, deterministic smallest-initial-domain-first bounded DFS and resumable slices sharing cumulative work budgets. Finite complete refutations, logical witnesses and unresolved branches are separate results; unknown checks do not prune and truncated domains do not prove absence. Tests compare small assignments with independent enumeration. This is a first kernel, not a connected IR solver, role/provider enumeration, propagation/rules/intervals/objectives or worker session. No G02–G04 gate is closed. CI pending.

Added typed IR expression evaluation with registered pure operations, lexical quantifier scopes, explicit known/absent/unknown evidence and closed-count semantics. An incomplete collection may prove a counterexample or existential witness but not universal truth or existential absence. Shared work budget and unknown unsupported operations prevent fabricated truth. World read adapters, propagation, rule closure and worker integration remain pending. CI pending.

[Initial finite-search CI](https://github.com/Fleynaro/Scenurgy/actions/runs/48621527719) passed typecheck and found a lint narrowing diagnostic around an inspection method's terminal-state side effect. Replaced the side effect with explicit checked/refuted/budget return states; no lint suppression. [Public World protocol CI](https://github.com/Fleynaro/Scenurgy/actions/runs/48621237637) passed all checks, 73 Vitest and eight browser cases. Combined solver candidate recheck pending.

Added bounded monotone finite-domain worklist for equality and singleton distinctness, complete/incomplete-domain-safe exclusion and conservative proof support, deterministic rebuild from immutable roots. Independent tests enumerate 125 small complete-domain combinations and verify no feasible assignment is lost. Full per-branch propagation, rule effects, numeric intervals and objective scoring remain pending. CI pending.

## Verified T04 finite feasibility candidate 5d2d301

[CI run](https://github.com/Fleynaro/Scenurgy/actions/runs/48621953705) passed locked installation, strict TypeScript/ESLint, docs, 79 Vitest tests (21 files), production build, eight Playwright cases and positive/negative replay. Scoped coverage (contracts, World, solver and test harness): 98.47% lines/statements, 86.50% branches, 100% functions. Search alone: 100% lines/88.88% branches; evaluator 96.80% lines/85.18% branches. The search is finite, with static minimum-initial-domain ordering and resumable DFS; incomplete enumerations and unknown predicates do not yield false refutations. The evaluator consumes typed IR and explicit collection closure; no spatial verification or World mutation occurs. The [protocol candidate](https://github.com/Fleynaro/Scenurgy/actions/runs/48621237637) passed 73 Vitest and eight browser cases, including generation denial for query-only authority; the [observation fence](https://github.com/Fleynaro/Scenurgy/actions/runs/48621009429) passed 72/8. This fence is a host-controlled conservative epoch, not a real simulation witness.

The subsequent [propagation candidate](https://github.com/Fleynaro/Scenurgy/commit/ba4dd13fcc322c3d25ff574c8ab7117386b1b81a) adds bounded equality/distinctness worklist narrowing, incomplete-domain safety and independent exhaustive small-domain comparisons; [its CI](https://github.com/Fleynaro/Scenurgy/actions/runs/48622156161) is not yet assumed successful. Remaining T04: actual role enumeration and binding, per-branch dynamic propagation, guarded-rule closure/rebuild/defaults, intervals with sound rounding, objective tiers, specialist scheduling, worker sessions and joint evidence. T03 still needs authorized generation execution and role validation, real simulation barrier integration, protected obligations and persistence/recovery integrity. Critical branch coverage and full production coverage remain below/unverified against final gates. No issue status transition or G02–G04/G11/G14/G15 closure is asserted.

## T04 branch-local propagation

The previous propagation and documentation candidates passed CI. Added optional per-branch finite propagation, dynamic minimum-remaining-domain selection and a cumulative propagation visit budget. Branches rebuild from immutable roots with chosen singleton decisions; independent pinned assignments and sibling rollback tests exercise the integrated kernel. No rule/provider/physical proof is claimed. CI pending.

Added bounded same-dimension numeric interval worklist for equality and addition/reverse subtraction, with conservative outward binary64 rounding and independent integer-witness tests. A stable interval does not establish a solution; division, continuous search and mixed-domain integration remain pending. CI pending.

[Branch-local finite search CI](https://github.com/Fleynaro/Scenurgy/actions/runs/48623461668) passed 84 Vitest, eight browser tests and full foundation verification; scoped lines/statements 98.45%, branches 86.20%, functions 100%. Added objective scoring by distinct logical preference ID, normalized measured tier weight and lexicographic comparable-tier ordering. Unmeasured evidence remains explicit and cannot prove optimality. Search-integrated objective traversal and tie-break are pending. CI pending.

[Numeric CI](https://github.com/Fleynaro/Scenurgy/actions/runs/48623702103) passed typecheck/lint/docs and 86/87 Vitest; the test incorrectly treated exact binary64 0.3 as the exact real sum of binary64 0.1 and 0.2. Reverse subtraction soundly excludes the pinned triple. Corrected the test to distinguish exact binary endpoint contradiction from an explicit interval spanning the exact sum; no hidden equality tolerance or weakened propagation. Combined CI pending.

Added bounded local-rule grounding against the common typed evaluator. Stable rule/effect/match/assumption support identities preserve independent supports during rebuild; unknown guards or incomplete membership remain conditional and default strength is retained. No recursive creation or automatic rule/default closure is claimed. CI pending.

## Verified T04 branch propagation and numeric candidate 90198ce

[CI run](https://github.com/Fleynaro/Scenurgy/actions/runs/48624083939) passed strict typecheck/lint, documentation, 90 Vitest tests, production build, eight Playwright cases and positive/negative replay. Scoped coverage (contracts, World, solver and test harness): 98.54% lines/statements, 86.38% branches, 100% functions. Interval module: 100% lines/87.67% branches; objective: 100% lines/90.90% branches. Branch-local propagation is rebuilt from immutable roots and selected singletons, uses dynamic minimum-remaining-domain selection and shares cumulative visits; independent pinned and rollback tests verify correctness. Numeric propagation implements equality and same-dimension addition with outward rounding; stable intervals do not prove existence. Exact binary64 endpoint equality is distinct from explicit tolerance; an incorrect decimal fixture was corrected without relaxing the implementation. Objective scoring deduplicates logical preference IDs, normalizes weights per tier and retains unmeasured evidence. Subsequent [local-rule grounding](https://github.com/Fleynaro/Scenurgy/actions/runs/48624458623) and [objective policy fence](https://github.com/Fleynaro/Scenurgy/actions/runs/48624635960) await verification at this checkpoint. Local grounding retains rule/effect/match/assumption keys and pending unknown guards but is not recursive rule closure or automatic default defeat. Remaining T04 work: real World role enumeration and binding, unified mixed-domain search, recursive guarded rule worklist and defaults/override resolution, objective search and keyed ties, worker sessions, specialists and independent joint evidence. Coverage gates are not fully met; no T04 or release gate is closed.

## T04 World role enumeration

Added real admitted-role enumeration over immutable World views and exact catalog/head, bounded explicit host candidate scopes, subtype/design/subject/reuse compatibility and fresh identity reservations. Unknown candidate state keeps the domain incomplete; no automatic provider/spatial discovery or commit permission is implied. CI pending.

Connected normalized hard IR, World role domains, typed evaluator and local hard-rule grounding in a bounded logical feasibility session, with cross-role subject consistency and a shared AST budget. Read ports are host-owned; missing operation/conditional evidence stays unknown. Soft/default/override integration is explicitly unresolved, not ignored. No provider, spatial verifier or publication is invoked. CI pending.

Added grounded scalar default resolver with explicit scope/source/specificity precedence, mandatory-pin suppression, equal-rank conflict diagnostics, independent compatible supports and branch-local proved-defeat input. The resolver does not itself prove defeat or resolve interacting arbitrary predicates, and is not yet integrated into the logical session. CI pending.

Added optional objective-aware finite traversal retaining hard-feasible witnesses and separating exhaustive comparable ranking from best-found results under unknown/incomplete/budgeted search. Top-level admitted soft boolean constraints now feed the objective scorer through logical sessions; local soft/default/override semantics remain pending. Canonical traversal tie-break is provisional; seeded ties and branch-and-bound are not implemented. CI pending.

[Role enumeration CI](https://github.com/Fleynaro/Scenurgy/actions/runs/48625642013) passed 95 Vitest and eight browser tests; [logical session CI](https://github.com/Fleynaro/Scenurgy/actions/runs/48625879430) passed 96/8 with 98.15% scoped lines and 86.79% branches. Session coverage was only 80.95% lines/80.64% branches. Strengthened the integration fixture to build its World via actual fenced journal publication rather than a synthetic unmatched head/view, and exercise hard local rule evaluation over committed membership closure, open membership and false predicates. Refutation source IDs now map back to admitted constraint IDs. New CI pending.

## Verified T04 role and objective search candidate 538c03f

[CI run](https://github.com/Fleynaro/Scenurgy/actions/runs/48626492450) passed locked install, strict typecheck/lint, docs, 100 Vitest tests, production build, eight Playwright cases and positive/negative replay. Scoped coverage (contracts, World, solver and test harness): 98.22% lines/statements, 86.84% branches, 99.57% functions. Roles: 100% lines/84.21% branches; scalar defaults: 100% lines/89.36% branches; search: 100% lines/86.77% branches; logical session: 83.09% lines/80% branches/87.5% functions. Critical branch and session-line floors remain unmet. This candidate integrates normalized hard expressions with bounded authorized role choices and measures top-level soft preferences only for hard-feasible assignments. Exhaustive ranking is restricted to complete comparable finite score evidence; a best-found witness survives incomplete enumeration or work exhaustion without an optimality claim. Default selection is still an independent grounded scalar mechanism, not general automatic default withdrawal. The subsequent [journal/rule fixture](https://github.com/Fleynaro/Scenurgy/actions/runs/48626690354) checks hard local rules on an actual committed World snapshot and is not yet claimed verified at this checkpoint.

Remaining work: actual scope/provider discovery and fresh reservations, automatic lowering of IR into finite/numeric propagators, recursive rule closure and catalog override resolution, interacting default defeat in the search loop, seeded ties, worker/specialist sessions, independent joint physical evidence and authorized durable generation publication. The current read adapter is trusted and supplies fixed branch evidence, not a completed general World property reader. Earlier T01–T03 outstanding acceptance checks remain open. No issue or release gate is closed.

## Local T04 identity cuts, rule budgets and seeded ties

On 2026-12-11, `npm exec --yes --package=node@22.16.0 -- npm run verify:foundation` passed on Windows with pinned Chromium 134.0.6998.35. This covered strict typecheck, lint, documentation, 106 Vitest cases, the production build, eight Playwright cases and both positive and deliberately failing oracle replays. Scoped coverage was 98.63% lines/statements, 87.48% branches and 100% functions. Solver coverage was 98.94% lines and 88.98% branches. The critical-kernel branch target remains open.

The committed World fixture compares all eight pinned two-house assignments for three roles against an independent identity oracle and the check-only evaluator. Mandatory direct role equality and distinctness now drive propagation. Unknown candidate coverage remains unresolved unless an independent root proof closes the search. Proof reports use admitted constraint or rule/effect IDs. The fixture also exercises rollback with shared rule, match and allocation budgets, and checks seeded equal-score selections across command IDs, input order and slice sizes. The loopback receiver verifies actual OTLP preparation and slice spans with dispatch trace parentage, bounded counters and stable outcomes.

Opened the production captures of the desktop and mobile-emulated menus, Studio and the Babylon/Havok contact fixture. The primary preview action is visible in both viewports and the rendered sphere has a visible contact shadow. These are foundation captures from a local working tree, with no change to visual providers or acceptance baselines. Physical-device G24 and the deployed collector remain pending.

Remaining T04 work includes positive recursive rule closure, actual catalog override execution, integrated default defeat and local soft rules, mixed numeric and finite solving, automatic provider discovery, worker sessions and joint specialist evidence. The logical solver results cover the declared finite model. They carry no World publication authority.

## Local T04 cooperative cancellation

The logical solver can retire a yielded attempt or observe a supplied abort signal. Tests cover cancellation before evaluation, after scoring a provisional witness, and during trusted checks and measurement callbacks. Cancellation discards the continuation and reports `Cancelled` with its cumulative counters. The OTLP receiver verifies the distinct cancellation outcome. The Windows foundation command passed again with 108 Vitest cases, eight Playwright cases and both oracle controls. Cancellation is currently local to the solver. Worker message cancellation and stale-response rejection at the coordinator remain open.

## Local specialist dependency planning

The [generation workspace](../packages/generation/README.md) now compiles bounded job projections into stable strongly connected groups with prerequisite and dependent indexes. An independent transitive closure oracle checks 160 graphs and their input permutations. A 12,000-job chain and feedback ring exercise explicit traversal stacks. The OTLP loopback receiver checks classified structural rejection and aggregate graph counters under a shared attempt trace. The Windows foundation command passed with 114 Vitest cases, eight Playwright cases and both oracle controls. The component plan has no specialist execution, coupled evidence loop or publication authority. F05 and B03 remain open.

## Persistent browser compute transport

The browser reference task now runs through the [bounded compute pool](../apps/client/README.md) with one persistent worker. The regression suite covers dispatch priority, job and byte backpressure, structured-clone ownership, queued and running cancellation, late replies from retired realms, watchdog replacement, malformed output and disposal. Each dispatch carries an explicit trace parent and ends with a classified outcome. The Windows foundation command passed strict typecheck and lint, documentation, 120 Vitest cases, eight Playwright cases and both oracle controls. Dev and production both retained the worker after completion and released it with the probe. Both contact-scene captures were opened and reviewed. Specialist dispatch, worker-local logical continuations and World revision fences are separate remaining tasks. No Android device was available for the physical reference check.

## Pre-T05 canonical input units

The [public gateway](../packages/contracts/README.md#strict-wire-and-identity-boundary) retains lexical number evidence, applies decimal conversion before rounding and compares exact request and grant bounds. The JSON and typed fixtures return identical normalized IR and hash for ±0.35 m, ±35 cm and ±350 mm under tight and broad grants. Both signs of actual excess fail. Raw decimals rounded away by native JSON parsing still fail on boundary and field-index checks. The lattice fixture rejects a half millimetre while the same continuous point stays valid. The production form and historical retry portions of P19 remain open.

The Windows foundation command passed strict typecheck, lint, documentation, 123 Vitest cases, eight Playwright cases and both positive and negative oracle replays.

## Pre-T05 shared first genesis

The [actual logical session fixture](../tests/integration/generation/role-binding.test.ts) resolves two previously unbound named roles to one scope-authorized identity in an empty World, then verifies one event and two matching bindings through the in-memory journal. Reversed declarations and differently ordered type sets select the same reservation. A missing grant and mismatched reservation definitions block solving. Named distinctness refutes, while removing the subject pin permits two distinct instances of the same design. No provisional alias is written to World.

The Windows foundation command passed with 124 Vitest cases, eight Playwright cases and both oracle controls. The fixture verifies logical first genesis. The provider-level G05 path and broader F03 capacity and late membership fixtures remain pending.

## Pre-T05 revision preconditions

The [public protocol regression](../tests/integration/world/query.test.ts) prepares two proposals at R0 and advances the World through an independent command. Both proposals fail at publication. Explicit zero rejects redelivery of the still-uncompleted pinned request. An omitted-revision command rebinds at R1 and publishes a different checked binding under its original ID and hash. This is the in-memory module schedule. It does not verify automatic bounded retry in the future coordinator or historical catalog selection.

The Windows foundation command passed with 125 Vitest cases, eight Playwright cases and both oracle controls.

## Pre-T05 commitment group admission

[Shared admission](../packages/contracts/admission/commitment.ts) now normalizes group IDs, policies and root sets. The [Vitest cases](../tests/unit/normalize.test.ts) check canonical parity, semantic hash changes, original pointers for bad assignments, and explicit host approval of an optional group's exact roots. Empty declarations preserve the all-required request form. The structural schema includes the new fields. These are G12/G14 admission prerequisites. Required-route dependency promotion, feasible reservation construction and actual partial publication remain open.

The Windows foundation command passed with 127 Vitest cases, eight Playwright cases and both oracle controls.

## Pre-T05 active command claims

The [in-memory writer](../packages/world/README.md) grants one dispatch handle for each command identity and canonical hash. Redelivery during a suspended verifier returns active progress. Active, completed and reopened conflicting hashes fail. Attempt retirement keeps the command identity and supports a revalidated retry. A configurable cap bounds unresolved claims, and the OTLP receiver verifies structural claim outcomes and counters. These are F11 admission results. Command-wide cancellation, separate receipt cursors and interrupted-claim recovery remain open.

The Windows foundation command passed with 130 Vitest cases, eight Playwright cases and both oracle controls.

## Pre-T05 receipt-only success

The [World journal](../packages/world/README.md) now finalizes a verified existing-only command without emitting an event. It advances the command cursor while preserving the World revision, event sequence and immutable view. The paired checkpoint tests restore both prefixes at one revision, reject missing or reversed receipts, and return the original binding after the subject becomes a tombstone. An earlier proposal based on the same facts still commits. The receipt schema records the current admission versions and catalog, and legacy event-only history remains readable without rehashing it. Fork prefixes, command-wide cancellation, historical normalizer selection and browser persistence remain open.

The Windows foundation command passed with 131 Vitest cases, eight Playwright cases and both oracle controls.

## Pre-T05 terminal cancellation races

[Transaction schedules](../tests/integration/world/transactions.test.ts) exercise active cancellation against both a checked older attempt and its suspended replacement. The cancellation receipt advances only the command cursor. In the reverse order, cancellation returns the original committed receipt. Recovery replays both winners and rejects conflicting hashes. The [public protocol fixture](../tests/integration/world/query.test.ts) checks authorization and historical redelivery, and the loopback receiver verifies classified cancellation tracing. These results cover the in-memory writer. Browser-storage completion, interrupted-claim reconciliation and durable fork recovery remain open.

The Windows foundation command passed with 132 Vitest cases, eight Playwright cases and both oracle controls.

## Pre-T05 forked checkpoint prefixes

Both safe-point snapshots at the same World revision now fork into distinct continuations with exact read-only parent prefixes and fresh writer fencing. The [transaction fixture](../tests/integration/world/transactions.test.ts) checks the inherited receipt at only the later cursor, rejects reuse of parent command IDs, rejects a late parent attempt and recovers a child tail against its matching parent. Substituting the other parent fails despite the matching domain revision. IndexedDB checkpoint durability and historical catalog changes remain open.

## Pre-T05 lost reply across a catalog change

The [public protocol and writer fixture](../tests/integration/world/query.test.ts) commits a command under a catalog that accepts an alias, records an authorized lock transition that removes the alias, and recovers the original result from an unchanged JSON redelivery using the retained catalog. It rejects a changed payload, a new old-lock command, an old prepared proposal and redelivery with missing metadata or revoked authority. Paired replay restores the new lock and both historical outcomes, including late cancellation under the admission lock. The [OTLP fixture](../tests/integration/telemetry/otlp.test.ts) verifies the classified writer outcome without exporting digests. This verifies the in-memory regression. Browser persistence and automatic retention of historical pack artifacts remain open.

## Pre-T05 commitment dependency coverage

The [commitment fixture](../tests/integration/generation/commitment.test.ts) admits an optional crossing, optional cave, promised room and required route through the JSON gateway. The [coordinator policy check](../packages/generation/commitments/commitment.ts) promotes direct IR role reads and complete joined-verifier dependencies to their strongest retained demand. It blocks a route with only a future witness for its crossing and keeps an independent cave pending only under a current exact grant. Unknown dependencies and work caps remain classified. This verifies evidence coverage using a fixture projection. Producing, protecting and recovering actual geometric witnesses remains open.

## Pre-T05 exclusive planar witness

The [exact capacity verifier](../packages/generation/spatial/exclusive-layout.ts) proves the 40 m² shell cannot jointly meet disjoint 20, 12 and 10 m² minima. It verifies the explicit 42 m² allocation geometrically and rejects a one-millimetre overlap. An [independent finite cell oracle](../tests/unit/exclusive-layout.test.ts) checks small layouts, and tests cover shared edges, detached evidence, off-grid values, exact large-area products and bounded pair work. The partial check covers exclusive planar footprints. Durable protection, room geometry, attachment ports and traversal are separate pending checks.

## Pre-T05 protected planar reservations

The [reservation schedule](../tests/integration/world/reservations.test.ts) independently verifies the 42 m² allocation read from the proposed post-state, commits the facade and claims atomically, and restores the same protected rectangles and original witness digest through paired replay. A conflicting later plan is rejected before publication both before and after recovery. The writer checks host authority and the original accepted catalog and revision. The [OTLP check](../tests/integration/telemetry/otlp.test.ts) exports comparison outcomes and aggregate counts. This covers the in-memory planar fixture. General occupancy integration, multi-frame geometry, witness artifact retention, dynamic lifetime and browser recovery remain open.

## T04 scoped catalog rule execution

The [logical session](../packages/solver/README.md) validates the exact pinned rule effect program and applies a local replacement to the matched entity in each rebuilt branch. The [committed-membership fixture](../tests/integration/generation/catalog-rules.test.ts) rejects the first seat, restores its original rule while retrying the second, and compares the sliced result with a cold solve. Separate controls retain the support invariant, intersect hard replacements on role aliases and leave missing program or budget evidence unresolved. Counters track examined exceptions and replacement sources. Recursive derivation, dynamic program loading and integrated default and soft effects remain open.

## T04 detached role facts

The [role snapshot adapter](../packages/solver/roles/role-snapshot.ts) captures only authorized candidate identities and subject lookups, including explicit absence. The strict decoder and reader check the exact key set and captured head. The [integration test](../tests/integration/generation/role-binding.test.ts) solves the same admitted roles with the live view and serialized projection. It rejects missing rows and a changed writer while allowing a receipt-only advance. Capture and indexing report aggregate counts. Browser dispatch and scoped property and membership transport remain open.

## T04 real browser logical worker

The [shared compute worker](../apps/client/README.md) now runs a bounded `LogicalSession` over detached role facts. It verifies manifest bytes, re-admits original JSON, rechecks the canonical hash and returns a terminal result with the captured World stamp and propagated trace. Both Chromium profiles exercised selection, contradiction, tampered input rejection and worker disposal through the actual browser. This is finite logical execution with linked core predicates. Property and membership transport, per-slice job interleaving, physical planning, F11 coordinator publication and physical mobile evidence remain open.

## T05 public construction and geometry boundary

The [Asset SDK](../packages/asset-sdk/README.md) defines optional plan plus prepare/build, immutable context reads, typed proposals, writer/job fences and versioned construction records. Prepared data declares parts, material slots, optical response, attachment and support, collision, fracture and provider-owned LOD. The [validation fixture](../tests/unit/asset-validation.test.ts) measures actual CPU buffers and rejects invalid transforms, shapes, winding, slot coverage and memory reservations. This is structural verification. Independent registered providers, composed placement evidence, actual Babylon realization and browser provider gates remain open.

## T05 reusable bevel geometry

The [base pack geometry helper](../asset-packs/base/geometry/README.md) constructs closed rounded stock in the shared SDK format, with a cheaper sharp representation using the same slot and rigid pose. Its [independent test](../tests/unit/beveled-box.test.ts) checks actual surface winding, welded seam incidence and analytic radius over 80 seeded cases, including degenerate core axes. The helper is ready for composition. It has no provider registration or visual acceptance claim.

## T05 pinned provider registry

The [asset registry](../packages/asset-runtime/README.md) discovers compatible catalog declarations without constructing providers, binds selected trusted factories to exact metadata pins, verifies the complete prepared recipe and validates materialized buffers. An [integration schedule](../tests/integration/assets/asset-registry.test.ts) checks setting isolation, missing linked code, tampered provider-native recipe fields and cancellation after preparation suspends. This covers linked operations. Independently loaded executable bytes, authored assets and end-to-end World publication remain open.

## T05 joinery chair construction

The [first concrete interior provider](../asset-packs/interior/builders/chair/README.md) builds rounded stock and separate ladder or upholstered back assemblies from bounded assigned dimensions. Digest-pinned recipes retain semantic parts, surface slots, optical declarations, contact and sitting ports, collision proxies, a fracture graph and two CPU geometry levels. The [independent stock fixture](../tests/integration/assets/chair.test.ts) confirms actual ground contact, part placement, structural join overlap, deterministic recipe replay and lower triangle cost in the far level. The provider's visual, physics, optical and damage integration checks remain open.

## T05 real chair preview and visual review

[Studio](../apps/studio/README.md) now constructs the pinned chair through the shared compute worker and renders the checked buffers with shared Babylon PBR finishes. The [browser fixture](../tests/browser/chair.spec.ts) records four canonical orthographic sides and the perspective for ladder and upholstered chairs in both Chromium profiles. The upholstered far level retains 14 parts and its prepared digest, with 168 triangles against 8,232 in the near view. Both contact sheets were inspected after correcting grain aliasing and floor framing. A dev-only reload caused by late Babylon dependency optimization was reproduced and fixed through explicit lazy-entry dependencies. The isolated preview has no authoritative World, physical simulation, optical recognition or mobile certification.

The same browser fixture now casts through the actual front-view triangles and checks the chair and cushion types, exact material slots, measured hit position and sitting port. Near and far upholstered triangles retain the same semantic identity. The main-side reply rejects cyclic or dangling ancestry and visible batches without an attributed part. This is G17/G23 preview evidence. World part queries and optical coverage remain open.

## T05 authoritative initial asset bindings

The [World journal](../packages/world/README.md) can bind a compact complete checked recipe and frame-local placement atomically with entity genesis. A scoped grant pins the owner, frame, provider and package, and the writer checks the recipe digest and active catalog before the joint verifier. [The chair transaction fixture](../tests/integration/assets/chair.test.ts) rejects unauthorized and tampered payloads, observes the detached candidate, recovers paired prefixes, and rebuilds the same far geometry with a fresh provider. Durable storage, automatic pack retention, ordinary generator wiring and active simulation remain open.

The Windows foundation verification on Node 22 passed 162 Vitest cases, 12 Playwright cases and both deliberate oracle controls.

## T05 public generation coordinator

[GenerationCoordinator](../packages/generation/README.md) consumes ordinary admitted requests and owns bounded refresh, active/terminal delivery handling, attempt retirement and submission through the existing World writer. Separate host ports supply a grant, joint plan and independent checks against the protected post-state. The [race fixture](../tests/integration/generation/generation-coordinator.test.ts) publishes a concurrent write during verification and compares implicit retry to explicit-revision failure. A cancelled, suspended verifier cannot publish after an unchanged redelivery. End-to-end provider scheduling, render activation and integrated storage remain open.

## T05 measured static placement and support

[Static placement](../packages/generation/README.md) checks an actual reference mesh in the declared frame against the authorized envelope and independently supplied floor footprint. It resolves the required port through the part hierarchy and requires an emitted bottom triangle in that part. It also detects negative-height overlap where every mesh vertex misses the floor footprint. The [chair cases](../tests/integration/assets/chair.test.ts) exercise translated rotated stock, a forged support, incomplete coverage, work limits and the independent verifier on a proposed journal state. This is a finite horizontal floor probe. General collision, load support and runtime physics remain open.

## T05 public static asset worker path

The [browser reference command](../apps/client/README.md) admits ordinary `World.Generate` JSON, solves its role on the persistent worker and runs a pinned specialist trial. The worker measures the real reference geometry before the host can propose a binding, then sends the exact recipe and bounded support evidence. The joined verifier checks the accepted owner and recipe before publication. Both Chromium profiles observe a public query for the same published entity, four certified floor contacts, one committed revision and one worker. The raised negative case remains uncommitted. Coupled specialist iteration, World-rendered residency, IndexedDB, authored courier and broader provider coverage remain open.

The Windows foundation verification on Node 22 passed 170 Vitest cases, 14 Playwright cases and both deliberate oracle controls.

## T05 rendered World binding after replay

The [static browser fixture](../apps/client/README.md) recovers the accepted event and receipt prefixes, then separately rematerializes the retained native recipe on the existing worker. Only the post-replay demand returns visual buffers. The [browser assertions](../tests/browser/foundation.spec.ts) exercise the actual Babylon viewport, triangle attribution at the translated World pose, declared camera paint barriers and cleanup. The viewport reports readiness after drawing, independently of the successful static commitment. This is a one-object in-memory vertical slice. General residency, live physics and persistent browser recovery remain open.

Inspected the perspective and all four orthographic PNGs from both Chromium profiles. Both perspectives show the four grounded feet and a consistent contact shadow. The side views retain the back rake and the front/rear views retain the wide seat and narrow back slats. A browser pick measures world X near 0.28 m and front Z near −0.075 m.

The [demand race fixture](../tests/integration/assets/asset-view.test.ts) holds the actual worker-side output after it is built, then injects destruction, writer renewal or a receipt-only advance. Obsolete results fail their exact authority fence. The receipt-only case still returns the original pinned far mesh.

The Windows foundation verification on Node 22 passed 174 Vitest cases, 14 Playwright cases and both deliberate oracle controls.

## T05 joinery table

[JoineryTableProvider](../asset-packs/interior/builders/table/README.md) builds two woodworking families from independent stock placement algorithms under one versioned operation. The [integration cases](../tests/integration/assets/table.test.ts) measure the top face from emitted triangles, check the actual grounded pieces and the useful knee approach against individual colliders, compare seeds and limits, and rematerialize the historical 1.0 chair across the additive manifest transition. The [Studio fixture](../tests/browser/table.spec.ts) captures the apron and trestle placements, measures the actual semantic top, and checks the trestle reduces from 4,704 to 96 triangles with the same accepted ports and material attribution. Load, optics and damage execution remain runtime gates.

The reference and production contact sheets were opened after adding the centered load port. The apron rails, four feet, trestle cross-feet and lower stretcher remained distinct without frame gaps in the five canonical views. The far trestle preserved its tabletop silhouette and recognizable joinery. The Windows foundation verification on Node 22 passed 179 Vitest cases, 16 Playwright cases and both deliberate oracle controls.

## T05 pinned static authored import

The [authoring import profile](../packages/asset-runtime/README.md) verifies the original embedded GLB bytes, bounds its packed accessors before allocation, checks the actual source part transforms against the approved hierarchy, and writes attributed SDK geometry in asset-frame metres. [The independent binary fixture](../tests/integration/assets/static-glb.test.ts) verifies a rotated parent and displaced child, original pin mismatch, malformed chunks, invalid indices and budget exhaustion. The original Courier packs, runtime visual evidence and two-setting identity gates remain open.

## T05 Atlas Kestrel courier

The [Atlas pack](../asset-packs/atlas/courier/README.md) ships two fixed original GLB resources for its scoped Kestrel design and registers Kestrel One as a named subject. Survey and Rescue share the geometry, thirteen part identities, three landing ports and docking frame. The [integration fixture](../tests/integration/assets/kestrel.test.ts) measures the 10 × 4 × 3 m envelope, actual ground contacts and collar face. It checks the coarse shape against the matching near parts and rejects wrong original model bytes. The [Studio fixture](../tests/browser/courier.spec.ts) loads the verified model and checks hull attribution and the reduction from 1,356 to 540 triangles across author-approved representations. The two-setting B15 matrix, named World commitment of the courier and physical mobile evidence remain open.

Both Chromium contact sheets were opened in the initial review and again after tightening the camera framing for elongated models. The updated views distinguish the raised canopy, freight sponson, service pod and landing feet. The rendered coarse perspective retains the Kestrel silhouette and Rescue colors.

The final Windows foundation verification on Node 22 passed 183 Vitest tests, 18 Playwright tests and both deliberate replay controls. Regenerating the original GLB resources in check mode reproduced both committed hashes.

The Windows foundation command passed with 132 Vitest cases, eight Playwright cases and both oracle controls.

## Integrated Stage 1 checkpoint

These are partial increments over the first Atlas courier and existing single-asset vertical slice, not completion of the corresponding tasks or release gates.

| Area | Implemented and independently checked | Still open |
| --- | --- | --- |
| T05 authored content | The original, digest-pinned [Meridian Tidemark](../asset-packs/meridian/courier/README.md) joins Atlas in the shared SDK/import/worker path. [Two-pack tests](../tests/integration/assets/two-couriers.test.ts) measure real geometry and check scoped isolation; the Tidemark near and far meshes contain 556 and 268 triangles. | Authorized cross-setting guest binding and the full B15 named-World-commit and restore matrix. |
| T05m materials | [Versioned linear PBR profiles](../packages/asset-runtime/surface-palette.ts), distinct [per-surface draw ranges](../apps/client/rendering/preview-surfaces.ts) without duplicate vertex buffers, and [glTF data-channel binding](../apps/client/rendering/pbr-data-maps.ts) for the reference sphere. Numeric swatches, invalid ranges and actual Babylon pick/material bindings have independent probes. | Full textures/provider graph and persisted repaint coverage, complete MAT gates and physical profiles. |
| T05p physics | [Solid primitive compounds](../apps/client/physics/primitive-physics.ts) and [bounded physical rays](../apps/client/physics/physical-ray.ts) with current tick/coverage checks, stable body attribution and classified incomplete evidence. In [real Havok WASM tests](../tests/integration/physics/primitive-physics.test.ts), the chair is not replaced by a filled bounding box and releasing a lease retires its native shape/body. | Sweep and overlap, mesh/heightfield native integration, material contact, streaming readiness, dynamic changes and full PHY gates. |
| T06/T07 spatial and nature | [Bounded demand](../packages/generation/spatial/surface-demand.ts) and [shared face records](../packages/generation/spatial/surface-boundary.ts), plus [seeded relief and indexed surface tiles](../asset-packs/nature/terrain/README.md). Independent [seam tests](../tests/integration/nature/terrain-seams.test.ts) compare both load directions, edge coordinates and normals, and mixed detail. A 64 m reference tile uses 8,192 triangles at 64 subdivisions and 296 at 4 subdivisions while keeping unit-spaced border samples. | Wire terrain tiles through the generation worker into World-owned viewer demand and physics, then add hydrology, vegetation, settlement, interiors and caves. CPU geometry evidence is not a rendered terrain or GPU/mobile performance result. |
| T10 foundation | A small World checkpoint is [archived in IndexedDB](../apps/client/world/root-checkpoint-store.ts) with paired event and receipt prefixes and a digest. Two [Playwright profiles](../tests/browser/checkpoint.spec.ts) open a fresh page, restore the accepted recipe, and reject changed bytes. The storage case inspects worker-built geometry independently of rendering. | Live transactional journal, multi-tab writer fences, named slots, long history/pack retention and full release recovery. |

OpenTelemetry remains on the existing diagnostic path: bound attributes describe material installation, physics activation, terrain work and checkpoint outcomes; diagnostics do not publish World facts. Large-world integration and G24 device measurements remain pending.

Linux cloud verification with pinned Node 22.16.0 and Chromium 134.0.6998.35: strict typecheck, lint, documentation checks, production build and all 211 Vitest cases passed. Six unmodified Playwright cases (checkpoint restore/corruption, cold menu and invalid seed across both profiles) passed on the earlier integrated candidate. On this cloud host, native Chromium device enumeration crashes when invoked by the renderer even on the incoming branch; diagnostic captures with only the Gamepad API omitted must be kept separate from unmodified GitHub Actions and physical GPU evidence. No release baseline was updated.

## World terrain viewer and bounded nature specialists

- From the cold menu, choose **Explore terrain demo**, or open [the browser probe](../apps/client/probe.html) with `?terrain=1&seed=41017`. It commits one scoped upland World region, reconstructs its pinned relief after replay, and sends bounded tasks through the shared compute worker. Two adjacent tiles at mixed 16/8 subdivision levels use 1,232 triangles total. The east/west controls change the resident pair without mutating World. [The browser tests](../tests/browser/terrain.spec.ts) inspect visual readiness, mixed-detail counts and resource retirement; the [integration test](../tests/integration/nature/terrain-world.test.ts) compares actual seam samples.
- The [native static terrain adapter](../apps/client/terrain/physics/terrain-physics.ts) verifies a separately pinned STC1 resource and rechecks ownership before creating a Havok body. Real [contact tests](../tests/integration/nature/terrain-physics.test.ts) preserve a deliberately open part of an AABB, support a falling body and compare two mixed-detail tiles against independently interpolated triangles. The viewer installs two separately pinned, fixed-detail Havok bodies for its current window. One attributed downward ray per body validates local activation; the window still renders when WASM is unavailable. This does not certify whole-cell coverage, visual/contact equality or a walkable route. The separate [upright capsule test](../tests/integration/physics/capsule-sweep.test.ts) checks whether a fixed capsule, not merely its centre ray, fits through one measured doorway.
- The [coarse hydrology kernel](../asset-packs/nature/hydrology/README.md) computes outlet-constrained minimax spill and contributing cells. It distinguishes a connected sub-spill lake depression from an adjacent low basin. The passive profile solver checks exact station heights and constrained downhill grades, including diagonal distances, with exhaustive small cases. This is routing and profile evidence, not riverbed edits or drawn water.
- [Vegetation sampling](../asset-packs/nature/vegetation/README.md) selects deterministic, uniquely owned sites across cell boundaries and reads pinned relief, wet areas and protected trunk footprints. [Browser workers](../tests/browser/vegetation.spec.ts) reproduce fixed vectors in development and production. Candidate sites are not yet rendered trees.
- Typed phase observations report bounded work and outcomes without logging geometry buffers or publishing World facts. These increments do not claim arbitrary generation requests, continuous player locomotion, GPU forests, city/underground providers, or physical-mobile release evidence.

Linux cloud evidence for the viewer/nature integration: Node 22.16.0 passed strict typecheck, lint, documentation, production build and 231 Vitest cases before the final native view-contact and capsule-sweep increments. All 28 dev/production Playwright cases on that candidate passed using the temporary Gamepad-only diagnostic profile described above. The unmodified worker-only vegetation cases also passed in both browser profiles independently. These are software renderer checks, not measurements on physical mobile hardware.

After native contacts and capsule clearance were integrated, a fresh Node 22.16.0 run passed strict typecheck, lint, documentation, production build and all 233 Vitest cases. The final diagnostic Chromium rerun passed ten targeted cases across both development and production, including resident contact attribution, shell navigation, the capsule measurement in the reference scene and the worker vectors. The optional-backend refusal is separately exercised by blocking the Havok WASM fetch while asserting that terrain remains visible.

## Camera demand, visible water and vegetation

- **Camera demand.** Open **Explore terrain demo**, focus its canvas and use **A/D**. The two-cell resource window flips at 24/40 m rather than following noise around the midpoint, preserves one latest requested window and cancels superseded work. Explicit shift buttons use the same path. Camera motion is not player locomotion or permission to grow the three-cell region. [Planner](../apps/client/terrain/rendering/terrain-camera.ts) · [Browser checks](../tests/browser/terrain.spec.ts).
- **Visible water.** The shared worker [clips a seed-connected standing-water patch](../asset-packs/nature/hydrology/README.md) to the emitted bank triangles. An open or incomplete shore produces no mesh. For seed 41017, the [bounded upland profile](../apps/client/terrain/physics/terrain-water-profile.ts) chooses one closed patch in cell (1,0), at −2.367 m across both LODs; eligible displayed footprints differ because the bank triangulation differs. The Babylon lease is visual-only, not hydrodynamics, inter-tile water or collision authority.
- **Trees.** [Coarse evergreen geometry](../asset-packs/nature/builders/tree/README.md) provides 128 triangles per tree. [Bounded Babylon instances](../apps/client/terrain/rendering/tree-lease.ts) share trunk/crown draw meshes per nonempty tile and ground their trunks using the same accepted relief rather than the current render LOD. A missing verified wet-exclusion mask suppresses the decoration rather than proving dry ground. [Ecology projection](../apps/client/terrain/generation/terrain-ecology.ts) conservatively excludes the combined expected wet footprints of both visual bank resolutions. This is not authoritative vegetation, optics or tree collision.
- **T08 prerequisite.** The [ground approach kernel](../asset-packs/settlement/README.md) routes a single-layer finite survey with hard grade, declared entry/exit headings and full-width protected-area exclusion. An independent small exhaustive oracle tests success, impossible-on-grid, missing evidence and budget separation. This does not render roads or generate a town.
- **Semantic release path.** The viewer above is still a bounded reference edition, not arbitrary World generation. The first terrain role now uses the same typed `World.Generate` semantic IR and F11 writer as the static asset slice. The next dependency is to coordinate river, route and settlement/plot roles in one admitted request rather than add viewer-only shortcuts. A request must receive a classified refusal for unsupported content, and hard predicates need measured geometry or explicit unresolved evidence. Cities, interiors, caves, broad chunk residency and physical-mobile acceptance remain open.

The integrated scenery checkpoint passed strict TypeScript, ESLint, documentation links, production build and 254 Vitest cases on Node 22.16.0. Ten targeted development/production Playwright checks passed with the same temporary Gamepad diagnostic profile, including rapid camera reversal, water presence, grounded tree bounds/draw counts, disposal, Havok-unavailable behavior and real tree triangle picks. The screenshots are intentionally simple software-rendered reference views, not a visual fidelity or physical-mobile release claim.

### First semantic terrain request

The terrain demo now bootstraps its bounded upland region through [the public typed generation adapter](../asset-packs/nature/specialists/elevation/terrain-generation.ts), not direct World genesis. For the registered `nature:reliefAtLeast` predicate, the logical solver binds the requested terrain role, the existing worker surveys three scoped cells, and independent verification reads extrema from the actual detail-8 emitted triangles before F11 publication. The [tests](../tests/integration/generation/semantic-terrain.test.ts) cover equivalent 5 m / 5,000 mm requests, replay without regenerating a second region, satisfied and impossible fixed-design minima, false optimistic/pessimistic evidence, missing data, unsupported capabilities, cancellation and resource limits. The catalog edition changes its lock to register that operation; the seed and relief construction are unchanged. This is a measured terrain constraint, not yet one semantic request composing river, settlement and buildings, nor a natural-language frontend.

## Joint river site through World.Generate

The [river-site edition](../asset-packs/settlement/compatibility/river-site/river-site-design.ts) installs a distinct pinned catalog without changing the prior upland edition. Its [public adapter](../asset-packs/settlement/compatibility/river-site/river-site-generation.ts) admits one typed `World.Generate`, binds a terrain, a river, a plot and an approach together in the existing logical solver, and publishes them only after the F11 verifier has established the requested constraints. The verifier rebuilds and measures [actual emitted terrain triangles](../asset-packs/settlement/reference-surveys/terraced-reach.ts), an [indexed passive river reach](../asset-packs/nature/hydrology/README.md), the [full plot and river setback](../asset-packs/settlement/parcels/parcel.md), and the [full-width ground approach and access port](../asset-packs/settlement/parcels/parcel-approach.md). The composed fixture also independently requires triangulated support for the whole road strip, not only its centreline.

For seed 41017 and the authorized 64 × 64 m reference cell, a minimum 16 m river-to-parcel setback selects A and the approach at X = 32–36 m. Raising the minimum to 16.001 m selects B and the longer X = 32–48 m approach; B meets the 28 m boundary exactly. A 28.001 m requirement rules out the two authorized pairs only, not every possible continuous design. It leaves World revision and receipt cursor at zero. Equivalent 20 m / 20,000 mm input keeps one canonical receipt. Each positive outcome is one revision with four entities, three relations and a single plot reservation that carries the independently verified reconstruction digest. Unselected IDs are not published.

[Tests](../tests/integration/settlement/semantic-river-site.test.ts) exercise both geometric choices, replay, unit equivalence, impossible finite requests, untrusted survey evidence, budget refusal and unsupported topology. A [cold projection](../asset-packs/settlement/compatibility/river-site/river-site-projection.ts) reads the committed identities, catalog, relation edges and reservation digest, then reconstructs the exact accepted placement from the pinned edition and seed without another generation command. This small execution refuses first-generation admission in an occupied or inherited scope because it lacks a complete ambient occupancy query. It is a measured reference site, not yet connected to a player generator screen and not a claim of general city generation, asphalt mesh, water dynamics, physical locomotion, or physical-mobile G24 compliance.

## Cottage in the compound river site

The [five-role adapter](../asset-packs/settlement/compatibility/river-site/river-site-generation.ts) extends the finite surveyed
river terrace with a single-storey gabled cottage. It is a separate catalog lock; the original
four-role and upland editions keep their existing pins. The public typed draft admits the house,
plot and road references simultaneously and requires `settlement:houseOn`,
`settlement:leadsToDoor` and `settlement:doorWidthAtLeast` in the common semantic IR. The World
does not insert an inferred building or interpret missing topology as permission to use one.

On the seed 41017 reference terrain, each 6 × 8 m cottage fits on a surveyed flat plot. A
one-metre connector continues from the road end to the threshold. The slab height meets the
approach at grade. The 1.50 m wide × 2.25 m high aperture is absent from both render and collider
triangles. The compound verification checks the versioned shell and actual indexed ground, the
complete support/clearance envelope and the world-space join, not just matching room IDs or a
centreline. Greater than 1.50 m required clear width rejects only this fixed catalog; it does not
purport to eliminate other house designs. A 20 m river setback selects the farther plot, approach
and house together.

One F11 write records exactly five genesis events, five relation edges and one reservation with
the combined reconstructible witness. No mesh or collision handle enters the journal.
[Semantic tests](../tests/integration/settlement/semantic-river-house.test.ts) cover width boundaries, JSON/mm
replay, relation admission and forged worker observations. An [independent cold oracle](../tests/integration/settlement/river-house-oracle.test.ts)
clips the actual render and collider triangles against the full open prism, makes a real Havok
capsule sweep and tests native slab contact. Its off-centre sweep catches a jamb that a point ray
misses. It also injects distinct render-only and collider-only obstructions and expects F11 to
withhold the entire site. The [cold projection](../asset-packs/settlement/compatibility/river-site/river-site-projection.ts)
requires the matching catalog, relation edges and reservation before rebuilding geometry. It
does not rerun generation or create new World entities.

Run `npm run test:browser -- tests/browser/river-house-review.spec.ts` to capture the actual
restored site in the development and bundled review profiles. The [review fixture](../tests/browser/river-house-review.spec.ts)
captures both selected sites, a close entry, orthographic sides and a perspective; it also
queries real Babylon triangles and checks disposed native resources. The render adapter binds
actual surface slots and draws the connector from the proved vertices at its original height.
These are reproducible review captures, not a navigable game screen or a pinned visual baseline.

This is a scoped T08/G08 foothold, not the full gate. A street graph, bridge, twelve-house river
town, two floors with stairwell, dynamic doors, furnishings, streamed shell/interior residency,
and normal player input are not covered. A static collision or software-browser check is not
a physical-device performance result.

## Two-storey hall: a real aperture and a joined route

The separate [hall composition](../apps/client/hall/README.md) exercises the 16 × 14 m,
3 m floor-to-floor hall specified by T08/G08 without changing the old cottage's catalog and
cold witness. Its ordinary typed or JSON `World.Generate` declares a hall, a stair flight
and an exterior apron. `settlement:entryFrom` and `settlement:stairsWithin` bind actual
partners, while `settlement:routeWidthAtLeast` and `settlement:routeHeadroomAtLeast` set
hard requirements on the joined route. This reference proves 0.70 m of clear width, including
the reference walker's lateral margin, and 1.80 m of headroom. These are certified lower
bounds. A stronger request remains unresolved, rather than impossibility for other designs.

The [shell](../asset-packs/settlement/hall-shell/README.md) emits separate visual and physical
surfaces for the west entry, both floors and the actual opening through the upper slab. The
[flight](../asset-packs/settlement/hall-stair/README.md) emits 16 rises of 187.5 mm, 15 standard
goings of 312.5 mm and a level landing; its collider follows the physical treads and risers,
not a ramp proxy. The [route verifier](../apps/client/hall/route.ts) independently checks entire
support belts, riser faces and overhead/lateral clearance in both emitted layers from the apron
to the upper floor. Published scope and the planar reservation enclose the true roof overhang,
not just the nominal floor plate.

A successful command commits three entities, two directed relations and one witnessed
reservation in one F11 revision. Meshes never enter the World journal. Cold recovery checks
the actual relations and reservation and rematerializes the matching pinned geometry and route.
The [semantic oracle](../tests/integration/hall/hall-semantic-integrity.test.ts) challenges forged
survey evidence, capped render or collision openings, and replay with the wrong relation or seed.
The [native oracle](../tests/integration/hall/hall-native.test.ts) tests actual contact and continuous
swept capsule segments up and down the entire flight; adding a physical cap refuses passage.
These are static route and native-query test fixtures, not a finished gameplay controller.

The [Playwright review](../tests/browser/hall-review.spec.ts) captures the cold-restored render
in its normal views and explicitly labelled debug sections. [Shared material batching](../apps/client/rendering/README.md) preserves source-part attribution while using one draw group per used review material. A debug cut only affects presentation;
it never substitutes for the real aperture verified on the ordinary mesh.

This slice is still **T08 in progress**. It does not complete the 12-building river-town
acceptance case, its street/junction and bridge network, the furniture and full required room
routes, the production authoring UI, or streamed and physical-device readiness.

## Two-bank bridge crossing and a shared finite composition host

The [crossing assembly](../apps/client/crossing/README.md) joins the actual two dry bank
approaches across the reference terrace’s 8 m wetted reach with one 28 m deck. Its ordinary `World.Generate`
request binds terrain, river, bridge, and two roles of the **same** street type.
`settlement:joinedPath` constraints orient the two ends without depending on director role
names; the river and deck relation refer to the same proved water. Route width and headroom
are certified lower bounds. An unsupported larger request leaves the World unchanged.

The [deck pack](../asset-packs/settlement/crossing-deck/README.md) emits render and native
collision triangle streams with real open ends and side protection. The [site survey](../apps/client/crossing/site.ts)
reuses the existing passive reach proof, verifies bearing terrain and avoids pretending that
an extrapolated road centerline supplies ground. The [joined route check](../apps/client/crossing/route.ts)
checks full support, the grade and seam elevations, rail clearance and the actual wetted
geometry. A successful F11 transaction produces five entities, four relations and one
reservation with a content witness, not a sample-based promise. Cold geometry must reproduce
that exact dependency witness and the retained directed relations.

An [independent native Havok test](../tests/integration/crossing/crossing-native.test.ts) uses six
continuous capsule sweeps across the entire installed path (three lanes, both directions)
and 705 vertical support checks. Artificially removing a metre of deck or closing an
approach with a barrier causes an attributed obstruction or missing support.
[Playwright](../tests/browser/crossing-review.spec.ts) uploads the same cold geometry and
reads native mesh picks at both joins, along the corridor and on open water. The site
overview and eye-level captures are review evidence, not a game controller.

The crossing and the previously published hall now reuse the same [finite composition host](../apps/client/composition/README.md)
and install both through one catalog-pinned registry without a scenario-name switch.
[Semantic tests](../tests/integration/crossing/crossing-generation.test.ts) exercise both editions
and ensure the original hall witness survives moving common code. This admits selected
finite registered recipes, not unlimited search over all conceivable worlds. Reusable
exact surface coverage and typed byte sealing also live outside the fixture directories.

This is still a T08 feasibility slice: the streets here are two straight approach segments,
not the complete 12-house settlement, junction network, bridge closure action, or a
streamed player or vehicle controller. Its absolute bank datum is the existing reference
terrace, not a claim that the full river-town scene at its separate specified elevation is complete.

## Verification of the text and spatial integration

At [57de82e](https://github.com/Fleynaro/Scenurgy/commit/57de82e64fff56a54c42802d7915010aa143b8e1) the local run on Node 22.16.0 passed 903 Vitest cases across 170 files, with 97.22% line and 86.84% branch coverage in the configured scope. The TypeScript production build, lint, scoped formatting and link checks passed. The minified Babylon scene chunk still exceeds the warning threshold at 619 kB. The local development and production Chromium text review suites passed six checks on this revision. The [live check](../apps/world-host/director-translation/README.md#scoped-vocabulary-and-live-development-check) used a temporary loopback operator. The [earlier site revision](https://github.com/Fleynaro/Scenurgy/commit/4000fd7ef900b038c06b359dd74efb10bc40ef93) passed eight editor checks on an isolated rerun after one touch test timed out during a source change. The two local Chromium profiles produced identical focused worktable pixels. All local browser results exclude gamepad discovery as [documented](GOAL_DRIVEN_MIGRATION.md#verification-by-revision). The release verdict remains pending.
