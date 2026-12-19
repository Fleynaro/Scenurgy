# Test drive runtime

[Games](../README.md) · [Vector generation](../../generation/README.md) ·
[Public generation contracts](../../../../asset-packs/generation/contracts.ts)

The [host](../host.ts) opens one disposable session for an exterior vector
map and a selected vehicle. This is a local game, not the signed World or
a second generator. The [assembly loader](assembly.ts) and [vehicle
worker](vehicle.worker.ts) build the selected [vehicle and occupants](vehicle.ts)
away from the main thread. [Mount](mount.ts) keeps the resulting meshes
and changes their poses; neither the tyre solver nor the camera rebuilds
a vehicle. [Stage](stage.ts) owns the visible scene. [Session](session.ts)
connects [controls](controls.ts), [camera](camera.ts), fixed steps, streaming
and session-only [knockdowns](impacts.ts). Stop the session to revoke input,
workers, frame work, graphics and physics resources.

## Looking around

**Start driving** and **Continue driving** request [pointer lock](lock.ts)
on desktop. Move the mouse to look, with no button held. **Esc** releases
the cursor and pauses the drive. If the browser denies capture, drag to
look, or click the canvas to request capture again. On touch, drag with
one finger while another can steer or accelerate.

**C** or **Camera** cycles Chase → Cockpit → Hood → Overhead. Cockpit
uses the seated driver's actual eye midpoint. Only that driver's head
is hidden in this view. Hands, steering wheel and passengers stay in the
same scene. A vehicle without an eye binding skips this mode. Hood is a
separate camera above the nose. Chase and Overhead orbit through 360°.
In Chase, Overhead and on foot in City sandbox, moving the mouse upward
lowers the eye around the subject. At ground contact the eye slides towards
the subject, following local street height rather than pointing away into
empty sky. The pivot stays on the upper body. A low angle can crop the
feet or wheels. Hood and Cockpit still allow independent look up and down
to 2° short of vertical (relative to the chassis in Cockpit).
Use **Ctrl** + vertical left drag, **+ / −** or the wheel to zoom.
**Home** recenters only the camera.

[Look input](look.ts) cancels held gestures on pause, focus loss and
view changes. A parked car keeps the angle. In motion the view returns
smoothly after 1.25 seconds of hands-off driving. Turning the camera
never changes the vehicle heading or the streaming observer.
The orbit shortens against nearby resident contact boxes and samples the ground
along its arm. These are local proxies, not triangle-perfect visibility.
The [browser check](../../../../tests/browser/drive-camera.spec.ts) covers
drag, wheel-free zoom, switching while focused and pause during a moving orbit.

The [pointer-lock check](../../../../tests/browser/drive-eye.spec.ts) covers
relative motion, low chase orbit, the cockpit, browser unlock and resume on desktop
Chromium. [Pitch regressions](../../../../tests/unit/drive-pitch.test.ts)
check the pivot in Babylon view space, clearance over slopes and curbs, wall
contraction, heading and independent first-person pitch. The arm checks up
to 16 local support samples, plus its clipped endpoint, not scene triangles.

## Frame budget

[Render scale](render-scale.ts) adjusts only the 3D framebuffer under
sustained pressure: 100%, 84%, 70% or 56% per axis relative to the selected
viewport budget. Falling back takes two slow presentation epochs, recovery
takes six fast ones. Geometry, contacts, simulation ticks and HUD text
stay independent of that scale. The presentation queue limits outstanding
WebGL frames instead of replaying obsolete views.

On the canvas, `data-draws` and `data-triangles` are per-frame means of
Babylon draw calls and active indices divided by three over the latest
presentation epoch (at least 500 ms). `data-pixel-scale` reports the scale
used in that epoch. `data-fps` counts submitted frames, not monitor refreshes.
`data-drive-ms` is a sample of CPU time spent stepping physics, not GPU
time. Compare it separately with worker wall time (`data-generation-ms`)
and the longest foreground upload slice (`data-upload-peak-ms`).
A slow software renderer can still cause simulation time to be discarded;
`data-dropped-seconds` exposes that backlog since the last clock reset.

## Local contact lease

