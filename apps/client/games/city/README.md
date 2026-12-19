# City sandbox

[Games](../README.md) owns launch, keyboard focus, pause and the fixed 120 Hz
drive clock. [Runtime](runtime.ts) handles movement and the hand-off between
the walking [avatar](avatar.ts) and one mounted driver. The [garage](garage.ts)
places at most three cars at spawn. They do not respawn on a page change.

- **F** at either front door selects the closest car by its actual hinge
  and latch. On the passenger side, the player first [walks around](door.ts)
  the nearer clear end, then starts the normal [boarding clip](boarding.ts)
  at the driver's side. Movement, jumping or pressing **F** again cancels the
  approach. Blocked routes, a roof or midair cannot start the transfer.
  The on-foot camera sees every parked car. Only a driver ignores their own
  chassis in the chase-camera sweep.
  **F** exits at low speed when the driver's side is safe. **E** also works.
- **Space** on foot, or **Jump** on touch, gives one jump per press. **Space**
  remains the handbrake in a vehicle. Blur, reset, pause and the switch
  between driver and pedestrian clear pending keyboard edges.
- [Walking](walk.ts) sweeps the body against local oriented blockers, carrying
  an independent underlying street height for layered roads. Gravity runs
  even while pushing against a solid. Takeoff speed is 8 m/s with a downward
  acceleration of 16 m/s². The body clears a standard car, not a tall wall.
  The legs follow measured clearance rather than a predetermined clip length.
- Standing on a low prop or car uses the top of its collision stock. The
  [automobile provider](../../../../asset-packs/vehicles/automobiles/running-gear.ts)
  supplies a lower deck, stepped glasshouse and roof at build time.
  Contacts use parked yaw and level slabs, not exact curved trim or
  damage-deformed surfaces. A vehicle without walking datums falls back
  to its single body proxy. The separate traffic collider is unchanged.
  All contact queries use the committed [drive ground](../drive/ground.ts)
  plus local cars. No scene picking, triangle scan or additional physics world.

Reproduce with `npx vitest run tests/unit/city-*.test.ts` and
`npx playwright test tests/browser/city-sandbox.spec.ts`. The latter checks
sky look, a jump to the roof, the on-foot reset, walking and running, the
actual F interaction, handbraking and return to walking in one session.

## Walking, sprinting and jumping

Holding or releasing Shift eases the commanded speed over 460 or 390 ms.
The calibrated walk and run still share one phase, advanced only by actual
distance moved. No fixed frame counter or reset at the change of speed.

