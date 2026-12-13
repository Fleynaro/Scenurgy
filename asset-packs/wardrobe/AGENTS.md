# wardrobe asset pack — builder requirements

Inherits [repository AGENTS.md](../../AGENTS.md) and [all shared asset acceptance gates](../AGENTS.md).

**Materials and lighting:** Follow the [shared realism and no-baked-lighting gate](../AGENTS.md#6-visual-realism-and-efficient-pbr). Do not bake scene lights, shadows or reflections into material maps or vertex colours; submit renderer-lit visual evidence and measured LOD costs.
- For realistic previews and README frames, apply the [shared context and HD rules](../AGENTS.md#7-reusable-context-scenes-and-material-quality).

## Composable parameter and builder documentation gate

Follow the [shared variation and screenshot requirements](../AGENTS.md#4-maximum-composable-variation-and-reproducible-examples). Expose independent low-level controls; whole-object styles are editable parameter presets, never opaque style enums. Document each builder's parameters in its own README (or link its canonical reference) and embed genuine generated screenshots. The shared gate applies even where historical recipes must remain unchanged.
