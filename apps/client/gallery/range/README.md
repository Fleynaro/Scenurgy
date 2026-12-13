# Models · Destruction range

Open **Models → Star Wars → Venator-class Star Destroyer → Destruction range**.
The button uses the applied model, including the chosen geometry detail,
inspection light and HD sampling. Regenerate a pending draft first. Entering
temporarily requests the builder's destructible projection, even if the
ordinary **Destructible** setting was left off. No changes to saved settings,
World assets or authored mesh buffers are made.

- Tap or click a surface; Space uses the center reticle. A round travels before
  making contact. Wait for it to arrive before firing the next round.
- Drag to look, scroll or use + / − to move, WASD to fly, Q/E to descend/ascend,
  Shift to boost and F to fit. P pauses effects without pausing the camera.
- Pick an arcade profile, then tune **Power** and **Radius**. The values are
  dimensionless. Gravity applies immediately, including to airborne pieces.
- **Freeze on hit** pauses near peak plume. Advance a frame to inspect the impact. **Save PNG** exports the
  live canvas without controls. **Reset damage** or leaving flight discards
  this sandbox. Escape exits the range.

## Ownership and budgets

The builder advertises a boolean **destructible** control. Enabling it must
add a valid fracture recipe, not reorder draws or alter intact geometry.
The [Gallery worker](../gallery.worker.ts) replays the selected recipe once,
retains the mutable session and uses its current triangles for every pick.
Each open has its own epoch. Cancellation discards stale replies, including
a close from the preceding flight. Only changed geometry and transient
fragments are returned; no frame-by-frame model transfers.

The [renderer](../rendering/index.ts) keeps its own render loop, stage, camera
and PBR textures. Each changed batch hides its clean counterpart for the session.
A [bounded pool](draws.ts) reuses up to 40 fragment draws and one tracer.
The [batched impact VFX](impact-fx.ts) and [procedural billboard shader](impact-shader.ts)
share one depth-tested draw for four overlapping bursts and a tiny scalar noise tile.
A pooled light fades dynamically if the stage has headroom. No illumination is baked
into the model. Gravity is a local visual effect, not rigid body simulation.
The camera can travel through surfaces for inspection.

The [browser test](../../../../tests/browser/gallery-destruction.spec.ts) opens
the real Models route and checks worker contact, visible persistent damage,
in-flight cancellation and restoration against a clean frame.

With dependencies and Playwright Chromium installed, run from the repository
root. Build once before the check: the shared Playwright config also starts a
production preview server.

```sh
npm run build
npx playwright test tests/browser/gallery-destruction.spec.ts --project=chromium-reference
```

The test attaches the actual HD canvas captures before contact, at the
freeze point, on a second impact, after all fragments expire and after reset.
It compares reset and intact PNG digests from the same browser session.
