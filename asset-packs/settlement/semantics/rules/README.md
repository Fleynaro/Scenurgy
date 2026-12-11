# Settlement rules by responsibility

[Settlement semantics](../README.md) · [Rule SDK](../../../../packages/rule-sdk/README.md) · [Goal-driven composition](../../../../docs/GOAL_DRIVEN_GENERATION_PLAN.md)

- [Site service](site-service.rules.ts) derives a bounded supplier role per requested interface. Active consumers can share a compatible named supplier subject to assignment direction, contact and capacity.
- [Area access](area-access.rules.ts) turns connection demand into a served area and its assigned passage. [Passage checks](passage.rules.ts) require support for every passage and water-crossing capability when the survey observes water.
- [Building frontage](building-frontage.rules.ts) binds the exact assigned parcel and entrance. The host supplies the eligible settings and external type declarations.

Every declaration emits data through the public SDK. The solver owns role identities, evidence and work limits. A missing physical observation cannot be synthesized from a rule or a nearby object's presence. The [site](../site.ts) and [access](../access.ts) registrations preserve published symbol order and compatibility pins. The unbound frontage export gains scope only when installed.

Run `npx vitest run tests/integration/generation/site-composition.test.ts tests/integration/settlement/access-policy.test.ts tests/integration/settlement/building-frontage-policy.test.ts` to exercise substitutions, independent guards, assignments and negative controls.
