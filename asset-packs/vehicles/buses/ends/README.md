# Bus end assemblies

[Bus provider](../README.md) · [Vehicle pack](../../README.md) · [Asset SDK](../../../../packages/asset-sdk/README.md) · [Construction and LOD](../../../../docs/STAGE_1_WORLD_GENERATOR_PLAN.md#builder-owned-construction-optics-fracture-and-lod-mandatory)

This private part of the bus builder closes an exposed body section. Its job starts at the transverse side seam and ends at the bumper, including the front wheel opening only when the steering axle sits in a projecting bonnet. A middle section has two joint faces and receives neither cap. The builder owns section placement, steering-axle location, material swatches, scale and publication.

[Controls](controls.ts) defines the bounded dimensions, equipment choices and part types for the editor and recipe decoder. Percentages measure the usable envelope after reserving the driver's sight line, a roof return and lamp space. Counts are integers. A destination is a legend on the sign and has no effect on the shape, doors or seats. Even the school legend and paired warning lamps can be selected separately.

The geometric invariant is that a common cap profile partitions opaque panels and real glazed openings and locates the equipment in section space. This should admit a narrow split windscreen with a rear sign or a two-deck cabin behind a conventional bonnet without a vehicle-specific layout branch. Test an articulated middle section as the negative case. The end group should be absent, including mirrors, lamps and proxies.

The [visual reference gallery](../../../../docs/images/README.md#6-semantic-parts-and-material-attribution) calls for separately inspectable aperture edges and material distinctions. Inspect reflections across rounded returns, visible cabin furniture behind clear panes, readable out-facing legends and tyre clearance from each end. Whole-model evidence, regeneration instructions and resource limits belong to the parent provider.
