# Vector World working rules

Follow the parent [asset pack rules](../AGENTS.md) and the [reviewed Vector World plan](../../docs/VECTOR_WORLD_GENERATION_PLAN.md). Vector maps are the sole world generation input. Reuse pure contracts and native geometry construction leaves; the generator is independent of durable World publication. Preserve explicit vector geometry and controls. Automatic choices must depend on seed, context, and measured fit, never on a preset name, sample seed, or fixture coordinate. Verify materially different maps and conflicts through the public entry.

Keep actual Babylon visual evidence and independent PBR/LOD controls. Follow the [no baked illumination gate](../AGENTS.md#6-visual-realism-and-efficient-pbr) and [shared context and material quality](../AGENTS.md#7-reusable-context-scenes-and-material-quality) across all native previews. Report accepted and denied input, contact/seam evidence, and bounded transfer/work counts separately from appearance. Update the README and exact tested gates as slices become available.

## Shared material quality, destruction and interactions

- Follow the [shared Babylon material quality contract](../AGENTS.md#7-reusable-context-scenes-and-material-quality): Eco, Standard, HD and Ultra HD are independently selectable from geometry LOD. Use meaningful, composable material features at each supported tier; document capability fallbacks and verify real close-up quality. Never bake scene light into assets.
- Apply the [shared fracture policy by construction and substance](../AGENTS.md#8-continuous-solid-fracture-and-object-specific-section-materials) to applicable parts: continuous solid stock, intentional interior voids, glass, thin partitions, protected Levels boundaries, and support-aware detachment. Builders declare evidence and section stock; the shared runtime resolves damage. Document unsupported/nonvisual cases rather than advertising unsupported tiers or damage.
- Apply the [shared live interaction standard](../AGENTS.md#9-runtime-interactions-and-simulation-controls) to meaningful mechanisms and effects. Publish independently addressable runtime controls only for actual installed capabilities; do not confuse visual settings, generation parameters or a proxy with a simulation.

## Device budgets and geometry quality

- Apply the [shared geometry-quality standard](../AGENTS.md#10-device-budgets-and-geometry-quality). Account for affordable mobile geometry and optional authored close-up detail independently of distance LOD and material quality.

## Game-facing control checklist

- Follow the [game-facing audit and linked motion standard](../AGENTS.md#91-game-facing-inventory-and-linked-motion). Separate admitted World events and player/controller state from procedural requests. Carry actual child links, capabilities and ports through instancing; never add an action merely because there is a recipe knob. Verify installed live behavior and distinguish it from recipe parameters.

## Plausible variety and large sites

- Treat a compound as a site with child builders, not a wider single-building recipe.
  Keep power stations and refineries separate in programme, placement and controls.
  Prefer existing building, infrastructure and asset-owned effects modules.
- Generate only what can belong there: land use, scale of settlement, physical fit,
  terrain, road access, adjacent uses and era all matter. Use a deterministic seed
  only among eligible options; do not force one of each feature into every city.
  A small town should not automatically acquire a refinery. An explicitly drawn
  suitable industrial site is distinct from a random city embellishment.
- Locale may influence stock, finishes and layouts. Do not fork the shared planner
  or infer that a particular industry exists just because a country's style is set.
- In reviews use more than one seed, include a negative small-settlement test, vary
  site sizes, check both top-down and street-level views, and account for streamed
  geometry and effects separately.
