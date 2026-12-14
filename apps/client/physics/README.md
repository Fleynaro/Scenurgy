# Native physics adapters

[Parent overview](../README.md)

Owns Babylon/Havok contact activation, solid ray and segment tests, and capsule sweeps. Native queries are bounded to their authorized collision snapshot; semantic facts and surfaces do not silently become physical contact.

**Entry point:** [primitive-physics.ts](primitive-physics.ts). Integration tests cover primitive lifecycle, capsule scope, and native traversal for representative scenes.

[Grounded traversal](traversal/README.md) composes the real scoped floor ray and capsule sweep into a bounded atomic input step, with explicit reset, revalidation and teardown. It needs independently active, certified collision; rendering a surface alone does not make it walkable.

[Static indexed contacts](static-contacts/README.md) installs a bounded set of separately pinned static collision resources. It takes an explicit host coverage certificate and never derives one from render bounds.

[Native scene activation](native-scene.ts) loads the same pinned WASM backend for terrain and static contacts. Its time-limited install releases a late plugin and checks the owning scene lifetime before enabling physics.

[Paired static queries](static-banks.ts) can isolate a private candidate
beside the previous bodies in one V2 scene. Membership is on separately
cooked leaves, not a container sharing a child. Only an issued owner lookup
can select a bank. The host verifies the entire scene inventory, lifetime
and masks; a request field or cloned lookup cannot filter a ray, an initial
overlap or a sweep. This does not broaden the host's certified volume.
See the [signed staging checks](../../../tests/integration/spatial/road-banks.test.ts).

For a paired window, verify each candidate translation and rotation at
registration through the backend's own synchronization into a disposable
sentinel. A JS transform or bounds lookup is not a native pose readback.
The original bank can still serve its queries during controlled partial
registration. Only the complete new inventory can qualify for use.
See [signed carry faults](../../../tests/integration/spatial/road-handoff.test.ts).

[Mechanism contacts](mechanism-contacts.ts) consumes an installed asset's checked
part/collider descriptors and exact SDK mechanism poses, including at cold
activation. It leases only the named moving solid boxes and composes their
child hierarchy and mechanism delta in the original placement frame. The host
must exclude the returned collider IDs from static activation and certify the
bounded local coverage separately; this adapter must not be inserted silently
into a paired static bank whose inventory does not include those bodies.

Per fixed tick: queue the changed poses via `update`, step the one owning
native scene, then call `finishStep` before querying or publishing that tick.
Havok targets drive velocity during the step. The finish settles just the
bodies touched this step and verifies native pose readback; it retires its
lease if the native target was not reached. That failure invalidates the host's
coverage, not just its render frame. Stationary bodies need no writes.
Moving non-box or affine-scaled colliders and overlapping independent moving
hierarchies are explicitly unsupported. Navigation/optics, actor-clearance or
anti-crush policy, and automatic installation in an existing scene are separate;
nothing in World journal replay steps or allocates Havok.
