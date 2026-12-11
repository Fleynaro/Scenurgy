# Procedural site stock

[Settlement site](../README.md) · [Worker projection](../../../../apps/client/compute/site/README.md) · [Rendering](../../../../apps/client/rendering/site/README.md) · [Independent probes](../../../../tests/integration/assets/site-geometry.test.ts)

[buildSiteGeometry](index.ts) constructs measured land cover and previously selected stock in metres, centred on the survey. The coordinate frame is right-handed with Y up. At zero rotation the entrance faces +Z. A prescribed quarter turn rotates +Z toward +X. All items respect the oriented reservation, independently of their ID and the number or order of other roles.

| Construction                                                                                               | Implementation                                                      |
| ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Closed terrain section, shorelines, paths, supported deck cells and cover distribution                     | [Landscape](landscape.ts)                                           |
| Enclosing piers and lintels, inset glass, open front, threshold ramp, floor plates, roof courses, parapets | [Building shell](shell.ts)                                          |
| Turned/splayed frames, planked seats and worktops, bedding, shelving and lighting                          | [Joinery](joinery.ts)                                               |
| Stretched cloth shelters, annular masonry well, open boat hull and landing surface                         | [Outdoor stock](outdoor.ts)                                         |
| Branched crowns, evergreen whorls, fractured outcrops and a pierced cave mouth                             | [Vegetation and rock](vegetation.ts)                                |
| Indexed planar facets, connected sections, extents and physical finish batches                             | [Streams](stream.ts), [solids](solids.ts) and [palette](palette.ts) |

Period selects structural fabrication, richness selects finish treatments, and hue supplies a shared colour family. Traditional roofs have pitched courses, gable framing and chimney stock. Contemporary shells have an inset upper window band. Advanced shells use chamfered caps, metal members and broad glazing. Changing the owner ID changes keyed finish and dimension choices without consulting neighbouring objects. At far LOD the hull retains apertures, floors, roof form and support geometry while fine glazing bars, shutters, tile tessellation, produce and high-frequency foliage are simplified.

Dry and wet centre samples share a triangulation. A mixed cell refines a smooth sign field at its shoreline. Wet and dry triangles share the zero-level contour. Water remains level, and earthed cross-sections close the exposed boundary. Approach arms join the cardinal road graph, continuing up to linked frontages. Deck width accounts for the [pedestrian profile](../model.ts), solid post width and rail inset even on a one-metre survey. Dry approaches widen at the water edge while retaining their full longitudinal run. Each dry hub has a small level patch where adjacent triangle normals could otherwise yield different standing capsule heights on the same ray. The [native crossing tests](../../../../tests/integration/settlement/site-exploration.test.ts) check the constructed contact faces after World recovery. Density-driven cover stays inside its source station, including green spaces with a construction exclusion. Each final triangle belongs to a contiguous material-local owner/part run. A transparent glass pane is a physical partition. Foliage, water and painted marks have independent collision policies.

The [integration matrix](../../../../tests/integration/assets/site-geometry.test.ts) reads actual stream bounds and normals in 108 combinations of registered form, structural period and LOD, with ray measurements through the entrance and adjacent wall. The planner, publication and native traversal apply their own verification.

![Three constructed architectural periods in perspective and four orthographic views](stock-styles.webp)

The visual matrix uses house stock at 3.5 m per cell, seed 19 and richness 0.75. The three rows select periods 0.14, 0.52 and 0.90 with corresponding hues 15°, 156° and 201°; all five views in a row share one geometry lease. The [worker transport probes](../../../../tests/integration/assets/site-worker.test.ts) exercise transferred-buffer ownership, stale or altered dependencies and broken attribution. Mesh pages resume on exact polygon boundaries when a single construction row exceeds the pool allowance.
