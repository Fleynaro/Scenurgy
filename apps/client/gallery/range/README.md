# Models · Flight mode

Choose **Flight mode** on any applied Models preview. Regenerate a pending draft
first. The current model, lighting and HD quality stay in place. Flight starts
with navigation only, including for a model built with the **Destructible**
option already selected. The viewer does not open a damage session for browsing.

- **Enable damage** appears only for builders advertising a damage projection,
  such as **Star Wars → Venator-class Star Destroyer**. Turning it on prepares
  that projection once; navigation stays live. Disabling it immediately cancels
  an outstanding ray or approach, including a paused one, not an edit already at
  contact. Existing dents, breaches and moving pieces stay in the same preview.
  Enable again to work on the current surface. Use **Reset damage** or leave
  flight to discard it. The inspector recipe and signed World remain unchanged.
- Tap or click a surface; Space uses the center reticle. A round travels before
  making contact. Wait for it to arrive before firing the next round.
- Drag to look, scroll or use + / − to move, WASD to fly, Q/E to descend/ascend,
  Shift to boost, Alt for precision and F to fit. P pauses effects without pausing the camera.
- Pick an **Impact tool**. Burst and ion pulse keep independent **Power**
  and **Radius** controls. The surviving body drifts as well as the released
  assemblies. Gravity affects released material even after launch, not the
  subject. **Fit** reframes the current moving model; it does not stop it.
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
  this sandbox. Escape exits flight.

## Ownership and budgets

[Navigation](navigation.ts) uses the measured span and respects authored eyes
inside rooms. [Inspection](inspection.ts) owns the camera controls and lazily
attaches [damage tools](flight.ts) without refitting the camera. The builder
advertises a boolean **destructible** control. Enabling it must add a valid
fracture recipe, not reorder draws or alter intact geometry. Concealed draws
may be appended. The [Gallery worker](../gallery.worker.ts) replays the applied
recipe at first enable, checks the layout of the common prefix, returns only
the new draws, retains the session and uses its current triangles for picks.
Each open has its own epoch. Cancellation discards stale replies, including
a close from the preceding flight. Only changed geometry, detached material streams and transient
fragments are returned; no frame-by-frame model transfers.

The [renderer](../rendering/index.ts) keeps its own render loop, stage, camera
and PBR textures. Each changed batch hides its clean counterpart for the session.
A [bounded pool](draws.ts) reuses up to 40 fragment draws and one tracer.
[Separated sections](sections.ts) keep the worker's actual material draws
and move around a shared pivot, using the same gravity and pause controls
as chips but **no short lifetime, fade or shrink**. A section is retired
after drifting 12 reference spans or when superseded by new groups beyond
the 16-group, 512-draw or 240,000-triangle residency budget. Retiring it
never heals the model. Sections are visual; later picks refer to the
surviving object, not the departing pieces.
### Surviving body motion

The [worker balance cache](balance.ts) estimates the centre of the remaining
stock from actual triangle area × normalized owner thickness, with a minimum
gauge for open sheets. At first enable it measures the original batches;
afterward it only remeasures changed batches and the released sections.
Sky and new cut walls carry no weight. A finer tessellation or different
chip budget must not indirectly make an object heavier. The worker sends a
small local response on effective changes: inward contact and the opposite
of the estimated momentum of departing groups, plus a moment about the new
centre for off-axis impacts. This is an inspection approximation, **not**
a mass-conserving volume or inertia-tensor solver.

[Recoil](recoil.ts) advances one rigid transform for the original subject,
concealed layers and every replacement draw. Linear and angular speeds are
bounded at 0.028 spans/s and 0.095 rad/s even on repeated cuts. Changing
the pivot preserves both its pose and the old velocity at the new centre.
A released part inherits that instant's orientation, velocity at its own
centre (including angular motion) and spin, then moves independently in
the scene. Nothing is re-uploaded on motion alone. Pausing freezes these
transforms; stepping advances 1/30 second. The Flight group's
`data-body-drift` reports cumulative centre travel in model units on sparse
state changes, including freeze and each manual step, not every paint.

The camera ray is transformed into the displayed body frame on input. The
worker still picks only the edited local geometry. A successful pick locks
the cue to that local point, even if the body moves before the reply or
during approach; the burst originates at the current scene point. A miss or
a refused edit cannot cause recoil. Disarm preserves motion and scars.
Reset/exit remove the borrowed parent and release the temporary draws.

### Floor contact in Flight

The display stage supplies its Y-up receiver height and the original
anti-z-fighting clearance. Hiding the floor by flying beneath it doesn't
remove that support. Orbit, ungrounded and explicitly floorless subjects
keep free recoil. Provider-anchored stock never gains a moving root.

For mobile stock on a receiver the [worker survey](bearing.ts) keeps five
lower support values per draw, updated only for edited indices. Removed
tyres, low trim or a new underside change the next stance; the receiver
itself never moves. [Sliding](receiver.ts) preserves tangential response,
yaw and a short damped rock instead of integrating downward velocity
through the floor. Projection is conservative while tilted, exact at rest.
The five signed slopes bound at most 0.02 radians of roll/pitch. Detached
groups and chips still have independent velocity and optional gravity.
[Landing](landing.ts) stops tumbling at the first potential box contact,
measures the actual indexed low point once, and allows horizontal skid and
yaw. This is a flat receiver for Models, **not** World physics, uneven-ground
collision, inter-fragment collision or a rollover simulation.

**What if?** A replacement provider needs only the existing stage and
damage contracts, no name or wheel tags. [Receiver tests](../../../../tests/unit/gallery-floor.test.ts)
use an offset plane, a removed low draw, a tilted multi-material release,
both gravity settings and an absent floor. The [vehicle regression](../../../../tests/integration/assets/vehicle-fracture.test.ts)
measures real surviving vertices after three downward contacts and 65 seconds
of motion, independently of the worker's cache.

### Furniture inside Levels

[Local fixture release](../../../../packages/asset-runtime/damage/fixtures.ts)
uses typed assembly occurrences and the surviving indexed geometry. It
changes only struck fixture domains, not the enclosing room. Furniture
uses the observed local floor for visual landing; missing or unrelated
floor evidence does not create a receiver. Thin faceplates can follow
a verified host after support is resolved but cannot supply support
themselves. See the [Archives, Venator and assembled Temple regressions](../../../../tests/integration/assets/level-fixtures.test.ts).

### Contact and lighting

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
aid lifecycle run `npx vitest run tests/unit/gallery-range.test.ts tests/unit/gallery-recoil.test.ts`.
The [recoil checks](../../../../tests/unit/gallery-recoil.test.ts) exercise
re-tessellation, moving-frame repicks, independent assemblies, camera refit,
and 128 substeps against a single integration interval.

The flight-only checks cover a level corridor and a rigged character with no
damage capability. The safe-switch regression also cancels a paused approach,
compares the exact frame across disarm and rearm, and resets while disarmed.
