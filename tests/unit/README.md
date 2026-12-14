# Unit tests

[Tests](../README.md) · [Harness](../../packages/test-harness/README.md)

[Wardrobe recipes](gallery-wardrobe.test.ts) checks cross-pack discovery, a live attachment on two bodies, slot conflicts and stale version rejection. Run `npm exec vitest run tests/unit/gallery-wardrobe.test.ts`.

[Motorcycle layout](motorcycle-layout.test.ts) checks wheel reserves, steering reach, independent sidecar fitting and sparse admission against 256 generated assignments. Run `npx vitest run tests/unit/motorcycle-layout.test.ts`.

[Commercial buildings](../../asset-packs/buildings/commercial/README.md) share the [admission schema](commercial-parameters.test.ts) with [model prompts and all 36 previews](commercial-gallery.test.ts). The [survey](commercial-survey.test.ts) verifies the hierarchy and independent style influences. Exercise [moving footprints](commercial-massing.test.ts), [roof fitting](commercial-roof.test.ts), [street openings](commercial-facade.test.ts), [interior clearance](commercial-interior.test.ts), [bridge landings](commercial-links.test.ts) and [complete walking routes](commercial-crossings.test.ts) separately.

[Industrial buildings](../../asset-packs/buildings/industrial/README.md) use independent checks for [plans](industrial-plan.test.ts), [loading and glazing](industrial-facade.test.ts), [roof skins](industrial-roof.test.ts), [inclined contacts](industrial-contact.test.ts), [interiors](industrial-interior.test.ts), [transfers](industrial-access.test.ts), [services](industrial-services.test.ts), [stock](industrial-materials.test.ts) and [all presets and model patches](industrial-gallery.test.ts). Run `npx vitest run tests/unit/industrial-*.test.ts`.

[Apartment buildings](../../asset-packs/buildings/apartments/README.md) separate [style and wear geometry](apartment-style.test.ts) from [material blending](apartment-materials.test.ts). Check [all 36 presets](apartment-gallery.test.ts), [admission](apartment-parameters.test.ts), [sections](apartment-massing.test.ts), [window placement](apartment-facade.test.ts), [extensions](apartment-annex.test.ts), [roof shapes](apartment-crown.test.ts), [slab holes](apartment-slabs.test.ts) and [walkable routes](apartment-interior.test.ts) with `npx vitest run tests/unit/apartment-*.test.ts`.

[Gallery discovery](model-library.test.ts) checks independent pack loads, schemas, invalid inputs and memory bounds. [Pack examples](pack-gallery.test.ts) and [settlement examples](settlement-gallery.test.ts) exercise the builder projections. On a custom YT-1300, replacing the dish must preserve the other assemblies, and changing the drive glow and surface wear must preserve indexed geometry. On the Munificent, the wing and fin controls must preserve both forward shells and the drive. The [gallery adapter test](asset-validation.test.ts) uses alternating triangle owners to verify that a single draw retains exact per-range attribution and mixed finishes stay separate. [Rendering cases](gallery-render.test.ts) check geometry framing and the thumbnail projector. [Rig playback](gallery-rig.test.ts) checks an unrelated articulated plate, native skinning and mixed sparse deltas through Babylon NullEngine. Run `npx vitest run tests/unit/*gallery*.test.ts tests/unit/model-library.test.ts`.

[Harness cases](harness.test.ts) check malformed input, boundary seeds, a deliberate oracle mismatch and clock monotonicity. Run npm run test:unit; no browser is required.

[Performance cases](performance.test.ts) check ring wraparound, percentiles and monotonic timing without relying on wall-clock sleeps.

[Rule declarations](rule-sdk.test.ts) exercise mixed obligations through the public gateway, alternative suppliers, typed groups and scoped overrides. [Pack rule digests](pack-rule-pins.test.ts) preserve five historical and active program bundles. Run `npx vitest run tests/unit/rule-sdk.test.ts tests/unit/pack-rule-pins.test.ts`.

[Contract tests](contracts.test.ts) exercise canonical ordering, UTF-8 SHA-256, malformed values, limits, decimal seeds and independent keyed digests.

[Wire tests](wire.test.ts) reject duplicate escaped JSON names, malformed syntax, excessive input, incompatible units and wrong identity forms before semantic processing.

[Catalog tests](catalog.test.ts) use independent synthetic setting manifests to check exact pins, scoped aliases, type graph validation and cursor fencing. No provider execution occurs.

[Inspector catalog tests](inspector-catalog.test.ts) match every shipped rule body and scoped vocabulary against its owning installation. They check retained floor types and pins, default protections, guarded effects, new provider subtypes and request-local rules.

