# wardrobe asset pack — builder requirements

Inherits [repository AGENTS.md](../../AGENTS.md) and [all shared asset acceptance gates](../AGENTS.md).

**Materials and lighting:** Follow the [shared realism and no-baked-lighting gate](../AGENTS.md#6-visual-realism-and-efficient-pbr). Do not bake scene lights, shadows or reflections into material maps or vertex colours; submit renderer-lit visual evidence and measured LOD costs.
- For realistic previews and README frames, apply the [shared context and HD rules](../AGENTS.md#7-reusable-context-scenes-and-material-quality).

## Composable parameter and builder documentation gate

Follow the [shared variation and screenshot requirements](../AGENTS.md#4-maximum-composable-variation-and-reproducible-examples). Expose independent low-level controls; whole-object styles are editable parameter presets, never opaque style enums. Document each builder's parameters in its own README (or link its canonical reference) and embed genuine generated screenshots. The shared gate applies even where historical recipes must remain unchanged.

## Destructible stock and section materials

Apply the mandatory [solid-fracture and object-specific section-material contract](../AGENTS.md#8-continuous-solid-fracture-and-object-specific-section-materials) to every applicable builder here. A new cut through solid stock may not expose an empty shell; the cut material is authored for that object, not copied from another.

## Shared material quality, destruction and interactions

- Follow the [shared Babylon material quality contract](../AGENTS.md#7-reusable-context-scenes-and-material-quality): Eco, Standard, HD and Ultra HD are independently selectable from geometry LOD. Use meaningful, composable material features at each supported tier; document capability fallbacks and verify real close-up quality. Never bake scene light into assets.
- Apply the [shared fracture policy by construction and substance](../AGENTS.md#8-continuous-solid-fracture-and-object-specific-section-materials) to applicable parts: continuous solid stock, intentional interior voids, glass, thin partitions, protected Levels boundaries, and support-aware detachment. Builders declare evidence and section stock; the shared runtime resolves damage. Document unsupported/nonvisual cases rather than advertising unsupported tiers or damage.
- Apply the [shared live interaction standard](../AGENTS.md#9-runtime-interactions-and-simulation-controls) to meaningful mechanisms and effects. Publish independently addressable runtime controls only for actual installed capabilities; do not confuse visual settings, generation parameters or a proxy with a simulation.

## Device budgets and geometry quality

- Apply the [shared geometry-quality standard](../AGENTS.md#10-device-budgets-and-geometry-quality). Account for affordable mobile geometry and optional authored close-up detail independently of distance LOD and material quality.

## Game-facing control checklist

- Follow the [game-facing audit and linked motion standard](../AGENTS.md#91-game-facing-inventory-and-linked-motion). Expose equipment, fastening and attachment sockets only when backed by actual state and fitting semantics. Dressing and player authorization belong to the actor/item host, not material or appearance knobs. Verify installed live behavior and distinguish it from recipe parameters.
