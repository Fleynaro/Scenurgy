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

[Contract tests](contracts.test.ts) exercise canonical ordering, UTF-8 SHA-256, malformed values, limits, decimal seeds and independent keyed digests.

[Wire tests](wire.test.ts) reject duplicate escaped JSON names, malformed syntax, excessive input, incompatible units and wrong identity forms before semantic processing.

[Catalog tests](catalog.test.ts) use independent synthetic setting manifests to check exact pins, scoped aliases, type graph validation and cursor fencing. No provider execution occurs.

[World view tests](world-view.test.ts) exercise persistent index rotations and range reads, old snapshot isolation, subject tombstones and duplicate genesis rejection.

[Preview reply tests](asset-preview.test.ts) exercise the transferred construction table, including parent cycles, missing bindings, duplicate identities and port limits before Babylon installation.

[Compute pool tests](compute-pool.test.ts) drive the bounded one-slot client transport, cancellation and failure recovery using a controlled endpoint and virtual watchdog clock. Structured clone detaches the reference transfer, stale transport replies are injected after replacement, and cancellation from the result decoder closes its own diagnostic outcome.

[Asset SDK validation](asset-validation.test.ts) measures emitted triangle counts and buffer bytes directly. Negative controls exercise malformed part and support references, optical transmission, fracture mass and cap slots, missing material coverage, invalid winding and backing-store retention. These descriptor fixtures are independent of a renderer or provider class.

[Beveled stock geometry](beveled-box.test.ts) welds actual vertex positions for independent closed-surface checks, measures the analytic bevel radius and checks cost and transformed extents. It covers collapsed core axes, a cheaper sharp level and preallocation failures. Provider visuals require their own fixture captures.

[Crossing deck tests](crossing-deck.test.ts) traverse indexed triangles in both real surface streams to measure open end portals, underside, footing seats and guard spacing. They corrupt one stream at a time and check equivalent triangulations, fixed memory bounds, placement precision and telemetry isolation.

[Static surface projections](static-surface-projection.test.ts) validate actual render indices, frame translations and backing-store bounds before any GPU allocation.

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

### Vector world generation

Use `npm run test:vector` for authoring, independent style overrides,
provider choice, dense road parameters, signed ownership, edition-local
viewport controls and Worker gateway checks. The integration suite separately
requires real provider buffers, not placeholder meshes.

[Regional sections](regional-section.test.ts) checks walking clearance and slab holes in [regional floor plans](../../asset-packs/russia/interiors/README.md).

[Structural cuts](structural-breach.test.ts) checks rotated volume conservation, walk-sized voids and brittle pane isolation in the [asset runtime](../../packages/asset-runtime/damage/README.md#physical-building-stock).

[City projectile](city-projectile.test.ts) checks swept glass, foreground expiry,
ground impacts, local contact coordinates and order independence at signed placements.
Run `npx vitest run tests/unit/city-projectile.test.ts`.

[Building decks](building-deck.test.ts) checks the occupied plan area and
exact stair opening against all emitted structural prisms and residual caps.
Run `npx vitest run tests/unit/building-deck.test.ts`.
