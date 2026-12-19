# Games and Test drive

[Client](../README.md) · [Vector editor](../generation/README.md) · [Vehicle motion](../../../asset-packs/vehicles/fabrication/drive.ts)

**Home → Games → Test drive** opens the garage. Pick a road vehicle,
a preset, a passenger count and a landscape. The available vehicles are cars,
motorcycles, rigid trucks or tractors without trailers, and single-section
buses. The simulator drives one chassis at a time; it does not strip trailers
or joints from a selected model. Use **Test drive** on a compatible Models card
or on an exterior map in the vector editor without losing the current draft.
Allow a new tab. The garage supplies the missing selection. Controls are
listed on the [game card](registry.ts). Passenger count is capped by the built
vehicle's available seats.

City, Forest and Field use ordinary vector maps. Selecting **Editor map**
keeps the authored map and signed page; the game requires room for an
active 3 × 3 neighbourhood, even for a single-page editor preview.
If no dry, supported spawn fits, choose a different area rather than
forcing the car onto an obstacle. The vehicle uses supported Near or Mid LOD for its visible
mechanisms; the Eco, Standard, High and Ultra geometry tiers remain
independent. A new session starts with an intact vehicle, not the last damage
or control pose from Models.

## Pause → Graphics

Use **Apply graphics** before continuing. The pause menu holds a draft;
Continue without applying keeps your previous settings. These controls are
local to this drive, not changes to the saved map or the car's geometry.

