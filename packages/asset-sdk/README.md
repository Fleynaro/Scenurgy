# Asset SDK

[Engine packages](../README.md) · [Builder architecture](../../docs/BUILDER_ARCHITECTURE_PLAN.md#4-common-sdk-and-provider-lifecycle) · [Vector World design](../../docs/VECTOR_WORLD_GENERATION_PLAN.md)

`@scenurgy/asset-sdk` defines the versioned TypeScript boundary between trusted asset packs, asset consumers and runtime adapters. The SDK owns descriptor contracts and verification of construction references, geometry and resource budgets. It depends on public contracts and a structural telemetry port. It has no World mutation, playback, provider registration or Babylon dependency. Packs must export focused implementations of the [provider interface](provider.ts) through a separately validated registration.

## Model library

[Gallery types](gallery.ts) describe optional editor controls, examples and transferable geometry. The [provider adapter](gallery-provider.ts) at `@scenurgy/asset-sdk/gallery-provider` prepares and validates isolated previews for compatible providers. This helper is loaded separately from the main entry. The [client library](../../apps/client/gallery/README.md) owns discovery and the renderer. Gallery examples never register semantic capabilities. When moving an editor, declare its former full gallery keys in `previousKeys`. The client accepts unambiguous former keys for bookmarks, favorites and settings, validates the current field schema and always writes the current key. Active keys take priority. The optional scope argument supplies the actual local job bounds for assets larger than the default workshop. A finish can specify a nonnegative `emission` multiplier for self-lit surfaces. Omitting it gives zero emission and keeps existing swatches unchanged. The optional `weathering` strength in [0, 1] controls [local wear](../../apps/client/gallery/rendering/patina.ts) in the Babylon inspector. A positive `weatheringScale` increases pattern frequency when greater than one. The default is one. Optional `opacity` passes visual coverage independently of the optical slot used by semantic queries. These presentation settings leave geometry and part identities intact.

When a validated batch has several surface ranges with the same appearance ID, the preview uses a single draw with its original buffers. The inspector groups the draw by its nearest common ancestor, or by the batch ID across separate part trees. Each entry of `GalleryMesh.surfaces` still records the original slot and part. For a zero-based triangle number `i`, select the range where `firstIndex <= 3*i < firstIndex + indexCount`. This metadata is present only for combined draws. Single-range batches keep their original view, and mixed appearances retain per-range meshes even if their inspection colours match. The [regression test](../../tests/unit/asset-validation.test.ts) exercises these cases. The preview leaves the original construction and index partitions intact for runtime optical queries.

### Shared preview stages

Use [`stagedGallery`](gallery-stage.ts) at the **Gallery entry point** to suggest a context for a whole family, e.g. `export default stagedGallery(cards, { profile: "landscape" })`. A selector `(values, model) => hint` can instead inspect the actual result to omit a redundant sky, choose an indoor eye, or decline with `undefined`. Only the small data record on `GalleryModel.stage` leaves the worker, never the selector. A builder's explicit stage wins over every default. A wardrobe's fitting body uses the same projection without copying its rig or bindings.

Context is not model content: no stage geometry in construction meshes, colliders, budgets, selection, saved recipes or semantic tags. Preview lights stay live, not painted into albedo, vertex colours or surface maps. The viewer budgets quality independently of the generated LOD; a sharper display setting does not reconstruct missing geometry or invent detail in a low-resolution source. See [wrapper tests](../../tests/unit/gallery-staging.test.ts) and [real pack cases](../../tests/integration/assets/gallery-outdoor-contexts.test.ts).

[`galleryPracticals`](gallery-practicals.ts) can add bounded **live** fixture lights to the stage. Call it once inside a trusted worker projection after clipping, with an exact emitting material and a throw in metres. With no target it groups the first matching static draw as a single lamp. One or two XYZ survey targets instead select the nearest distinct indexed emitting ranges, so a clipped or unpowered diffuser cannot leave a ghost light. This is a presentation approximation, not a photometric simulation. See [real fixture and shell tests](../../tests/integration/assets/gallery-contexts.test.ts).

## Lifecycle

1. The caller supplies an immutable `ProviderInput` with independently resolved context, selected parameter values, exact dependency fingerprint, World seed and a separate writer/job fence. Missing context stays incomplete. A provider calls only local helpers and returns declarative dependencies when it needs another operation.
2. Optional `plan` can propose a dependency or construction envelope. `prepare` specifies `AssetConstruction` and content-addressed recipe metadata. A provider result distinguishes a candidate witness, required dependencies, a scoped cut, one rejected assignment and unknown evidence. The caller remains responsible for checking proofs and choosing alternatives.
3. `build` receives a validated prepared recipe, requested level and current job token. It returns CPU geometry only. The caller owns output buffers after return, and transfer releases ownership in the worker. Actual shape and typed resource counts are validated before installation. Runtime adapters own GPU, physics and readiness resources and must dispose them separately.

### A bounded static support measurement

A caller can pass a [horizontal floor witness](floor-support.ts) to the
[placement probe](static-placement.ts): an exact frame, a height, and the
inclusive XZ rectangle in metres. The probe separately requires actual
same-part mesh contact and checks that solid geometry does not penetrate the
plane. Supplying the plane does not prove load capacity or authorize a write.

## Construction and coordinates

[Construction records](construction.ts) use right-handed metre coordinates with +Y up. Part poses map into their parent, and port/collider poses map into their owning part. Geometry tuples are emitted in the asset frame. Units for loads and mass are newtons and kilograms. IDs are stable in their local namespace and remain independent of tessellation and residency. Each surface slot carries a substance, appearance recipe and optical classification. A range of actual indexed triangles maps to one slot and its owning part.

The collision recipe records explicit solid, trigger and non-solid policies. Static mesh colliders name a separate pinned collision resource. Visual LOD never chooses the active physics shape. Local fracture data declares part-to-piece coverage, mass and support references, positive resistance and cap slots. Detailed cut geometry may be prepared later from the pinned recipe. `none` has a reason and `whole` has an explicit recipe. Required attachment and support interfaces survive all declared visual levels.

The [preparation check](check-construction.ts) validates part ancestry, transforms, contract versions, explicit policies, registered references and LOD order. The [geometry check](check-geometry.ts) reads actual Float32 positions and normals and unsigned vertex indices. It checks triangle area, winding against outward normals, material range partition, exact part coverage and UV/mapping validity. Unique backing buffers are charged once at their full byte length. A sliced view still retains its backing storage. The [public validation entry points](validation.ts) also enforce host budgets, exact recipe identity, envelope measurements and classified OpenTelemetry outcomes. Float32 quantization sets the bound-check tolerance in the asset frame.

For a simple one-part mesh, prepare a part with an identity pose and assign its slot to the entire index range. Declare the collider, optical response, fracture policy and finest LOD explicitly. Call `validatePreparedAsset(prepared)` before solving dependencies and `validateBuiltAsset(prepared, built)` before using buffers. A fault reports the affected descriptor path. Neither call installs runtime resources or asserts support and clearance between separate objects.

An [`AssetRecipeRecord`](provider.ts) is the common durable envelope. The World retains the full canonical payload so provider-native inputs survive replay. `validatePreparedAsset(record)` checks construction and returns the typed recipe for the registry's exact provider, dependency and digest checks. The owner and asset-to-frame placement are separate World facts. This allows identical construction to be rebuilt at different placements without changing its content address.

[Pose helpers](pose.ts) apply the shared right-handed XYZW convention to points and directions. Validate a placement pose at its boundary. Direction rotation preserves its units, while point placement adds the parent-frame translation in metres. [Static placement checks](static-placement.ts) use these helpers in the exact evidence frame. Authored import composes the parent and child transforms before assigning each mesh to the asset frame.

### Receiving transferable display bindings

The [projection check](projected-bindings.ts) verifies the slot, owning part and
appearance of each actual emitted range against the independently retained
construction. It also checks the part and port table, construction envelope, and
exact part coverage and triangle allowance of the requested LOD. It runs after
bounded structural decoding and accepts legitimate differences in batching,
tessellation and non-exact visual parts between levels. The original slot,
construction schema and archive digests do not change.

Port metadata preserves construction identity, not proof of contact or clearance.
The receiver does not re-prove shading, collider placement or which of two exact
authorized slots on the same part originally covered an individual triangle.
Those claims still require independent provider/physical evidence.

## Evidence and next dependencies

Run `npm exec vitest run tests/unit/asset-validation.test.ts` for independent buffer counts, limits and negative controls, or `npm run test:coverage` for the whole SDK validation path. These tests use in-memory construction fixtures. Pack registration, provider parameter decoding, actual builder algorithms, visible/physical cross-object probes and provider LOD review belong to their independent consumer or provider tests. Per-part transformed geometry association and artifact-byte comparisons will be checked independently when authored and procedural fixtures connect.

Trusted pack exports use the [typed link helper](link.ts) to preserve their specialized decoders behind the common registry interface. [Recipe hashing](recipe.ts) includes provider-specific prepared fields, catalog and dependencies while leaving the job fence in the invocation envelope. The [runtime registry](../asset-runtime/README.md) verifies the exact result again before materializing it.

For a provider with several declared products, `ProviderInput.outputType` names the exact selected output in both `plan` and `prepare`. Use that value to construct the selected product and include it as `outputType` in the bytes passed to `sealAssetRecipe`. The registry checks it while accepting the preparation and before building a retained recipe. The field remains optional on historical records from providers whose pinned manifest declares a single output.

[Static terrain contact resources](terrain-contact.ts) implement the existing SDK `ContactShape {kind:"mesh", digest}` for one bounded upward-facing terrain patch. The **STC1** binary contract is little-endian: four ASCII magic bytes, two unsigned 32-bit counts (vertices, indices), packed float32 XYZ metre positions, then uint32 counterclockwise triangle indices. Source indices may be 16 or 32 bits. Render normals, textures, feature keys and visual LOD are not contact data. Choose the physical tessellation explicitly, encode it off-thread where appropriate and store the returned SHA-256 in the accepted construction. The same pin restores the same diagonals/holes even when a different visual LOD is resident. The decoder checks actual bytes against this separate pin, exact lengths, limits, finite coordinates, index range and upward nondegenerate winding. It does not certify topology coverage, origin placement, collision readiness or a traversable route.

For worker deployment a pack may contribute an `AssetProviderPack` as the default export of `worker-assets.ts`. Each current or retained edition pairs its data-only manifest with a factory list receiving its exact verified pin. The [Buildings registration](../../asset-packs/buildings/worker-assets.ts) keeps verified retained editions separate from the current edition. The [runtime registry](../asset-runtime/registry.ts) checks each edition before opening a provider through the existing asset registry.

Gallery finishes can request a studio highlight with `clearFinish` from zero to one. Omitting the field disables it. The numeric range editor supports `display: "color"` for packed sRGB8 integers from 0 through 16777215. This remains an ordinary number in a provider recipe.

The [gallery contract](gallery.ts) supports data-only conditional controls as described in the [editor guide](../../apps/client/gallery/README.md). For settings migration, a builder can declare `previousSettings` with each complete earlier field schema and defaults for exactly the added keys. Each schema needs a distinct field count. Only file import accepts historical values. Import validates the old schema before dropping explicitly named `retired` keys. Both old and current domains must admit each retained choice. The [preview adapter](gallery-provider.ts) defaults to 50,000 triangles and 8 MiB. Trusted multipart providers can select the assembly profile (250,000 triangles, 16 MiB) up to the ordinary SDK validation ceiling. Neither editor data nor a saved recipe can raise the profile.

### Procedural physical surface charts

A [gallery surface map](gallery-surface-map.ts) always has an sRGB pigment map and its vertex UV chart. Opaque samples may supply a second, less dense pair of linear RGBA streams on that same chart: signed tangent-space normals encoded in RGB and roughness/metallic in G/B. These are new parameters for live lighting, not a way to include baked light or a replacement for optical material ownership. The model budget validates dimensions and rejects incompatible aliasing of albedo, normal and finish arrays. Each backing buffer is charged once. Missing physical charts preserve conventional scalar preview finishes.

## Articulated geometry

A [rig](rig.ts) is an optional part of a built representation, shared by its skinned draws. Bind coordinates are absolute right-handed metres. Parent indices precede children. Each draw has four bone influences per vertex and sparse additive XYZ displacements applied before skinning. A corrective can use the product of two controls, such as lip closure on a displaced jaw. Morph IDs, expression shortcuts and uniformly sampled cyclic tracks travel with the built resource. Runtime selection, timing and weights remain local to the consuming instance.

An optional `channelSet` identifier names a coefficient convention for display. The supported controls always come from `channels`. The inspection sphere's `focus.at` is in absolute bind space, including when `focus.joint` is supplied. A viewer then carries the centre through that joint's inverse bind and animated hierarchy. Omitting the index retains a stationary target.

The [rig validator](check-rig.ts) checks hierarchy, sample normalization, joint and channel references, cardinalities, finite data and backing stores. The gallery adapter forwards the original arrays without repacking indices. A render LOD may omit individual channel deltas for missing geometry. The rig's control namespace stays stable. Rigid providers can omit these fields entirely.

An installation may expose additional current namespaces in `AssetProviderPack.families`. Each is linked independently against the host's exact catalog pin. This lets [Vehicles](../../asset-packs/vehicles/README.md) install both cars and trucks without changing the manifest digest already in car saves. Historical editions stay in `retained`.

### Prepared assembly size

[Recipe hashing](recipe.ts) and [registry capture](../asset-runtime/registry.ts) share a bounded canonical profile of 3 MiB and 196,608 nodes for an already prepared construction and its build envelope. The 8,192-record validator remains independent. This avoids losing detailed optical slots or physical contacts when an assembly fits the record budget but exceeds the ordinary 1 MiB authoring gateway. Admission of new requests and handling of non-witness results retain the gateway profile. These limits do not enlarge other envelopes such as World transactions. Existing byte sequences and digests are unchanged. The [validation suite](../../tests/unit/asset-validation.test.ts) covers the boundary and a historical digest.

### Close-range finishes

A provider may request [GalleryDetail](gallery.ts) on a [swatch](gallery-provider.ts).
Use `grain` for mottled surfaces, `weave` for fabric, or `fibres` for a directional
growth pattern. The first two follow immutable rest positions in metres.
Fibres require a UV0 chart across and along a bundle, in sampling intervals.
For dense pile, supply `nap` in [0, 1] and a chart in **metres** instead:
zero means close-cropped, one means long. Unspecified nap retains the
ordinary lock or feather treatment. The [animal adapter](../../asset-packs/animals/anatomy/coat.ts)
converts the grid only after verification, before Gallery transfer.
The inspector rejects a missing, nonfinite or wrong-length chart and strengths
outside [0, 1]. Omit the field for a plain material. Providers can remove the
entire effect at lower detail. The worker transfers an opted-in chart once.
See [the gallery shader](../../apps/client/gallery/rendering/microstructure.ts).

## Time-seekable environment projections

The [environment contract](environment.ts) separates an admitted, immutable presentation profile from a pure timed observation. The [atmosphere workspace](../../asset-packs/atmosphere/README.md) exposes the trusted daylight provider. Its samples may light a view without assigning actual weather in the World or participating in physical placement. A projection has no geometry job token or authority to create entities; physical objects continue to use the validated construction path above.

An `EnvironmentProjection` may also supply a non-physical optical carrier using ordinary `AssetConstruction`, `AssetLod` and `GeometryBatch` contracts. The [canopy](../../asset-packs/atmosphere/canopy/README.md) uses this boundary for one ignored, non-pickable screen, not a fake sky object in a saved World.

## Timed presentation

[Motion contracts](motion.ts) use the same [bind rig](rig.ts) as embedded clips. A provider compiles validated data into a stateless absolute-time sampler. Translations are offsets from local bind positions. A sample includes independent contact residuals, actor and prop data, and diagnostic markers. No result grants a World interaction or changes an event log. Trusted [installation](../asset-runtime/installation.ts) discovers providers lazily by namespace and rejects ambiguous keys. For replay retain the provider ID and version, validated score, exact rig recipe, frame inputs and playhead. Registering a provider does not grant execution or World authority.

## Modular character equipment

The SDK exports provider-neutral wearable contracts from [wearable.ts](wearable.ts). Character providers publish a `CharacterAppearanceTarget`; clothing, armor and accessory providers publish `WearableDefinition` records; the composition admission pass validates rig/species capabilities, extensible slot aliases, slot capacity, layers and exclusivity before any geometry is built. `planWearableComposition` is deterministic and returns accepted/rejected items, covered body regions and actionable diagnostics. Geometry fitting, morph correction, cloth simulation and clipping verification remain explicit provider/runtime responsibilities: admission never claims a garment physically fits merely because its rig family matches.

The [equipment binding](equipment/README.md) links this admission result to actual rigged body regions and independent suppliers. The optional final [preview adapter](gallery-provider.ts) observer sees the checked construction for this same build. [Shared field validation](gallery-values.ts) admits only complete, domain-checked values.

The optional [skinned mesh writer](skinned-mesh.ts) supplies parent-first joints, indexed optical ranges, sparse facial deformations and material batching without a renderer.

[Gallery fracture metadata](gallery-fracture.ts) is an optional builder declaration for the [transient inspection runtime](../asset-runtime/damage/README.md). It binds stable surface owners rather than pigment, triangle numbers or named asset branches. Omit the field entirely for ordinary builds.

### Independent geometry evidence

[Placement](static-placement.ts) tests a measured pose against actual reference
triangles, requested samples and native contact backing. The SDK also offers
[horizontal datum verification](horizontal-datum.ts), [mesh hashes](mesh-witness.ts),
[triangle-box incidence](clearance-box.ts) and
[indexed route measurements](geometry-evidence/README.md). These functions verify
specific data supplied by the caller. They do not choose layouts or authorize writes.

### Retained fixture lighting

[Emitter banks](gallery-emitter-banks.ts) bind one explicitly installed material
and its surviving owner IDs to a typed, per-instance brightness target (0–1).
Use the same control to drive a script or the inspector. A zero-output source
needs an explicit standby rating to be switchable. Ownership is deduplicated,
and large circuits are partitioned at 128 owners. No point light, signed
asset mutation or electrical simulation is implied. [Fixture projection](gallery-provider.ts)
forwards these controls alongside existing joints and practical lamps.
