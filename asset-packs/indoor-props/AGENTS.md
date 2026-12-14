# Indoor props — builder requirements

Inherits [repository AGENTS.md](../../AGENTS.md) and [all shared asset acceptance gates](../AGENTS.md).

Follow the [shared variation and screenshot requirements](../AGENTS.md#4-maximum-composable-variation-and-reproducible-examples). Expose independently meaningful low-level controls and editable preset assignments, not a whole-object style enum. Give every item its own maintenance and parameter reference, and embed real generated renders in its README.

Preserve at least three measured visual representations, stable surviving part IDs, accurate substance/surface binding, and physically meaningful controls. Preserve distinctions such as powered versus simple heating vessels and stationary versus loose items. Examples never install a provider or grant placement authority by themselves.

**Materials and lighting:** Follow the [shared realism and no-baked-lighting gate](../AGENTS.md#6-visual-realism-and-efficient-pbr). Do not bake scene lights, shadows or reflections into material maps or vertex colours; submit renderer-lit visual evidence and measured LOD costs.
- For realistic previews and README frames, apply the [shared context and HD rules](../AGENTS.md#7-reusable-context-scenes-and-material-quality).

## Destructible stock and section materials

Apply the mandatory [solid-fracture and object-specific section-material contract](../AGENTS.md#8-continuous-solid-fracture-and-object-specific-section-materials) to every applicable builder here. A new cut through solid stock may not expose an empty shell; the cut material is authored for that object, not copied from another.
