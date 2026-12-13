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
- Pick an **Impact tool**. Burst and ion pulse keep independent **Power**
  and **Radius** controls. Gravity affects even fragments already in flight.
- Choose **Ship ram** to press the surface without cutting a hole. **Strength**
  controls the requested indentation; **Contact area** is a relative area,
  not a length. At 4× the footprint radius doubles, while at 0.25× it halves.
  The cyan guide shows the nominal footprint on the plane of first contact.
  It can run off an edge or disappear behind a raised detail. A rigid surface
  shows **Rigid**. A saturated site reports **At limit**. These count as
  hits but not as new dents; move to a different surface or change the footprint.
- A launch snapshots the tool and sliders. You can switch tools mid-flight
  without changing that contact. Repeat on the new surface, including with
  a different tool. A dent does not launch debris or ignite a plume.
- **Freeze on hit** pauses near peak plume or after the contact guide fades. Advance a frame to inspect the impact. **Save PNG** exports the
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
The [contact guide](contact.ts) adds two reusable, non-pickable draws only
on the first ram: a small lit tug and a footprint ring. The tug is an
approach cue, not a second simulated vessel. Its path cannot affect the
worker pick. [Deformation](../../../../packages/asset-runtime/damage/README.md)
uses the same local revision and surface buffers as fracture. No host
code references named parts or decides how much any particular stock yields.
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
A second pass covers a paused ram, mid-flight tool change, a wider repeat
contact and a burst on the changed hull. Both compare reset and intact PNG
digests from the same browser session. For the bounded draw pool and contact
aid lifecycle run `npx vitest run tests/unit/gallery-range.test.ts` directly.
