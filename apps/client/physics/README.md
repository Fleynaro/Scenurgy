# Native physics adapters

[Parent overview](../README.md)

Owns Babylon/Havok contact activation, solid ray and segment tests, and capsule sweeps. Native queries are bounded to their authorized collision snapshot; semantic facts and surfaces do not silently become physical contact.

**Entry point:** [primitive-physics.ts](primitive-physics.ts). Integration tests cover primitive lifecycle, capsule scope, and native traversal for representative scenes.
