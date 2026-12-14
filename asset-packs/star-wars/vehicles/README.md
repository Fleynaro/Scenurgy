# Star Wars ground vehicles

[Star Wars pack](../README.md) · [Spacecraft](../spacecraft/README.md)

The [ground builders](ground/README.md) supply reusable surface vehicles, independent of rooms and spacecraft hulls.

## Native Gallery review

Surface vehicles use the same inspection deck as parked spacecraft. There is no hangar builder or additional vehicle behind the subject. The fitted camera is 0.27 rad above horizontal; the receiver sits just below the lowest indexed vertex.

In **Models**, select the indicated preset, set **Scene** on, **Studio** at 100%, **HD**, Grid off and **Views → Scene view**. The geometry is still the chosen LOD. The [pack registry](../gallery.ts) only supplies a presentation hint; turning context off restores the neutral inspector. These are native 1536 × 864 Babylon captures from Chromium 134/SwiftShader, not source textures or pre-lit assets. They are visual references, not byte-level goldens.

Run the [capture tool](../../../tools/provider-fixtures/asset-review.mjs) from the repository root with a **new** output directory. The [review plan](hd-review.json) uses zero-based preset indices. Compare the raw frames with the builder pages below before replacing a reviewed image.

```sh
SCENURGY_NO_GAMEPADS=1 SCENURGY_REVIEW_SCOPED=1 node tools/provider-fixtures/asset-review.mjs review-sw-vehicles asset-packs/star-wars/vehicles/hd-review.json
```

Numbers below are measured on the displayed presets. The three triangle counts come from independently built near, medium and far projections. Mesh bytes and batches describe only the **near** subject, not the camera, lighting, shadow passes or GPU allocations. The HD inspection used one 2048² shadow map and a 32² procedural reflection cube (32,760 RGBA8 bytes with mips). One shadow receiver supplies the panel pattern with no additional bitmap. These are repeatable workload counts, not a mobile frame-time claim.

| Model                                               | Preset           | Stage | Near / mid / far triangles | Near mesh bytes | Batches |
| --------------------------------------------------- | ---------------- | ----- | -------------------------: | --------------: | ------: |
| [MTT · Multi Troop Transport](ground/mtt/README.md) | Trade Federation | deck  |      7,984 / 4,584 / 2,896 |         467,760 |      11 |