[Normalize tests](normalize.test.ts) admit the full twelve-constraint river-town example through the shared JSON/TS boundary, compare canonical order/seed/units, and check malformed or unauthorized requests. The fixtures are metadata only; no generated geometry is claimed.

[Preset manifest tests](presets.test.ts) preserve all ten IDs, canonical default seeds and nonempty required capability/evidence metadata. They are not visual or world-generation acceptance tests.

[Schema tests](wire-schema.test.ts) exercise structural export and grammar isolation; [artifact tests](artifact.test.ts) use an independent Node hash to validate actual byte snapshots. The normalize cases additionally exercise lexical rule/quantifier scopes, effect authority, structured values, instrumented phases and immutable IR.

[World view tests](world-view.test.ts) exercise persistent index rotations and range reads, old snapshot isolation, subject tombstones and duplicate genesis rejection.

[Preview reply tests](asset-preview.test.ts) exercise the transferred construction table, including parent cycles, missing bindings, duplicate identities and port limits before Babylon installation.

[Static worker protocol cases](static-asset-protocol.test.ts) check the exact job fence, allocation cap and request-hash/trace correlation while preserving provider-native inputs and classified non-witnesses.

[Finite search tests](finite-search.test.ts) compare the initial solver with independent exhaustive enumeration and check proof/unknown/budget distinctions and slice parity.

[T04 intervals](interval.test.ts), [objectives](objective.test.ts) and [local rule grounding](rules.test.ts) test conservative arithmetic and independent finite witnesses, weighted priority scoring and incomplete evidence, independent rule supports and branch rebuilding. The finite-search tests additionally cover dynamic narrowing and cumulative propagation limits.

[Scalar defaults](defaults.test.ts) verify precedence, mandatory pins, equal-rank conflict and rebuilding from independent supports. Finite search tests also verify exhaustive versus best-found ranking and preservation of hard-feasible candidates on budget exhaustion.

[Specialist graph tests](specialist-graph.test.ts) compare the coordinator's component plan with an independent transitive closure matrix. They check both edge directions, input permutations, read deduplication, invalid producer references and input caps. A long chain and feedback ring exercise the explicit traversal stacks.

[Compute pool tests](compute-pool.test.ts) drive the bounded one-slot client transport, cancellation and failure recovery using a controlled endpoint and virtual watchdog clock. Structured clone detaches the reference transfer, stale transport replies are injected after replacement, and cancellation from the result decoder closes its own diagnostic outcome.

The [unit-policy regression](normalize.test.ts) compares complete admitted IR and hash for the same sketch in metres, centimetres and millimetres. It covers tight and broad grants, raw decimals that alias a binary64 bound, and rejection of fractional field indices. The [wire cases](wire.test.ts) exercise exact lattice ticks separately from continuous coordinates.

[Logical worker result tests](logic-result.test.ts) refuse mismatched request hashes, traces and World writer stamps, and check terminal status, binding values and finite ranking evidence. Actual structured-clone transfer and solver execution are covered in the browser suite.

[Asset SDK validation](asset-validation.test.ts) measures emitted triangle counts and buffer bytes directly. Negative controls exercise malformed part and support references, optical transmission, fracture mass and cap slots, missing material coverage, invalid winding and backing-store retention. These descriptor fixtures are independent of a renderer or provider class.

[Beveled stock geometry](beveled-box.test.ts) welds actual vertex positions for independent closed-surface checks, measures the analytic bevel radius and checks cost and transformed extents. It covers collapsed core axes, a cheaper sharp level and preallocation failures. Provider visuals require their own fixture captures.

[Commitment group cases](normalize.test.ts) verify JSON and typed canonical equality, hash changes under policy changes, rejection of repeated and unknown roots, preservation of unlisted requirements and exact host authorization. [Structural schema checks](wire-schema.test.ts) confirm the optional group shape and supported policies are visible to external consumers.

[Coarse tree](coarse-tree.test.ts) reconstructs closed triangle topology, winding, normals, coverage and normalized bounds from the actual trunk and crown buffers.

[Crossing deck tests](crossing-deck.test.ts) traverse indexed triangles in both real surface streams to measure open end portals, underside, footing seats and guard spacing. They corrupt one stream at a time and check equivalent triangulations, fixed memory bounds, placement precision and telemetry isolation.

[Finite layout candidate assembly](finite-layout-proposal.test.ts) checks shared fresh identities, conflicting declarations, event ordering, count ceilings and ownership of detached data. It tests provisional World deltas, not physical feasibility.

[Capability offer preparation](capability-offers.test.ts) exercises multiple independent realizations of one operation, exact and exhausted bounds, cancellation, provider refusal, and ambiguous offer IDs. Finite scope closure and independent F11 verification are different responsibilities.

