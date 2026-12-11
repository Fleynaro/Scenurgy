# Joined river crossing

[Browser client](../README.md) · [T08 Stage 1](../../../docs/STAGE_1_WORLD_GENERATOR_PLAN.md#9-implementation-order)

The default [installed dispatcher](../composition/installed.ts) returns `Unsupported` for this historical catalog. The [compatibility test](../../../tests/integration/crossing/crossing-generation.test.ts) supplies its exact catalog and coordinator explicitly. Ordinary goal-driven passage requests use [access-provider discovery](../composition/README.md#demand-led-access).

The [reference design](design.ts) pins a 28 m bridge over the same bounded passive reach
used by the terrace. The [survey](site.ts) ([site proof and limits](site-proof.md)) reads the actual indexed ground and wetted reach
and materializes two flat street surfaces supported at both dry landings. The [settlement
pack](../../../asset-packs/settlement/README.md) supplies the real bridge deck, barriers and
bearing geometry. The [route verifier](route.ts) ([proof and limits](route-proof.md)) measures the complete swept strip in the
actual render and contact meshes, including both grade-level joins and actual water clearance.
This is a static passage witness, not geotechnical engineering or a moving vehicle controller.

[The assembly](generation.ts) installs five roles: terrain, river, bridge and two compatible
street variables. Local role names do not select a bank. The directed hard joins and the
other registered operations choose the authorized offers through LogicalSession. The same
[composition host](../composition/README.md) and World transaction used by the hall
check the evidence, publish one compound or nothing, and recover transient geometry from
the existing durable catalog and witness. Stronger measurements outside the certified
envelope stay unknown instead of pruning other hypothetical bridges.

[Tests](../../../tests/integration/crossing/crossing-generation.test.ts) exercise real JSON dispatch,
hard constraints, old hall catalog compatibility and injected advisory error.
[Native clearance tests](../../../tests/integration/crossing/crossing-native.test.ts) sweep actual
collision geometry from both banks. [Playwright](../../../tests/browser/crossing-review.spec.ts)
captures meshes read back from a live Babylon scene. The case is
not the complete T08 river-town, junction network, building placement or bridge closure
during streaming/runtime.