Jumping has a short preparation, a velocity- and clearance-driven tuck,
then contact absorption and recovery. Crouch/arm swing are fitted to the
[CMU Graphics Lab Motion Capture Database](https://mocap.cs.cmu.edu/) via a
[pinned kinematic analysis](https://github.com/htlin222/walk-cycle-animation/blob/905d9f5acc7dc7c29f9e77995a2dba1039feb92e/analysis/data/jump_cmu.json)
of seven vertical and thirteen standing broad jumps. Those averages showed
about 83–93° of preparatory knee flexion, 72–77° during landing absorption,
and roughly 150 ms to absorb landing. These are inferred timing and joint angles,
not measured forces or a running-jump reference. The 110 ms preparation
is deliberately shortened for responsive keyboard play; the 150 ms absorption
and 255 ms recovery retain the timing cues. No capture frames are included.

The data used in this project was obtained from mocap.cs.cmu.edu.
The database was created with funding from NSF EIA-0196217.
The solver still provides the original arcade jump trajectory so the character
can reach a car roof. The contact event can occur early on a car, not at a
fixed fraction of an imported clip.

## Starting neighbourhood

[City setup](../CitySetup.tsx) offers the original Metropolis and an editable
[walk-up district](district.ts). The latter uses a graded urban polygon, a
5 m street and opposite authored pins. The district is the default, with the
same garage, spawn search and rolling neighbourhood as Metropolis. Only
explicit interior buildings have surveyed room contacts. Crossing the street
from the parked group leads to two open entrances. Reproduce the actual
street-to-landing walk at all mesh tiers with
`npx vitest run tests/integration/vector/city-district.test.ts`.

### Mixed street

Select **Mixed street** for six occupied pins on the same road. Shops and
their upper flats face an office lobby. A timber house faces a masonry walk-up
to the south, and a workshop faces apartments to the north. The ordinary
[world document](district.ts) runs through the same page workers. The
[street test](../../../../tests/integration/vector/city-district.test.ts) walks
in from grade on every lot, charging the entire start page including metadata
at 12,103,136 / 9,475,650 / 7,188,414 bytes across the three distance tiers.
These are packet sizes, independent of GPU or worker peak memory.

![Aim at the office](mixed-sight.png)
![Office span release](mixed-impact.png)

The [browser test](../../../../tests/browser/city-rpg.spec.ts) selects this
street, equips and fires at the centre of the default view. It checks the
actual occurrence receiving damage. Capture at 920 by 566 with the same
software Chromium settings as the walk-up replay below.

### Old town

Select **Old town** for the merchant row, institute, church, two-storey
timber house and five garages. The same [street test](../../../../tests/integration/vector/city-district.test.ts)
checks the approaches and walking surfaces including the raised aisle.
The three packets measure 16,273,486 / 8,604,146 / 5,433,020 bytes. The Near
page has little room for extra stock under the 16 MiB admission limit.
Reproduce the following view with the [browser test](../../../../tests/browser/city-rpg.spec.ts)
filtered by `-g "old town"`, at the Mixed street viewport above.

![Merchant row after the RPG impact](old-town-impact.png)

### Theatre square

The [editable district](district.ts) reserves three modern commercial plots.
The theatre and bowed shopping arcade face a hotel with an eight-storey
twisted shaft over its retail podium. Enter the theatre from the broad steps.
The passage to the stage is straight ahead. Cross the road for the hotel
stair, or follow the street towards the arcade's curved windows.

The [grade replay](../../../../tests/integration/vector/city-district.test.ts)
uses the three different native portal positions. Near/Mid/Far page costs
are 9,991,394 / 6,448,828 / 4,850,780 bytes on the fixed map. To reproduce the
[launcher view](square-sight.png), run the [browser replay](../../../../tests/browser/city-rpg.spec.ts)
with `-g "theatre square"` at 920 by 566. The shot must publish a remnant
on the theatre occurrence. A hit counter does not verify each curved trim surface.

![Theatre portico from the starting group](square-sight.png)

### Projectile contact

[Projectile integration](projectile.ts) advances one rocket on the same fixed
clock as pedestrians. World metres remain independent of GPU origin changes.
A swept three-axis slab query finds thin glazing even when neither endpoint
lies inside it. Inverse placement maps the closest hit to builder space.
The grade endpoint is a short-step approximation. Unsupported proxies stop
the shot without authorizing structural cuts. See
[the rotation and boundary tests](../../../../tests/unit/city-projectile.test.ts).

### RPG

Use **Q** or **RPG** on foot. The sight switches to eye height and hides
the local avatar. Use **V**, captured left click or **Fire**. Dragging to
aim on touch never launches a shot. The white sight turns amber until the
single flight, 1.15 s reload and worker transaction have cleared. Walking
and driving share one simulation clock. Boarding holsters the launcher.
Avatar reset clears input and pending flight, while leaving committed holes
in the session. Leaving the game releases the history.

[Launcher](launcher.ts) reads the last presented camera ray. [Presentation](launcher-view.ts)
owns a camera-local model, reusable flash and a fixed ring of 44 instanced
chips with gravity and damped bounces. Chips use the surface height sampled
at emission and do not obstruct actors. Each admitted strike reuses the
[generation pool](../../generation/gateway.ts) and the [lease transaction](../drive/stream.ts).
The worker pool stays warm on an initial interior window. Only actual surveyed
members accept damage. Cars, soil and unsurveyed exteriors stop rockets.
The HUD canvas exposes `data-building-hits`, `data-broken-panes` and
`data-breach-ms` for the latest publication. The matching `data-breach-stages`
JSON records the worker round trip, contact staging, graphics staging and
synchronous publication in milliseconds. Contacts and graphics both start
after the worker result, so their times overlap. Upload work is the CPU
portion of the graphics interval, with the slice count recorded separately. One worker or slow GPU readiness
can delay the visible hole past the immediate flash.

Run [the browser replay](../../../../tests/browser/city-rpg.spec.ts) with
`npx playwright test city-rpg.spec.ts --project chromium-reference` on a
prepared build. It uses the default district, daylight and initial camera,
keeps both shots on the same line and attaches sight and breach images.

Inspected 920 x 566 Chromium software captures on district seed 476, default
Mid, Standard, 15:00, from the parked group at heading 2 radians. Compare
[before](sight.png) and [after two hits](breach.png). Adaptive resolution and
debris timing can vary with GPU throughput.

### Losing floor support

The [walker](walk.ts) keeps a structural marker while supported by a surveyed
building deck. It resamples those soles even on an idle tick. A confirmed
drop starts the existing vertical sweep, using the next reachable floor as
the lower limit. Horizontal movement can cross a real cut with a known
lower surface. A missing page, water or an ordinary unsurveyed cliff still
blocks movement. See [the synthetic edge cases](../../../../tests/unit/city-walk.test.ts)
and [the full slab replay](../../../../tests/integration/vector/building-walk.test.ts).

### Collapsing bays

On publication the [motion ring](collapse.ts) receives up to 48 of the largest
worker-clipped solids. It maps each original centre and yaw to the signed
parcel. Each starts at its source, with an increasing release delay up the
stack. Integrate gravity on the fixed clock and project all three rotated
axes onto Y when resolving damped impacts on the sampled lower floor.
The shared presentation uses one exposed aggregate stock, even for detached
finish boards. There are no mutual rubble contacts or dynamic gameplay
obstructions. The ring shrinks retired pieces during the seventh second.
Permanent openings stay with the lease regardless of presentation capacity.
The [native replay](../../../../tests/integration/vector/building-walk.test.ts)
checks falling distances, rebasing, repeated admissions and expiry. The browser
replay also slews to an adjacent pier for a third hit.

[Third shot during release](collapse.png) uses the same fixed scene with a 0.215 radian turn toward the next pier.

The [projectile](projectile.ts) requests additional sheet candidates from the
[drive grid](../drive/README.md) and compares their two-sided triangle hit times
with the solid and ground hits. A ray through the empty corner of an inclined
glass panel must miss, even when it crosses the panel bounds.

### Severed uprights

The [fixed step](collapse.ts) gives a long detached post a rotational impulse.
On first contact, gravity accelerates it about the foot using the inertia of a
uniform rod. The presentation stops at horizontal and retires with the other
temporary rubble. This does not model rubble collisions or change the ground.
The [game test](../../../../tests/browser/city-rpg.spec.ts) waits for both
the worker publication and the actual landing transition. The [walking test](../../../../tests/integration/vector/building-walk.test.ts)
also verifies the neighbouring pillar, a small glancing hit and a clear passage
after a low shot through the plinth.

![The front column after toppling on the steps](square-impact.png)
