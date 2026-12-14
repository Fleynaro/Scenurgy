# Interior asset pack

[First-party asset packs](../README.md) · [Asset SDK](../../packages/asset-sdk/README.md) · [Stage 1 interior operations](../../docs/STAGE_1_WORLD_GENERATOR_PLAN.md#starter-builder-catalog-mandatory)

The interior pack owns reusable local construction algorithms for furniture. It exports digest-pinnable catalog metadata and trusted provider links. [JoineryChairProvider](builders/chair/README.md) constructs a legged chair with interchangeable wood or upholstered construction families. [JoineryTableProvider](builders/table/README.md) creates apron or trestle constructions with the same finished tabletop contract. The builders use public SDK and base geometry contracts. The pack also supplies semantic definitions and placement through the shared engine.

The additive 1.1 manifest exposes the table while preserving the exact original chair-only 1.0 manifest for retained recipes. The worker registry selects the available operation links by the verified package digest and catalog. A table needs the catalog declaring its operation.

[Interior semantics](semantics/README.md) publishes the versioned layout vocabulary and [seat and work rules](semantics/rules/README.md). These declarations explain and derive role obligations before physical testing.

[Floor placement and measurement](layout/README.md) consumes already bound local envelopes and directed use obligations. It keeps chair/table construction independent from layout and verifies groups without relying on any scene name.

### Optional placed-floor joinery receiver

The separate `placedJoineryManifest` successor adds the pinned
`interior:keepUseClear(recipient, volume)` language and explicitly requests
the existing placed-floor SDK read. `linkPlacedJoineryChair` receives the
actual floor support and exact body scope, then delegates to the same native
joinery, collision and semantic geometry as the existing chair. The original
furnishing and gallery manifests and recipe bytes remain unchanged.
The [opt-in World deployment](../../apps/client/composition/site/README.md#a-joined-native-workroom-recipient)
owns creation and the directed relation, not this builder. It returns a
separate historical certificate after native contact remeasurement; the
optional receiver does not borrow Site or World authority.

## Model gallery

[Native joinery](joinery.ts) owns the historical 1.0/1.1 manifests and the chair/table SDK links.
Both cards load that construction leaf directly, so a geometry-only worker never imports floor rules,
placement or the World runtime. The [main pack entry](index.ts) re-exports the same links and pins;
existing consumers and saved recipes retain their API and data.

[Shared controls and finishes](gallery/README.md)

[Chair](builders/chair/gallery.ts) and [table](builders/table/gallery.ts) expose the dimensions from their production codecs, both construction families, wood species, seed and LOD. Each materialized surface retains its construction part and finish. The [gallery entry point](gallery.ts) keeps these examples local to the viewer.

[Worker registrations](worker-assets.ts) pair the exact supported manifest editions with local executable providers for static verification and committed mesh reconstruction. See the [SDK installation contract](../../packages/asset-sdk/README.md).

[Registration](manifest.ts) exposes lazy contributions to the [installed pack registry](../../packages/generation/planning/README.md). [Specialists](specialists/README.md) translate admitted obligations and independently check evidence. [Builders](builders/README.md) own physical outputs. [Inspection](inspection.ts) exposes declarations for a verified edition.

## Native Models review

Both joinery projections use the same matte studio as free-standing Furniture. The oil finishes add metric grain, not a painted sheen. Construction parameters, attachment faces and physical support limits are unchanged.

![Joinery chair · Dining chair in the shared studio](builders/chair/context.jpg)

[2 capture recipes](context-review.json) · 2 cards. The frames use Chromium and Babylon at 1536 × 864, HD, live lighting and the selected geometry LOD. The largest subject in this set has 8,232 triangles. The maximum observed scene draw count was 15. These are still-frame observations on a software GPU, not a device frame-rate guarantee.

From the repository root, pass a **new** output directory:

```sh
node tools/provider-fixtures/asset-review.mjs review-interior asset-packs/interior/context-review.json
```

Inspect each resulting image before replacing the corresponding documentation image. The generated report records the actual camera, geometry and renderer settings. HD controls sampling and material detail independently from geometry. Only the HD captures in this section and the corresponding builder reviews use this setup. Documentation images are never model textures.
