# Indoor props — builder requirements

Inherits [repository AGENTS.md](../../AGENTS.md) and [all shared asset acceptance gates](../AGENTS.md).

Follow the [shared variation and screenshot requirements](../AGENTS.md#4-maximum-composable-variation-and-reproducible-examples). Expose independently meaningful low-level controls and editable preset assignments, not a whole-object style enum. Give every item its own maintenance and parameter reference, and embed real generated renders in its README.

Preserve at least three measured visual representations, stable surviving part IDs, accurate substance/surface binding, and physically meaningful controls. Preserve distinctions such as powered versus simple heating vessels and stationary versus loose items. Examples never install a provider or grant placement authority by themselves.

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

- Follow the [game-facing audit and linked motion standard](../AGENTS.md#91-game-facing-inventory-and-linked-motion). Review useful lids, knobs, hinged panels, latches, doors, rotary appliances and emissive displays. Mechanical angle or illumination does not by itself perform cooking, washing or power simulation. Verify installed live behavior and distinguish it from recipe parameters.
