# Native physics adapters

[Parent overview](../README.md)

Owns Babylon/Havok contact activation, solid ray and segment tests, and capsule sweeps. Native queries are bounded to their authorized collision snapshot; semantic facts and surfaces do not silently become physical contact.

**Entry point:** [primitive-physics.ts](primitive-physics.ts). Integration tests cover primitive lifecycle, capsule scope, and native traversal for representative scenes.

[Grounded traversal](traversal/README.md) composes the real scoped floor ray and capsule sweep into a bounded atomic input step, with explicit reset, revalidation and teardown. It needs independently active, certified collision; rendering a surface alone does not make it walkable.

[Static indexed contacts](static-contacts/README.md) installs a bounded set of separately pinned static collision resources. It takes an explicit host coverage certificate and never derives one from render bounds.

[Native scene activation](native-scene.ts) loads the same pinned WASM backend for terrain and static contacts. Its time-limited install releases a late plugin and checks the owning scene lifetime before enabling physics.
