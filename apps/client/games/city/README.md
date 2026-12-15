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
[On-foot movement](street-gait.ts) blends the calibrated walk and run on a
single phase. The clock advances by **accepted** travel or by the step arc of a
pivot, whichever is greater. At a sharp reversal the actor changes support
before leaving in the new direction instead of sliding backwards at top speed.
The [contact pass](../../../../asset-packs/animations/kinematics/footwork.ts)
samples both feet once per accepted tick in absolute coordinates. It changes
the local skinning palette only. [Collision and elevation](walk.ts) stay
authoritative; door approaches use their own path. Idle, boarding, waiting for
a chunk, and a jump release old anchors. No frame counter or Shift reset.

Reproduce with `npx vitest run tests/integration/assets/stride-transfer.test.ts`
and `npx vite-node tools/motion-calibration/transfer.ts`. The latter compares
both policies on the same actual pedestrian at 120 Hz; the motion is not
warped to the reference. The test covers level ground, not foot adaptation on
slopes; no new independent terrain query is made for a shoe.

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
