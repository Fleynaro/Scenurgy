# Scenurgy

Scenurgy is a proposed high-level, browser-first TypeScript/Babylon.js engine for procedural worlds and director-driven interactive cinematics. The repository currently contains design documents and thought experiments, not a running engine. The intended first release is a reproducible world generator with a player viewer and separate Studio.

Start with [the governing engine plan](docs/IMPLEMENTATION_PLAN.md), [Stage 1 implementation handoff](docs/STAGE_1_WORLD_GENERATOR_PLAN.md) and [AGENTS.md](AGENTS.md). The [documentation index](docs/README.md) explains subsystem ownership and links to detailed plans, tests and decisions. [Project issues](docs/PROJECT_ISSUES.md) distinguish proposed designs from verified behavior.

## Development and documentation

The workspace, build and test commands are planned in [Stage 1 §9](docs/STAGE_1_WORLD_GENERATOR_PLAN.md#9-implementation-order). They do not exist yet. Follow the [documentation standard](docs/IMPLEMENTATION_PLAN.md#fundamental-requirement--comprehensive-english-documentation-and-explainable-code) when creating source directories, builders and tests; update this index as actual workspace modules appear.