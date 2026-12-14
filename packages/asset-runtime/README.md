# Asset runtime registry

[Engine packages](../README.md) · [Asset SDK](../asset-sdk/README.md) · [Builder lifecycle](../../docs/BUILDER_ARCHITECTURE_PLAN.md#4-common-sdk-and-provider-lifecycle)

The [registry](registry.ts) combines immutable catalog declarations with trusted operations installed by the host composition root. It never imports a concrete pack. `discover(type, scope)` resolves a scoped type and returns compatible provider metadata in catalog order, including whether the exact linked code is available in the current realm. This query never instantiates a provider. The coordinator must select a specific candidate before calling `open`; different eligible algorithms may have different feasibility results.

Packs produce installation records with the SDK's [typed link helper](../asset-sdk/link.ts). The helper maintains provider-specific parameter and recipe decoders even when the registry handles several implementations behind one generic data interface. Registration checks namespace ownership and the exact metadata package pin. The current adapter is for statically linked trusted code. A missing runtime operation is distinct from an unknown symbol or an incompatible type. Loading independently distributed executable artifacts is a separate pack delivery responsibility.

`open` resolves a concrete registered output in the active setting and supplies its canonical `outputType` to both planning and preparation. An abstract request identifies an output only when that individual provider has one compatible output. If it has several, the solver opens its exact selected row. An explicit output can itself have descendants. A multi-output provider includes the selected type in the sealed recipe, and cold build checks that pin before calling the materializer. Existing single-output recipes infer the one type from their historical manifest. [Registry coverage](../../tests/integration/assets/asset-registry.test.ts) checks two derived products, a broad ambiguous request, crossed genuine recipes and a historical untagged recipe.

The runtime captures scoped input as immutable canonical data. `prepare` checks catalog and dependency pins, SHA-256 over all provider-specific recipe fields and the SDK's construction contracts. `build` verifies the exact prepared recipe again before the provider runs and checks the returned level, bounds, ranges and measured buffers before giving them to an owning caller. This lets the host rebuild a previous recipe only while its authoritative catalog pin is selected. The registry does not perform F11 publication, specialist search, physical support checking or GPU activation. The caller releases buffers on failed or obsolete activation.

Plan/prepare/build close the operation's telemetry span on success, failure and cancellation. SDK preparation and geometry checks are independent suboperations. Run `npm exec vitest run tests/integration/assets/asset-registry.test.ts` for exact discovery, cold loading, replay-style materialization, changed recipes and cancellation. The [client worker](../../apps/client/README.md) uses exact loaded metadata and independently linked furniture providers. Delivery of executable dependencies and durable artifact retention remain separate work.

The [static authored GLB importer](static-glb.ts) verifies the original artifact bytes before parsing and binds the selected scene to an independently approved semantic sidecar. [Chunk parsing](glb-container.ts) validates the little-endian container and exact embedded buffer range. [Accessor decoding](glb-geometry.ts) bounds every primitive against both its buffer view and the cumulative owned output budget. The worker composes approved rigid node transforms in right-handed metres and converts position and normal arrays to the asset frame. It maps each glTF material name to the stable construction slot of that actual part. Drawing and full SDK asset validation remain at their existing boundaries. The authored offline profile reads indexed triangles with rigid poses and embedded position, normal and index data. General glTF presentation features such as textures, skins, animation, extensions and external buffers require separate import policies. [Khronos glTF 2.0 specification](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html).

Run `npm exec vitest run tests/integration/assets/static-glb.test.ts` for an independently written binary fixture with a rotated parent, re-pinned but displaced child, bad digest, corrupt chunk length, bad index and allocation exhaustion.

The [linked surface palette](surface-palette.ts) snapshots constant metallic/roughness factors independently of geometry and Babylon. Tagged sRGB bytes use the exact piecewise transfer; tagged linear inputs, roughness and metallic factors never pass through color decoding. Unknown appearances and out-of-range factors fail before allocating a GPU material. The [preview adapter](../../apps/client/rendering/preview-finishes.ts) uses linked profiles for Studio furniture and committed inspection; triangle picks inspect the actual installed PBR factors. The [unit swatches](../../tests/unit/surface-palette.test.ts) and [chair browser probes](../../tests/browser/chair.spec.ts) cover constant factors only. Image textures, packed ORM, graph/fallback negotiation, persisted repaints and swatch lighting remain separate gates.

The [bundled GLB reader](bundled-glb.ts) accepts a pack-owned resource URL and expected length. It caps streamed bytes before copying, releases the reader even on errors and leaves digest validation to the importer. Both original courier packs use it.

## Flat fracture preparation

[prepareFlatFracture](fracture.ts) accepts only the common SDK's pinned local
piece/bond policy. An owning worker supplies one coherent, detached snapshot:
an exact instance, any previous sparse wear, a normalized effect and already
resolved bond weights, and fixed or proved-unbound observations for every
referenced support. The provider does not assign external anchors to itself.
Unresolved or moving support is incomplete, not unbound; `whole`-only and
`none` recipes do not silently enter the local algorithm.

It validates the SDK references and exact recipe bytes, saturates wear, walks
the surviving graph in linear time and sorts the bounded output by stable
keys. Fixed ports act as boundary witnesses; they do not weld separate
islands or establish load capacity. Openings and unsupported physics are not
inferred from graph connectivity. The proposal has complete piece/part
membership, mass, fixed ports, newly broken joints and prepared cap-slot
references; a referenced cap is not proof of newly visible geometry. Wear is
per instance, and only its `wear=1` rows represent broken joints. The output
is detached data, or an explicit unsupported/incomplete/budget/cancellation
outcome. The SDK record cap and a deterministic graph-work reservation bound
the preparation; these are not timing, GPU or body-admission measurements.

[Focused local tests](../../tests/integration/assets/flat-fracture.test.ts)
use independently prepared chair and table stock with measured near/far foot
surfaces, recover sparse wear with a fresh exact SDK materializer, and compare
varied graphs with an independent transitive-closure oracle. Run
`npm exec -- vitest run tests/integration/assets/flat-fracture.test.ts`.
This preparation alone is not a damage action or a release gate. The
World still needs authorization and effect-time fences, a deduplicated
journal transition, verified cap/body geometry and visibility, runtime leases,
and split/settlement recovery before exposing damage.

### Verified joinery views

[projectJoineryFracture](fracture-view.ts) takes an independently recovered
installed SDK recipe and rebuilds its reference geometry through the normal
registry. Its bounded joinery profile admits one opaque closed stock draw
and one enclosing solid primitive box for each member. It applies no mesh
booleans. A declared joint cap has evidence only where a nondegenerate
existing planar triangle lies strictly behind every oriented face of its
[closed counterpart](fracture-faces.ts); exact welded edge incidence is
checked first. An open mesh, an untagged mate or a cap owned by a different
part cannot supply that evidence. Authoritative indices, positions and
normals are not changed; only those existing surface ranges are attributed
to the declared cap slot. A particular eye may still be occluded by other
parts, so the optical observer verifies visibility separately. Contacts above the conservative support model,
through-material fracture and new cut geometry are unsupported.

The caller supplies a whole rectangular aperture and verified support
observations. An anchored island cannot move. For this local profile the
post-split boxes must be pairwise separated between islands; every emitted
vertex must lie inside its original solid box, and no displaced box may
intersect the full aperture. This is conservative: a rotated or very close
valid placement may return incomplete rather than infer a free passage.
The result is a bounded scratch projection using normal optical slots and
native primitive recipes, not a provider pin, spawn event or World-wide
clearance proof. No body is installed by this function.

The [closed-stock fixture tests](../../tests/integration/assets/joinery-fracture-view.test.ts)
recover the original normal World bindings, verify both real joinery caps,
and exercise finite-width before/after ray grids in reference optics and
actual headless Havok. Wider just-outside scope, a changed cap owner, a
missing mate triangle, exhaustion and movement of the supported frame do
not pass. This extends the local T06d evidence only. G22/T10a remain open
for authorized effects, dynamic/collider lifecycle, stable optical readiness,
newly meshed cuts, D07 split/settlement persistence, and browser/device gates.

## Timed presentation

The [motion adapter](motion.ts) offers replay, timing and scheduling operations. A checkpoint binds one cursor and its observed part frames to an installed provider, version, exact host recipe and hash of rig inputs. Restore rejects mismatched bindings, then evaluates the pose with no action dispatch. For an entire replay the host must retain time-indexed external observations. A single checkpoint cannot predict future motion.

An installed rig may additionally publish `attention`. For host-driven head
steering, pass `{ joint: rig.attention.joint, yaw, pitch }` to
`sampleRigLook(rig, input)`; both controls are signed fractions in [−1, 1].
Postmultiply the current unmodified parent-local head rotation by that XYZW
offset, then evaluate the hierarchy, attachments and skin. Do not feed the
previous output back, target an undeclared focus bone, or apply a second
look layer to a score already owning the head. A host that records this optional
input stores it independently of the motion checkpoint and clip timeline.

One MotionBatch belongs to one visible set. The host supplies absolute seconds, camera-derived LOD and measured display pressure in [0,1]. Background poses target 60, 30 or 15 Hz, down to half that rate under pressure. Interactive poses, new bindings, live landmarks and any score with grip, gait, reach or hard windows require a fresh result. Mark other time-sensitive actors critical. An abort between actors discards the unpublished batch. No batching decision changes simulation or action outcomes. Run `npx vitest run motion-runtime` for cancellation, replacement, reverse seek, live anchors, replay and pressure tests.

Use `cueOnContact(provider, response, markerId, targetId, current, previous)` to turn the first observed touch into a named time in another score on the same clock. Pass chronological exact samples from the host tick. An unreachable target, sustained hold or backwards seek produces no trigger. Tracks can refer to the new marker with `sync`. The supplied response is validated when the missing marker is added. Retain the resolved score for scrubbing. Short contacts between samples require finer host ticks.

## Equipment

[Outfit materialisation](equipment/README.md) fits independent SDK wearables to the checked current body and LOD. It returns worker-owned draws sharing one skeleton, not an inventory mutation.

The [Gallery damage session](damage/README.md) edits an opt-in local instance in the viewer worker. It uses the existing indexed drawing and semantic ownership, independently of the durable prepared fracture graphs and replay.

### Local asset and motion registration

[installAssetPacks](installation.ts) links a trusted set of checked-in, independent
asset and motion modules by unique ID. Call its loaders only when the corresponding
consumer needs them, such as Models motion inspection. An asset or motion manifest
cannot select a scene layout or authorize changes to the World journal.

## Mechanism playback

[Mechanisms](mechanisms/README.md) evaluates sparse pose changes on existing asset instances. It is separate from builder admission and world generation. The Models worker also owns [damage](damage/README.md) state for eligible assets; material/fracture part ownership and the original moving source part are distinct.
