# Industrial buildings

[Buildings](../README.md) · [Builder requirements](../AGENTS.md) · [Asset SDK](../../../packages/asset-sdk/README.md)

[Parameters](parameters.ts) admits sparse scalar assignments and produces the immutable controls used by the worker and the model editor. Styles are independent weights. A purpose supplies defaults to specialists without identifying a particular drawing. Furniture, vehicles and movable production equipment belong to other providers.

[Hall planning](plan.ts) constructs a compound of convex upright halls in right-handed site metres. The front is +Z, the service yard is behind the longest hall, and +Y is up. Width and depth refer to the inside of a primary hall. Circular sections use the larger requested dimension. A secondary wing can change width, depth and floor count. Each ring retains a centred loading facet and side transfer facets. Every specialist receives the same support lines. The largest centred rectangle of the same aspect is measured from edge half-spaces, protecting a continuous service core independently of the corner treatment.

Use `npx vitest run tests/unit/industrial-plan.test.ts` for independent admission, edge-containment, level and separation probes. See the [facade and loading notes](facade.md) for aperture fitting and level-of-detail rules.
