# Standalone operating gate

[Streetscape](../README.md) · [Fence controls and dimensions](../fence/README.md) · [Shared rigid fixture receiver](../../../packages/generation/rigid-fixture/README.md)

[The installation](scenario.ts) links one surveyed run of the existing fence
builder under its own immutable `2.0.0-fence` catalog. This is a separate
`World.Generate` capability, not a change to historical Site placements.
Use `fenceWorldScenario` from `@scenurgy/streetscape-pack/world/scenario`.
The [lightweight form](fields.ts) exposes numeric dimensions and construction dials
independent of any renderer. A full draft may also specify the original
bounded post survey, timber, metal and masonry controls. The leaf defaults
to present; an explicitly gate-less run is not an interactive installation.

`gateAt` selects the bay after measuring the final post list. That occurrence
owns `swing`. Its birth angle remains in the recipe; a target changes only
the live track. A fraction of 0 means −95°, 0.5 means closed, and 1 means
+95°. The three shortcuts are **not** detents. Both directions, partial
positions, stopping and reversing are possible. Fixed hinge barrels and
tabs stay on the pier; the latch, pickets, brace and trim travel around the
surveyed origin. F11 and read-only cold restore recheck the complete request
and actual emitted surfaces in a ±48 m isolated frame.

The [native survey](../construction/assembly.ts) compares a yaw-aligned box
with one tilted into each member's section plane. It chooses the tighter
conservative fit; a diagonal brace should not behave like a solid panel.
Static editions retain their original contact axes. The joint inventory
comes from the analytical slot table and requires no mesh build on input.
Motion leases use the existing fixed-step host; no walking surface, access
rights, inter-bay obstacle sweep, terrain support or actor navigation is
inferred. A host must still authorize operation and check occupancy.

[Public command and Havok probes](../../../tests/integration/world/streetscape-interactions.test.ts)
exercise an irregular rising survey, command retries, a reversed cold fork,
both signed endpoints, all actual sloped contact faces, wrong inventory and
a fixed wall. Reproduce with
`npm exec vitest run tests/integration/world/streetscape-interactions.test.ts tests/integration/assets/fence-gate-mechanisms.test.ts tests/integration/spatial/signed-gated-fence.test.ts`.