[ResidentGround](ground.ts) takes only the native foreground and its actual
intersecting owners, never the visual survey, apron or sky. The host calls
`prepare(frame)` and drains its checkpoints in [small slices](stream.ts).
A speculative turn or cancelled upload can call `cancel()` without changing
the ground under the car. `commit(frame)` requires the same fully staged object
and publishes it synchronously with the new visual lease. `dispose()` drops
both snapshots and the local displacement set. No save or packet is edited.

- [Support](surface.ts) uses the exact upward triangles at signed global
  coordinates. Each regular 4 m soil tile stores the two original planes
  (432 KiB total at 3 × 3 pages); a missing triangle stays missing. Irregular
  soil, dry cave approaches, lane and shoulder surfaces, pavement and clipped
  water use 8 m bins and projected barycentric tests. A tyre asks only its
  local bin for the highest dry contact within a 55 cm upward step; a higher
  flyover must not lift a car underneath. Paint cannot support a wheel.
- [Obstacles](obstacles.ts) keep one conservative oriented box per occupied
  fixture, rock or building. Trees use the trunk, not the canopy. Bridge rails
  and piers use separate member envelopes to leave deck openings free.
  A shared template is measured once per live identity. Nearby queries emit a
  spanning proxy once even if many bins overlap it. Only authored breakaway
  occurrences receive a gameplay release speed. Fallen IDs survive window
  replacement and car reset; a fresh session clears them.
- [Native walk-up entrances](walk-up-contact.ts) admit only complete indexed,
  grade-rooted stair prisms and their true triangular tops. The original
  Khrushchyovka floor remains distinct from the measured
  [Stalinka and Brezhnevka street strips](street-walk-up.ts): only the
  outward extension of the envelope within each clear strip is removed
  below headroom. The closed facade, shoulders and overhead remain solid,
  including at Far. A variant with no staircase, unsupported dimensions,
  obstructed headroom or missing/overlapping stock retains the original
  conservative box. Stair prisms remain solid for vehicles, cameras and
  airborne pedestrians; a grounded walker tests higher risers at foot
  reach before stepping to the committed support triangles. The
  [street and courtyard replay](../../../../tests/integration/vector/russian-walk-up-contact.test.ts)
  checks ascent/descent, Far door-only stock and a staircase crossing
  signed ownership. This does not open or model a traversable interior.
- [Spawn](spawn.ts) ranks installed lane poses, then looks for a clear patch
  of dry ground on an expanding grid. It checks the oriented footprint,
  installed roof clearance, support slope, corners, centre and a short
  forward margin. A long vehicle must also fit the conservative contact
  radius of the first tick inside the committed world, not just its tyres.
  No fit returns no spawn, not a guessed altitude or a road requirement.
- Per snapshot: up to 80,000 projected faces, 320,000 irregular face links
  (512 per cell), 16,384 boxes and 98,304 box links. Over-budget staging fails
  rather than silently dropping obstacles. Active and candidate grids can
  coexist; query code never scans all scene meshes. Scheduling checkpoints
  are CPU work limits, not guarantees on browser timing or device FPS.

## Vehicle and scope

Select **VAZ classics · 2104–2107** in the garage, choose a preset, or open
**Test drive** from **Models → Russia**. A tuned car uses its applied settings and the installed
seat count (one driver, up to three passengers). Adjust **Test drive** in the
car’s parameter groups for mass, acceleration, braking, speed limits and
tyre grip. This changes the simulated response, not just the preview.
The [road catalogue](../drive-catalog.ts)
admits full Models keys without loading builders. Both the garage and the
assembly worker use the [same provider lookup](providers.ts), including
[Russia’s automobile cards](../../../../asset-packs/russia/automobiles/gallery.ts)
but not its buildings. A missing provider or invalid recipe is an error, not
a request for a generic sedan. The [integration check](../../../../tests/integration/assets/drive-vaz.test.ts)
covers the handoff, steering, occupants and repair.

