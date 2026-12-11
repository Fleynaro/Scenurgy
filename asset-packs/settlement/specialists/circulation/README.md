# Measured circulation

[Settlement specialists](../README.md) · [Spatial planning](../../../../docs/SPATIAL_LAYOUT_PLAN.md) · [Generation control](../../../../packages/generation/README.md)

[Geometry](geometry.ts) exports the local survey and part contracts. The [survey](survey.ts) samples ground and provides a common datum. [Part providers](parts.ts) expose posed readbacks, measured envelopes and named connection ports. [The installed algorithms](stock.ts) own construction details. A declared port alone cannot prove that a pedestrian can use the assembled connection.

[Join checks](joins.ts) test compatible port pairs against their actual readbacks. [Storey traversal](storey-route.ts) measures an interior change of level. [Span traversal](span-route.ts) checks the dry approaches, support and wet interval on an exterior crossing. A rejected join discards that assignment. Only the coordinator can authorize another assignment and commit through World. These measurements own no journal or persistent renderer resources.

Run `npx vitest run tests/integration/settlement/construction-parts.test.ts` to exercise independent realizations, joined contact checks and failed support on different surveys. These geometry checks alone do not establish production eligibility for a catalog or compatibility with an arbitrary saved edition.
