# Two-bank crossing integration tests

[Integration suite map](../README.md)

The [historical bridge and hall regression](crossing-generation.test.ts) first checks that the default dispatcher refuses both catalog locks. It then supplies exact compatibility links and exercises World.Generate, ground and water readback, and retained witness identity. Native capsule sweeps independently test both banks. Variants falsify seams and supports.

The [access lifecycle tests](access-lifecycle.test.ts) use the normal installed access catalog on the same water crossing. They check the hard-goal budget and removal of either endpoint after publication. Recovered history retains the original commitment while current geometry requires two live endpoints.

**Representative test:** [crossing-generation.test.ts](crossing-generation.test.ts). Run the group from the repository root with `npm exec vitest run tests/integration/crossing`.