[DrivePhysics](physics.ts) provides `create`, `step`, `sample`, `reset` and
`dispose`. A private Havok V2 scene uses a NullEngine, not a second render
pass. One rigid chassis receives one [suspension and grip](physics-tyres.ts)
load per installed hub station. A twin tyre group uses one shared hub. The
[solid proxy set](physics-blocks.ts) is local and bounded.
[Game contacts](contact.ts) and [vehicle calibration](physics-contract.ts)
use metres, +Y up, +Z forward and positive yaw towards +X. Tick at 120 Hz.
Missing support or excess simultaneous obstacles hold the simulation, not
an invisible floor. Up to 256 released occurrences persist within a session.

- Supported layouts are a rider-balanced inline pair, a sidecar with an
  actual third contact, and two through five mirrored road axles. Station
  keys identify suspension readings and crash damage, never vehicle types.
- Provider handling calibrates mass, acceleration, braking, speed limits
  and grip. Explicit session settings take precedence. Static load is
  divided among stations; adding an axle does not double propulsion.
- Inline steering requests a bank from curvature and speed, limited by
  the installed rider's lean range. A damped angular impulse acts on the
  body, so the tyres, rider and camera follow the same roll. It neither
  tilts a stationary bike at full lock nor balances a bike in free flight.
  With traction the service brake can damp excess yaw during a banked stop.
  A sidecar relies on its real support triangle, not the rider assist.

These are game proxies, not articulated trailer joints, deformable tyres,
gear simulation, arbitrary mesh interiors, cave driving, saved crash state
or an authoritative traffic model. Test both the dry countryside and dense
road networks:

```sh
npx vitest run tests/integration/vector/drive-ground.test.ts tests/unit/drive-physics.test.ts tests/unit/drive-fleet.test.ts
```

