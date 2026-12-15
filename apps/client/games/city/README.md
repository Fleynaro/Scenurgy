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
