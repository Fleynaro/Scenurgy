# Atmosphere

[Asset packs](../README.md) · [Asset SDK](../../packages/asset-sdk/README.md) · [Materials](../../docs/MATERIALS_PLAN.md) · [Project rules](AGENTS.md)

The [trusted entry](index.ts) provides a deterministic observer-relative [solar, lunar and extinction field](sky/README.md). A consumer resolves an immutable profile once, then seeks by elapsed seconds. This pack imports no Babylon objects, clocks, renderer, host, private solver or mutable World service.

```ts
import { daylight } from "@scenurgy/atmosphere-pack";
const field = daylight.prepare({ hour: 5.5, daySeconds: 1200, latitude: -32, visibility: 600 });
const lighting = field.sample(50); // 06:30 local solar time
```

An environment field projects conditions; it neither places an object nor supplies authoritative weather to a semantic rule. It is deliberately **not** a candidate for a geometry operation or a forged sky collider. Installation consists of the public versioned SDK provider exported by this workspace. A replacement may implement the same projection contract without modifying any semantic solver, catalog pin, saved layout or scene-specific recipe.

[Optical transport checks](../../tests/unit/atmosphere.test.ts) exercise poles, off-Earth declinations, horizon transitions, negative inputs, independent phase geometry, sparse controls and seek invariance. Run `npx vitest run tests/unit/atmosphere.test.ts`. The tested field alone is not evidence of a rendered image, observed weather or mobile throughput.

The [optical canopy](canopy/README.md) carries this field into a single render draw with three measured mesh and shader quality tiers. Its [client adapter](../../apps/client/rendering/atmosphere/README.md) owns all Babylon objects; the field and canopy builders do not depend on a live viewer.
