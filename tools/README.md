# Engineering tools

[Root](../README.md) · [Documentation policy](../AGENTS.md)

[Documentation check](check-docs.mjs) verifies maintained workspace directory READMEs and local file links. Run npm run test:docs. Anchor resolution, repository-wide documentation, schema examples and substance review are still pending GP05 requirements; this check does not certify them.

[Replay CLI](reproduce.mjs): npm run test:reproduce -- --report PATH recomputes the echo oracle for exact recorded input/observation using the same TypeScript test. A captured failing observation produces a nonzero exit code. Full browser and generation schedule reproduction remains pending.
