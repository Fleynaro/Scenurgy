# Design-level end-to-end tests

[Documentation index](../README.md) · [Testing plan](../TESTING_PLAN.md) · [Stage 1 verification](../STAGE_1_WORLD_GENERATOR_PLAN.md#8-verification-fixtures-and-oracles)

These Markdown cases are architectural thought experiments, not executable tests or passing runtime evidence. They exercise the entire path from director intent and catalog discovery to semantic resolution, actual geometry, World commitment, streaming, runtime action and recovery.

- [E2E-001 — River city courier](E2E_001_RIVER_CITY_COURIER.md): route/bridge/parcel constraints, identity, deferred generation, action barriers, failure and recovery.

Implement executable cases in the shared Vitest/Playwright harness when the corresponding milestones land. Keep the original counterexample, map assertions to existing gates, record deterministic inputs and independent oracles, and report actual execution separately in the [issue register](../PROJECT_ISSUES.md). The [ten Stage 1 presets](../STAGE_1_WORLD_GENERATOR_PLAN.md#generation-entry-and-ten-release-presets) complement these cases; do not replace negative or later-runtime tests.
The [generalization protocol](GENERATION_GENERALIZATION.md) also has a [runtime matrix](../../tests/integration/generation/site-composition.test.ts). Its measurements cover the current bounded survey only.

The [Standard provider inventory](STANDARD_PACK_COVERAGE.md) separates actual ordinary World coverage from installed choices and records a blocked physical outdoor approach.
