# Rail freight stock

[Train builder](../README.md) · [Controls](controls.ts) · [Vehicle requirements](../../AGENTS.md)

This module owns freight stock parameters, conditional inspector visibility and component type declarations. The formation planner owns car dimensions, rail contact frames and ordering. A control applies when any car fulfils its stock and equipment predicates. No editor value can inject geometry or an unregistered symbol. To verify the shared admission grid, run `npx vitest run tests/unit/rail-controls.test.ts` from the repository root.