- **World materials**: HD is the driving default. Eco and Standard show
  coated glazing. HD adds
  view-dependent room depth to [eligible window panes](../gallery/rendering/README.md#window-interiors-on-shells)
  on supported devices. Ultra HD adds another furnishing layer. This is a
  costly shader, not real rooms. It works at Far where the builder still
  supplies pane charts, never on a distant skyline silhouette. Tiers also
  control surface grain, anisotropy, the probe and shadow budget.
- **World detail**: Medium is the driving default, including maps launched
  from the editor. It requests a uniform Mid neighbourhood. Select **Far**
  for the lowest geometry cost. Near requests the centre
  page at Near, with Mid neighbours and external owners. The page follows
  the car. Individual providers can still simplify a complex tower. Changing
  this option takes longer: current contacts stay live until the new
  neighbourhood at the same signed coordinates is staged and warmed.
  If admission fails, choose a lower detail or continue the previous drive.
- **Render scale**: Auto adapts to frame pressure. The fixed percentages
  apply to each axis of the bounded 3D viewport, not the HUD. **Far + HD**
  is a useful first step for clearer windows without a geometry reload.

Materials and resolution reuse the existing scene, vehicle, ground, camera
and uploaded geometry. The [city check](../../../tests/browser/drive-graphics.spec.ts)
exercises these changes, switches to focused Near and drives on.

## One launch, one owner

```mermaid
flowchart LR
  Models["Models: vehicle settings"] --> H["One-use selection"]
  Map["Editor: exterior map + focus"] --> H
  H --> G["Games: garage"]
  Home["Home: Games"] --> G
  G --> S["Drive session"]
  S --> W["Vector workers"]
  W --> F["Native instances"]
  F --> D["Visible window"]
  F --> C["Local contact grid"]
  S --> V["Vehicle and crew worker"]
  V --> R["Chassis and seat frames"]
  R --> P["Fixed-step vehicle controller"]
  C --> P
  P --> O["Pose, wheel travel, grip and impact events"]
  O --> B["Babylon view"]
  R --> B
  D --> B
```

- The [registry](registry.ts) holds installed descriptors, not dynamic paths
  supplied by the URL. Adding a game means registering a route and providing
  its own picker and session in the Games entry. It need not understand cars.
  The [handoff](launch.ts) includes no meshes, camera objects or World state.
  Only the new tab stores the selection, and consumes it once. Reloading is
  not restore. The game validates the chosen provider controls independently.
- Keep the editor cold. Even a lazy dependency from the editor to a car or
  character builder breaks [vector isolation](../../../tests/integration/vector/isolation.test.ts).
  Use the same [generation gateway](../generation/gateway.ts) and worker
  path as **New world**. A city is an example, not a driving prerequisite.
- Game code owns the clock, inputs and short-lived state. Providers own
  visual stock, chassis and wheel measurements, seat anchors and breakaway
  policy. A gameplay preset is tuning data, not another mesh builder. No
  vehicle-specific logic belongs in the map planner, Games menu or World
  reducers. The [World boundary](../../../docs/adr/0005-vector-world-foundation.md)
  remains intact: no journal writes, persistent damage or replay claims.

## Motion and contact contracts

Coordinates are metres in a right-handed frame. Local +Z is the nose, +X is
the provider’s right station and +Y is up. Positive yaw turns +Z towards +X. Keep generated page IDs
and asset occurrence IDs stable across local rendering and physics offsets.
A camera transform or the last drawn mesh is never a new pose authority.

Stage a contact lease from admitted foreground instances alongside each
visible candidate. Commit them together, not on first worker response.
Route tops and walks can give a tyre different height and grip from terrain;
water is not a drivable floor. Prefer a clear supported lane, otherwise dry
clear ground. Never assume a city centre or a height of zero. Nearby props
use game-specific proxies such as a tree trunk rather than its canopy. The
distant survey and apron are **visual only**. At a coverage boundary hold
motion instead of extrapolating, falling through or teleporting. Proxy
contacts are not certification of every opening, cave or individual triangle.

The [clock](clock.ts) takes elapsed **seconds**, not milliseconds. Defaults:
120 Hz, at most eight ticks per displayed frame. Reject invalid deltas, drop
excess time and discard outstanding debt if collision coverage is not ready.
Reset on a new session. Keep the physics timestep independent of drawing.
Static projection and uploads belong to staging, not the hot wheel loop.
One isolated Havok V2 chassis consumes its authored wheel stations, traction,
brake and steering input. Ground support and lateral slip are distinct;
changing surface grip should not require a new car model. Apply impact
changes to the struck occurrence, never to the shared template or the map.

The driving rig uses measured wheel radii, station travel and seat frames.
An absolute travel sample drives wheel roll, rack and suspension through
the same vehicle mechanism calibration as Models. Driver hands target the
moving rim or handlebar grips with arm reach limits; available space limits
passenger fitting.
A visual mechanism is not a physics integrator. This sandbox does not prove
traffic, entering or leaving the car, persistence or mobile frame rate.

## Verification

Run `npx vitest run tests/unit/minigame-launch.test.ts` for route validation,
one-shot selection, blocked launches, frame-rate independence and clock
backpressure. The [fleet browser checks](../../../tests/browser/drive-fleet-picker.spec.ts)
exercise selection, steering in a generated field and reset. Also check the rendered game on urban and uneven off-road
terrain. Change the authored seed, positive and negative page coordinates,
vehicle proportions and rendering tier. Check wheel contact, driver hands,
braking, camera changes, unloaded edges, restart and teardown. Measure load
and frame time separately; software WebGL timings do not predict phone FPS.

A production test of the first vertical slice started a real streamed
Metropolis window and a roadless Field, accepted accelerator input and
changed the vehicle transform, and exercised pause, views, reset and exit.

![Actual Games view in Metropolis and a generated Field](driving-preview.jpg)

This is a bounded offline sandbox. There is no traffic AI, durable saved
drive state, pedestrian knockdown or claim that the software browser
preview represents mobile or desktop GPU performance.

## Space flight

Open **Games → Space flight**. Choose [**Observe**](space/broadcast/README.md) for a live broadcast without a player, **Fleet battle** for a seeded two-sided
encounter, or **Free flight** to pick any craft and optionally add one or two
practice ships. [Setup](BattleSetup.tsx) reads only installed roles from the
[pack catalog](../../../asset-packs/star-wars/spacecraft/battle-catalog.ts).
See [rules, graphics, tests and limits](space/README.md). A compatible Models card can send its last applied look to **Space
flight** in a new tab. Setup changes do not alter the source card or create a
saved World. Opening the hangar loads only the selected card and its already
authored preview, never a Babylon scene for each option.

Geometry and material tiers stay separate. An installed seat enables the
**Cockpit** view. A ship with no modeled seat can be flown from the external or
forward camera; an empty shell is not advertised as a furnished bridge. All
scene contacts and effects are session-local and fictional.

Mouse or viewport drag steers. **Hold W** to accelerate, release to coast,
and **hold S or Space** to brake to zero. **Hold Shift** for boost. The HUD
shows its reserve, which refills automatically after release. At true rest,
steering briefly applies gentle forward thrust before the ship can turn.
**A/D** roll slowly; hold **Alt** for faster powered roll with a level camera
and higher reserve drain.
**Z** free look, **V/C** change view and **R** resets. **Esc** releases the
mouse and pauses; Continue can capture it again. Use **F** for the fictional
arcade visual pulse.

[See the actual flight and cockpit captures](space/README.md).

## City sandbox

Open **Games → City sandbox** for the pedestrian version of Test drive.
The generated city uses the same streamed terrain and collider leases.
The default [walk-up district](city/README.md) includes open flats and stairs.
Press **Q** on foot to equip the RPG and **V** or captured left click to fire.
The same setup offers Mixed street, Old town and [Theatre square](city/README.md#theatre-square) as well as Metropolis.
At most three cars are parked within 18 m of the initial road position; other pages
do not spawn traffic. If space is tight the garage uses fewer bays rather
than overlapping obstacles. It starts with Standard materials and adaptive
resolution to keep the initial city view responsive. HD is available in Pause → Graphics.

Use **WASD** or the arrows to walk, **Shift** to run, and mouse look or drag
to aim the camera. **Space** (or **Jump** on touch) jumps once per press.
Hold a direction to land on parked cars or low props; walk off to drop back
to the street. Press **F** near either front door. From the passenger side,
the character walks around a clear end first. Press **F** again or move to
cancel the approach. The driver opens the door and sits before taking control.
While driving **Space** is the handbrake. Stop and press **F** again to leave. If a wall, a neighbouring car or a
drop blocks the door, move the car before exiting. Press **R** to reset
the local group. The standard Test drive and its other vehicle classes
are unchanged.

Stopped cars stay where you leave them, with separate driving state and
visible damage. The one active car uses the existing Havok suspension
and controls; the others act as stationary obstacles, not simulated
traffic. There is no traffic AI, citywide vehicle placement or multiplayer.

[City movement](city/README.md) describes the contact approximation, entry
requirements and regression tests.
