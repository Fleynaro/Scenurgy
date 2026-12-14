# Scenurgy design documentation

**Fundamental director freedom requirement (MANDATORY): The director may specify any characteristics of the future world at any level of abstraction, from global distributions to precise details of individual objects. Everything left unspecified is chosen autonomously by the engine within the given context, rules and constraints.**

This governing principle applies to every plan. See [the engine requirements](IMPLEMENTATION_PLAN.md#0-fundamental-architectural-requirement--universality-flexibility-and-simplicity), [goal-driven acceptance](GOAL_DRIVEN_GENERATION_PLAN.md#acceptance-gates) and [Stage 1](STAGE_1_WORLD_GENERATOR_PLAN.md#1-release-contract).

[Repository root](../README.md) · [Contributor requirements](../AGENTS.md)

This directory owns the planned architecture, first implementation sequence, design decisions and verification specifications. It is not an API reference for implemented code. The engine plan governs cross-cutting invariants; the Stage 1 plan defines the first release's dependency order and acceptance, and subsystem documents refine contracts without silently overriding governing decisions.

| Area | Document and responsibility |
| --- | --- |
| Architecture | [Engine plan](IMPLEMENTATION_PLAN.md): goals, world authority, runtime, persistence, milestones and engineering standards. |
| First release | [Stage 1 task order](STAGE_1_WORLD_GENERATOR_PLAN.md#9-implementation-order), [pre-T05 checks](STAGE_1_WORLD_GENERATOR_PLAN.md#before-integrating-the-first-builders), [commitment groups](STAGE_1_WORLD_GENERATOR_PLAN.md#commitment-groups), [mobile traversal](STAGE_1_WORLD_GENERATOR_PLAN.md#entry-and-traversal-timing), [director request](STAGE_1_WORLD_GENERATOR_PLAN.md#3-director-contract), [joined window fixture](STAGE_1_WORLD_GENERATOR_PLAN.md#cross-system-window-fixture) and [independent pack test](STAGE_1_WORLD_GENERATOR_PLAN.md#independent-pack-installation-test) guide implementation and release acceptance. |
| Semantics | [Goal-driven generation](GOAL_DRIVEN_GENERATION_PLAN.md), [Stage 1 migration evidence](GOAL_DRIVEN_MIGRATION.md), [semantic layer](SEMANTIC_LAYER_PLAN.md), [catalog](SEMANTIC_CATALOG_PLAN.md): goal resolution, typed requirements, rules, evidence and discoverable vocabulary. [Composition decision and layer map](adr/0003-demand-led-composition.md) shows how grounded obligations reach actual geometry without named-scene dispatch. |
| Assets and geometry | [Builder architecture](BUILDER_ARCHITECTURE_PLAN.md), [spatial layout](SPATIAL_LAYOUT_PLAN.md), [materials](MATERIALS_PLAN.md): provider contracts, spatial witnesses, part-specific PBR and design cohesion. |
| World and behavior | [World/ECS](WORLD_ENTITY_ECS_PLAN.md), [physics](PHYSICS_PLAN.md), [destruction](DESTRUCTION_PLAN.md), [semantic vision](SEMANTIC_VISION_PLAN.md): identity, capabilities and runtime boundaries. |
| Presentation and quality | [GUI](GUI_PLAN.md), [testing](TESTING_PLAN.md): player/Studio UX, fixture harness, independent oracles, visual review and resource budgets. |
| Risks and counterexamples | [Project issues](PROJECT_ISSUES.md), [semantic stress tests](SEMANTIC_LAYER_STRESS_TESTS.md), [narrative stress tests](NARRATIVE_DIRECTOR_STRESS_TESTS.md): status, proposed repairs and regression specifications. |
| Supporting directories | [Architecture decisions](adr/README.md), [design E2E cases](tests/README.md), [visual references](images/README.md). |

Implementation progress and actual test evidence: [Stage 1 implementation status](STAGE_1_IMPLEMENTATION_STATUS.md). The [full release checklist](STAGE_1_RELEASE_CHECKLIST.md) records what remains and the evidence needed. The [Models asset fracture checks](asset-fracture/README.md) record the separate local Flight capability and its current boundaries.

Read the relevant contracts and issue register before changes. Update local references and related plans together. New implementation evidence must be recorded with exact fixture, seed, versions and test results; design-only documents do not prove runtime behavior.
