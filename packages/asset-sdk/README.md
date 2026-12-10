# Asset SDK

[Engine packages](../README.md) · [Builder architecture](../../docs/BUILDER_ARCHITECTURE_PLAN.md#4-common-sdk-and-provider-lifecycle) · [Construction contract](../../docs/STAGE_1_WORLD_GENERATOR_PLAN.md#construction-data-from-provider-to-runtime)

`@scenurgy/asset-sdk` defines the versioned TypeScript boundary between trusted asset packs, the generation coordinator and runtime adapters. The SDK owns descriptor contracts and verification of construction references, geometry and resource budgets. It depends on public contracts and a structural telemetry port. It has no World mutation, playback, provider registration or Babylon dependency. Packs must export focused implementations of the [provider interface](provider.ts) through a separately validated registration.

## Lifecycle

1. The coordinator supplies an immutable `ProviderInput` with independently resolved context, selected parameter values, exact dependency fingerprint, World seed and a separate writer/job fence. Missing context stays incomplete. A provider calls only local helpers and returns declarative dependencies when it needs another operation.
2. Optional `plan` can propose a dependency or construction envelope. `prepare` specifies `AssetConstruction` and content-addressed recipe metadata. A provider result distinguishes a candidate witness, required dependencies, a scoped cut, one rejected assignment and unknown evidence. The coordinator remains responsible for checking proofs and choosing alternatives.
3. `build` receives a validated prepared recipe, requested level and current job token. It returns CPU geometry only. The caller owns output buffers after return, and transfer releases ownership in the worker. Actual shape and typed resource counts are validated before installation. Runtime adapters own GPU, physics and readiness resources and must dispose them separately.

## Construction and coordinates

[Construction records](construction.ts) use right-handed metre coordinates with +Y up. Part poses map into their parent, and port/collider poses map into their owning part. Geometry tuples are emitted in the asset frame. Units for loads and mass are newtons and kilograms. IDs are stable in their local namespace and remain independent of tessellation and residency. Each surface slot carries a substance, appearance recipe and optical classification. A range of actual indexed triangles maps to one slot and its owning part.

The collision recipe records explicit solid, trigger and non-solid policies. Static mesh colliders name a separate pinned collision resource. Visual LOD never chooses the active physics shape. Local fracture data declares part-to-piece coverage, mass and support references, positive resistance and cap slots. Detailed cut geometry may be prepared later from the pinned recipe. `none` has a reason and `whole` has an explicit recipe. Required attachment and support interfaces survive all declared visual levels.

The [preparation check](check-construction.ts) validates part ancestry, transforms, contract versions, explicit policies, registered references and LOD order. The [geometry check](check-geometry.ts) reads actual Float32 positions and normals and unsigned vertex indices. It checks triangle area, winding against outward normals, material range partition, exact part coverage and UV/mapping validity. Unique backing buffers are charged once at their full byte length. A sliced view still retains its backing storage. The [public validation entry points](validation.ts) also enforce host budgets, exact recipe identity, envelope measurements and classified OpenTelemetry outcomes. Float32 quantization sets the bound-check tolerance in the asset frame.

For a simple one-part mesh, prepare a part with an identity pose and assign its slot to the entire index range. Declare the collider, optical response, fracture policy and finest LOD explicitly. Call `validatePreparedAsset(prepared)` before solving dependencies and `validateBuiltAsset(prepared, built)` before using buffers. A fault reports the affected descriptor path. Neither call installs runtime resources or asserts support and clearance between separate objects.

An [`AssetRecipeRecord`](provider.ts) is the common durable envelope. The World retains the full canonical payload so provider-native inputs survive replay. `validatePreparedAsset(record)` checks construction and returns the typed recipe for the registry's exact provider, dependency and digest checks. The owner and asset-to-frame placement are separate World facts. This allows identical construction to be rebuilt at different placements without changing its content address.

[Pose helpers](pose.ts) apply the shared right-handed XYZW convention to points and directions. Validate a placement pose at its boundary. Direction rotation preserves its units, while point placement adds the parent-frame translation in metres. The generation placement verifier uses these helpers in the exact authority frame. Authored import composes the parent and child transforms before assigning each mesh to the asset frame.

## Evidence and next dependencies

Run `npm exec vitest run tests/unit/asset-validation.test.ts` for independent buffer counts, limits and negative controls, or `npm run test:coverage` for the whole SDK validation path. These tests use in-memory construction fixtures. Pack registration, provider parameter decoding, actual builder algorithms, visible/physical cross-object probes and provider LOD review belong to the connected Stage 1 vertical slice. Per-part transformed geometry association and artifact-byte comparisons will be checked independently when authored and procedural fixtures connect.

Trusted pack exports use the [typed link helper](link.ts) to preserve their specialized decoders behind the common registry interface. [Recipe hashing](recipe.ts) includes provider-specific prepared fields, catalog and dependencies while leaving the job fence in the invocation envelope. The [runtime registry](../asset-runtime/README.md) verifies the exact result again before materializing it.
