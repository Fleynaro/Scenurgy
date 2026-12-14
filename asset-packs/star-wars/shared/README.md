# Pack-local geometry and material inspection

[Star Wars pack](../README.md)

The [facet writer](facets.ts) batches indexed geometry and retains semantic ownership ranges. It does not depend on a ship, setting, renderer or material palette.

## Materials in Models

Choose the surface tier separately from the geometry LOD. Look at a coupling
up close or move a light across the deck; a distant hull should **not** show
the same scratches as a half-metre close-up. Projected frequencies fade before
they alias. There is no baked lamp pool, reflection or directional lighting.

The [inspection pass](finish.ts) uses the [room palettes](../levels/shared/substrates.ts)
and the fittings' own finish tables, never the asset name or colour. For
instance a turbolift's stripe is enamel, its reveals are metal, its lining is
ceramic and the slip joint is rubber. [Carrier paintwork](../spacecraft/shared/finishes.ts)
specifies the coating above the structural alloy, including custom liveries.
Macro panel wear retains the authored scale; it does not double as grain.
A brighter surface is not automatically polished or luminous.

- **Eco:** no analytic rigid stock field. Original colours, PBR response,
  explicitly authored maps, existing weathering and optics are still valid.
- **Standard:** metric pigment and roughness variation on eligible rigid stock.
- **HD:** finer filtered structure and perturbation of the lighting normal.
- **Ultra HD:** extra near-field frequencies where the pixel footprint permits.
  No added mesh subdivision, sampler or draw for this rigid field.

Existing charted maps, glass, screens, lamp circuits and exposed damage sections
take precedence over uncharted stock. A charted surface can have its own
high-detail grain instead. Cloth uses a separate fibre path with a vertex
chart, including on the classic belt. Keep skinned plates on their existing
coating; don't project a rigid chart through a bending joint. Not every
surface has four distinct shader variants. The controls set the budget, not
an instruction to invent detail on every emitter or window.

## Native views

![Painted hull with separate panel wear](inspection/venator-hd.jpg)

![Mineral floor, trim and projected light](inspection/rotunda-hd.jpg)

![Alloy rim and elastomer cassette](inspection/hatch-hd.jpg)

![Metal surrounds, ceramic inlays and rubber joints](inspection/lobby-hd.jpg)

The [review notes](inspection/README.md) explain the matched-camera checks.
The [camera plan](inspection/plan.json) uses real provider outputs and Babylon
in Chromium. Rebuild into a **new** directory from the repository root:

```sh
SCENURGY_REVIEW_SCOPED=1 SCENURGY_REVIEW_WIDTH=1024 \
  node tools/provider-fixtures/asset-review.mjs review-sw-hd asset-packs/star-wars/shared/inspection/plan.json
```

To compare tiers edit only `quality` in a copy of the plan. Keep the camera,
preset, LOD, context and output width fixed.