[Static surface projections](static-surface-projection.test.ts) validate actual render indices, frame translations and backing-store bounds before any GPU allocation.

[Constructive goal closure](constructive-goals.test.ts) admits typed requests, derives bounded multistage role and relation requirements, checks exact authored reuse and independent supports, and runs the resulting constraints through a real logical session with absent, false and true evidence.

[Site sketch operations](site-editor.test.ts) check explicit zero versus unknown samples, overlapping paint, reversible connected strokes, local identity and strict form decoding.

[Site prompt tests](site-prompt.test.ts) expand counts, services, styles and painted regions through the existing composer reader, then check valid and reversed dependencies. [Model prompt tests](model-prompt.test.ts) exercise scoped parameter descriptions, whole-patch validation and error responses. Run `npx vitest run tests/unit/site-prompt.test.ts tests/unit/model-prompt.test.ts` without a provider key.

[Constructive closure cases](constructive-goals.test.ts) compare direct, inferred and nested positive uses on false, missing and true measurements. They also check both endpoint premises, independent proof removal, finite slot alternatives, exact work boundaries and existing-only grants.

[Population grounding](role-populations.test.ts) tests mixed-radix count traversal at the 4,096-fact boundary, exact external work accounting, empty populations, identity preservation and invalid resource limits.

[Specialist execution](specialist-execution.test.ts) compares one-worker and reordered parallel schedules with an independent recurrence. It covers discovered dependencies, cycles requiring joint output, cancellation, stale evidence, failed ports and closure budgets.

[Viewport presentation](viewport-presentation.test.ts) checks independent canvases, nested overlays, hidden-tab suspension and explicit paint barriers. The [inspector browser case](../browser/generation-inspector.spec.ts) checks a resize while covered and native draws after closing the modal.

[Residential construction](house-parameters.test.ts) checks the typed house controls against the public editor, continuous style admission, malformed assignments and stable feature variation.

[Unfurnished interiors](house-interior.test.ts) sweep person-sized paths across actual treads, decks and room openings. [House facades](house-facade.test.ts) check complementary wall intervals, glazing, damage and a closed-door negative control.

[House roof tests](house-roof.test.ts) measure clipped slopes, dormer apertures, deterministic ageing and all three roof representations.

[Residential workbench](house-gallery.test.ts) exercises discovery, prompt controls, 16 complete presets at three levels, deterioration, room removal and cutaway isolation. Run `npm exec vitest run tests/unit/house-gallery.test.ts`.

### Civil aircraft

Run `npx vitest run tests/unit/aircraft-*.test.ts`. The [aircraft guide](../../asset-packs/vehicles/aircraft/README.md) covers [patch batching](aircraft-patches.test.ts), [admission and envelopes](aircraft-layout.test.ts), [contact planes](aircraft-gear.test.ts), [foils](aircraft-foils.test.ts), [power and lift](aircraft-power.test.ts) and [actual cutouts and cabin geometry](aircraft-fuselage.test.ts).

The [rail controls](rail-controls.test.ts), [track solver](rail-track.test.ts) and [formation checks](rail-formation.test.ts) exercise conditional stock selection, curve fitting and physical clearances. The [traction](train-power.test.ts), [saloon](train-passenger.test.ts) and [freight](train-freight.test.ts) probes check the component geometry of [Modular train](../../asset-packs/vehicles/trains/README.md).

The [bus platform checks](bus-layout.test.ts) exercise 160 platform assignments, including both yaw stops. The [deck tests](bus-interior.test.ts) measure bank allocations, landings, triangle contacts and staircase cutouts. Run `npx vitest run tests/unit/bus-layout.test.ts tests/unit/bus-interior.test.ts`.

[Character species](character-species.test.ts) checks [profile mixing](../../asset-packs/characters/species/README.md), bounded numerical inputs, neutral recovery and independence from outfit choices. Run `npm run test:unit -- character-species`.

[Motion composition](gallery-composition.test.ts) tests the [editor](../../apps/client/gallery/motion/README.md) against independent attachment, prop and cue names, nested references, clock offsets, conflicting role bindings and omitted interval data. Run `npx vitest run tests/unit/gallery-composition.test.ts`.

### Motion

[Installation](motion-registration.test.ts) checks lazy discovery and duplicate IDs. [Admission](motion-admission.test.ts) covers bounded data and temporal dependencies. [Pose compilation](motion-program.test.ts) checks speech, layered control, observations and gait envelopes. [Kinematics](motion-kinematics.test.ts) checks distances, swivel limits, static balance, contacts, additive poses and prerequisite order. [Runtime](motion-runtime.test.ts) verifies pinned restoration, clocked contact onset and adaptive display sampling. Run `npx vitest run motion` to include [catalog integration](../integration/motion-catalog.test.ts).
