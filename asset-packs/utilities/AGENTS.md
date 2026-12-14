# Utilities authoring contract

[Parent rules](../AGENTS.md) and [engineering gates](../../AGENTS.md) apply.

- One standalone fixture per builder. No street planner, connections to external infrastructure, live systems or World mutation. Geometry may expose local reference ports only.
- Use independent low-level shape, count, stock, finish and weathering controls. Examples are **editable data**; never branch on a style or preset. Check unseen combinations and malformed input.
- Document dimensions, indices, poses, decisions and tolerances in English TSDoc. Keep one README per folder and the full field contract with units, ranges, defaults, reproduction and one or two generated screenshots per builder.
- Emit addressable parts/surface ranges, physical substrate and appearance, optical response, supports, contact proxies and three genuinely cheaper levels. Test real hit geometry including apertures. Inspect production renders at all levels from perspective and four sides. Do not infer device, destruction or placement readiness from the inspector.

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

- Follow the [game-facing audit and linked motion standard](../AGENTS.md#91-game-facing-inventory-and-linked-motion). Review shutters, taps/valves, switchgear, meter displays, lamps and backed actuator movement. Do not imply electrical or hydraulic flow from changes to a dial or render alone. Verify installed live behavior and distinguish it from recipe parameters.
