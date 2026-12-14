# Routes — builder requirements

Inherits [repository AGENTS.md](../../AGENTS.md), [builder acceptance](../AGENTS.md) and [pack organization](../ORGANIZATION.md).

Keep one shared path and endpoint frame for vehicle, pedestrian and rail builders. Distinguish rendered surface, solid support and declared connection; use independent measured tests and explicit adapters for incompatible geometry. Mixed-purpose or grade-separated crossings do not imply a valid connection. State unsupported arrangements and protect old provider identities.

Each builder documents physical and visual parameters and real renders. Compose independent low-level parts, set materials by region, and keep style presets as editable data. Keep three meaningful LOD representations and stable surviving semantic part and port IDs.

**Materials and lighting:** Follow the [shared realism and no-baked-lighting gate](../AGENTS.md#6-visual-realism-and-efficient-pbr). Do not bake scene lights, shadows or reflections into material maps or vertex colours; submit renderer-lit visual evidence and measured LOD costs.
- For realistic previews and README frames, apply the [shared context and HD rules](../AGENTS.md#7-reusable-context-scenes-and-material-quality).

## Destructible stock and section materials

Apply the mandatory [solid-fracture and object-specific section-material contract](../AGENTS.md#8-continuous-solid-fracture-and-object-specific-section-materials) to every applicable builder here. A new cut through solid stock may not expose an empty shell; the cut material is authored for that object, not copied from another.

## Shared material quality, destruction and interactions

- Follow the [shared Babylon material quality contract](../AGENTS.md#7-reusable-context-scenes-and-material-quality): Eco, Standard, HD and Ultra HD are independently selectable from geometry LOD. Use meaningful, composable material features at each supported tier; document capability fallbacks and verify real close-up quality. Never bake scene light into assets.
- Apply the [shared fracture policy by construction and substance](../AGENTS.md#8-continuous-solid-fracture-and-object-specific-section-materials) to applicable parts: continuous solid stock, intentional interior voids, glass, thin partitions, protected Levels boundaries, and support-aware detachment. Builders declare evidence and section stock; the shared runtime resolves damage. Document unsupported/nonvisual cases rather than advertising unsupported tiers or damage.
- Apply the [shared live interaction standard](../AGENTS.md#9-runtime-interactions-and-simulation-controls) to meaningful mechanisms and effects. Publish independently addressable runtime controls only for actual installed capabilities; do not confuse visual settings, generation parameters or a proxy with a simulation.

## Device budgets and geometry quality

- Apply the [shared geometry-quality standard](../AGENTS.md#10-device-budgets-and-geometry-quality). Account for affordable mobile geometry and optional authored close-up detail independently of distance LOD and material quality.

## Game-facing control checklist

- Follow the [game-facing audit and linked motion standard](../AGENTS.md#91-game-facing-inventory-and-linked-motion). Review movable bridge or gate machinery, crossing signals and switch points if modeled. The route topology and dispatch logic belong to the host; static roads and painted lanes have no fake controls. Verify installed live behavior and distinguish it from recipe parameters.