The [contact checks](../../../../tests/integration/vector/drive-ground.test.ts)
cover signed seams, wet and stacked surfaces, clearance and cancellation.
The [fleet checks](../../../../tests/unit/drive-fleet.test.ts) exercise actual
Havok steering and braking, a banked high-speed stop, sidecars on either
side, six- and ten-station suspension, impacts, held frames and reset.
The [delayed handoff test](../../../../tests/integration/physics/drive-residency.test.ts)
holds a moving car until a prepared neighbour can be drawn, then crosses
the old edge at a distant signed address. See also the [physics tests](../../../../tests/unit/drive-physics.test.ts)
and [Games verification steps](../README.md#verification).

### Steering and release

The [tyre model](physics-tyres.ts) filters the signed demand **once**, on
admitted physics ticks. The same rack fraction drives contact forces and the
displayed mechanism. A signed ratio at each hub specifies how much of
the rack it follows. Parallel front steering remains the default. Multiple
steering and fixed axles use an effective wheelbase derived from the slope
of rack ratio versus axle position.

- Keep the actual steering stop at parking speeds. Reduce available angle
  towards `atan2(a × wheelbase, v²)` at speed. The 8 m/s² upper target is
  reduced by track width and centre of mass height for tall or narrow
  vehicles, or by the rider's lean limit. This assists the input; it does
  not guarantee traction. Measure planar speed at the
  steering axle, including sideways motion from yaw. A sliding car, especially
  in reverse, can lose forward speed without actually slowing down.
- Engage at 2.5 available strokes/s and unwind at 5, **both** limited to
  0.77 rad/s at the road wheels. A 34° stop takes 93 ticks from neutral at
  low speed. Reversing input spends only the time left after reaching centre
  on the opposite stroke. Releasing does not snap yaw or cancel momentum.

These are game calibrations, not real-vehicle specifications. The separate
rise/return rates and speed assist follow NVIDIA’s
[Vehicle Controls example](https://github.com/NVIDIAGameWorks/PhysX-3.4/blob/master/PhysX_3.4/Documentation/PhysXGuide/_sources/Manual/Vehicles.txt#L547-L610).
See also [parallel versus Ackermann steering](https://www.mathworks.com/help/vdynblks/ref/kinematicsteering.html).
The [native steering checks](../../../../tests/integration/physics/drive-steering.test.ts)
use the real showroom car and Havok, not a prescribed path. They compare
dry-road circles, a 100 ms tap, sustained steering, reverse release and loose
ground. Release settling tracks the last tick above 0.5°/s during two seconds
of observation. This is a regression test, not a tyre model validation.

```sh
npx vitest run tests/integration/physics/drive-steering.test.ts
```

### Crash damage

Keep the load-bearing collision shape and the cosmetic mesh separate. The
car does not need a deformable-body solver: the admitted native contact gives
us a location and the closing component of velocity. A glancing contact should
do less damage than a square hit at the same approach speed. Do not infer
damage from ground support forces or treat a breakaway street prop as a wall.

- `DriveImpact.vehicle` uses chassis-local positions and inward normals; the
  obstacle contact still uses world coordinates. The driving session owns
  damage, not the asset template or a streamed world chunk.
- Mechanical damage addresses installed wheel station keys and changes the
  tyre response. Visual mesh names and artist materials must not decide the
  available steering, load or grip. Conversely, cosmetic deformation must
  not replace or rebuild the rigid-body collider.
- Cosmetic response is opt-in and evaluated on impact. Retain door and other
  pivot ownership; update affected geometry without rebuilding the asset
  or doing a mesh scan on every simulation tick.
- Reset repairs the player's car. Previously knocked-down props retain their
  own occurrence state; do not resurrect them as a side effect of car repair.

These are deliberately game-calibrated approximations. BeamNG's
[deformation groups](https://documentation.beamng.com/modding/vehicle/sections/beams/)
and [flexbody material changes](https://documentation.beamng.com/modding/vehicle/sections/flexbodies/)
illustrate why a part's response should be authored separately from contact
detection; Scenurgy does not run BeamNG's soft-body solver. The
[PhysX vehicle reference](https://nvidia-omniverse.github.io/PhysX/physx/5.6.1/docs/Vehicles.html)
likewise separates tyre forces, load and slip from body collision.

| Resting stock | Localized front impact |
| --- | --- |
| ![Intact drive sedan](impact-stock.jpg) | ![Buckled hood, damaged front parts and shed bumper](impact-front.jpg) |

A hard strike can unseat the nearest hood, boot or side-door latch. Borrow
the installed hinge descriptor, not a guessed orientation: the fixed edge
stays tied to its pivot while the rest of the leaf bends and fills the new
opening. Before a strike nothing is articulated for damage. Side-door
interior trim and glazing move with the installed leaf rather than the
chassis. The same physical patch can grow with repeated contacts.

Paint loss is a bounded coating layer on the underlying live triangles.
Optical clusters and bumpers use builder-authored rigid assemblies: only
damaged lenses are replaced, and a released bumper stops following the
body, carries its own motion in absolute coordinates and settles on loaded
ground. Damage and debris are owned by the driving session and reset along
with the car. This does not install debris as a new world obstacle or
replace the rigid chassis collider. Whole-car fracture and windshield
fracture in Models are unchanged.

The captures use a mounted production sedan in Babylon and replay admitted
Havok contacts. Short warm hits and expensive first uploads are separate
costs; these captures are not mobile performance proof.

```sh
npx vitest run tests/unit/drive-damage.test.ts tests/integration/assets/drive-damage-skin.test.ts tests/integration/assets/drive-closures.test.ts tests/integration/assets/drive-damage-parts.test.ts
```

### World draw distance and time

The shared AutoSim / City pause screen controls world detail, material quality,
render scale, draw distance and time of day independently. Far is the default,
Local draws only the resident neighbourhood, and Extended adds a larger distant
ring. The selected distance is shared between games; the time changes only the
current session. Distant visual pages never enter the tyre/boarding collision
window. The playable ring stays unchanged. Applying waits for the new frame and
the existing vehicle, player, world seed and pose stay live. If a dense map
cannot fit the optional survey on first load, Local is used for that session.

### Lighting and time of day

Drive and City share Fast, Natural and Film lighting presets in the pause menu.
Sun/moon and sky-fill multipliers, EV, contrast, tone mapping, haze, procedural
cloud visibility and shadow sizes can also be set individually. Lighting
presets do not change texture quality, world detail, draw distance or resolution.
The active sky, window emission and two nearest practical street lights use
the same world-time sample. A shadow atlas is clamped to device limits,
retained between frames and reused on ordinary streaming updates. Only
admitted geometry casts its static shadows; the distant scenery remains a
visual backdrop. There is no full-screen bloom, ambient occlusion or extra
deferred rendering pass in this profile.

### Opted-in building contact

[Building contact](building-contact.ts) reads the actual upright six-face prisms of a room-enabled Draft. Each piece of a split wall is indexed separately by occurrence, slot and ordinal. Horizontal top planes of treads and slabs share the removable blocker in [ResidentGround](ground.ts). The ordinary closed porch verifier never deposits a second copy in the terrain triangle index. Pitch and roll do not generate false walk surfaces. A recipe flag without native wall, floor and partition stock keeps the conservative fallback. The game consumes trusted worker output and does not infer a floor from arbitrary triangles. The obstacle and cell budgets continue to apply.

[Walking replay](../../../../tests/integration/vector/building-walk.test.ts) exercises three placements, a yard entrance, both directions through two stair intervals, a closed partition and a cancelled frame. Run `npx vitest run tests/integration/vector/building-walk.test.ts tests/unit/city-walk.test.ts`. Static gameplay contact does not install Models door controls.

The [shared stock reader](../../../../packages/asset-runtime/damage/building-stock.ts) preserves each upright member orientation after a [structural cut](../../../../packages/asset-runtime/damage/building-breach.ts). A rebuilt contact grid then uses the surviving pieces, including their new side faces.

### Live breach transaction

[Rolling windows](stream.ts) suspend anticipatory loads during damage. The old
GPU lease and [ground](ground.ts) remain active while the generation pool
prepares one occurrence. Copying immutable grid references except the struck
owner avoids rebuilding roads or measuring adjacent buildings. Cancellation
revokes the staging ticket. The replacement and its contacts publish together
on GPU readiness. Only validated remnants may lack the original walls.
A session remembers at most 32 changed occurrences and 32 MiB of replacement
stock, subject to the resident limit. The current remnant stays at its hit
detail when revisiting a parcel. A changed identity or over-budget candidate
is rejected. Closing the game discards this history. See the [walk integration
test](../../../../tests/integration/vector/building-walk.test.ts).

### Pedestrian sights

When the [launcher](../city/launcher.ts) is equipped, [the camera](camera.ts)
uses a standing eye at 92.3% of actor height and the current orbit heading.
The actor is hidden only in this mode. A narrow upright subject in external
view can use a shorter low orbit with a progressively wider lens. The
[corner projection checks](../../../../tests/unit/drive-pitch.test.ts) still
require the whole body in the frame. The city input replay also exercises
the upper pitch limit, boarding, driving and return to walking.

### Surveyed glazing

The [building survey](building-contact.ts) indexes independent six-index glass leaves
in the same staged grid as prisms. Only segment queries request their world triangles.
Camera, car and walking queries ignore their enclosing boxes. A sheet between panes
has no collision volume. Builders supply closed inner glazing where a pedestrian needs
a barrier. Removing the occurrence also retires these candidates.

Thin window frames and opaque spandrel quads use the same segment path.
Aiming at a facade joint therefore reaches the weather screen before an
inner window. Only released glass contributes to the pane count.

For a rounded support with one combined surface interval, the [stock reader](../../../../packages/asset-runtime/damage/building-stock.ts)
recovers the same inscribed heart for the obstruction and for fracture. Facet
count or fluting changes no longer remove the post from the contact survey.

The [circus](../../../../asset-packs/buildings/circus/README.md) exposes structural wall chords and jambs, glazing and both column types as obstructions. Its apron and curved banks share the existing slab and tread queries. The [pedestrian replay](../../../../tests/integration/vector/building-walk.test.ts) tests the centre seam and the backstage wall.

### Impact scheduling

[Window edits](stream.ts) share a single immutable remnant between two
cancellable readers. The contact grid and the hidden renderer may finish
in either order. The existing commit runs only after both readers succeed
and the cancellation token is still valid. Failure discards both candidates.
The [handoff regression](../../../../tests/integration/physics/drive-residency.test.ts)
forces a late indexing error after the draw is ready. The latest accepted
[stage timings](../city/README.md) include task and frame waits, so they
can be substantially higher than the time spent in the upload loop.
