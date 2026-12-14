# Anatomy primitives

[Animals](../README.md) · [Skin writer](../../../packages/asset-sdk/skinned-mesh.ts)

[Controls](controls.ts) and the [worker lifecycle](provider.ts) resolve a
sparse request, seal a full typed recipe, check the installation pin and digest
again and compare the recomputed construction before emission. The lease for
near / mid / far is 50,000 / 26,000 / 12,500 triangles and 8 / 4 / 2 MiB.
Only the demanded level is sampled.

[Shape](shape.ts) lofts a spine of elliptical cross sections in right-handed
metres, Y up, Z forward. Monotone cubic slopes keep the radius positive and
rings tile a chart whose first and last poles collapse. A segment may own a
separate surface interval while borrowing adjacent stations for matching
tangents and skin weights. Every part has an explicit parent and datum.
A batched substrate uses neutral PBR albedo times linear vertex pigments;
its slot names a physical stock separately from the finish. Individual jaws,
irises and digits retain stable IDs as long as they are drawn. No triangles
are assigned to vanished details at distance.

[Facial controls](face.ts) use sparse pre-skin displacements. The tongue
extends through a product correction with jaw opening, so the closed mouth
cannot have a fully extruded tongue. [Legs](legs.ts) measure articulated
limbs from body landmarks, leaving motion to the animation provider.

[Shared mammal proportions](mammal.ts) carry the snout, ears, coat,
digitigrade legs or split hooves. Family modules supply special anatomy.

## Near coat projection

[Coat](coat.ts) derives metre-scale transverse pitch and cumulative sweep
distance from the validated bind-grid edges. It replaces the **Gallery**
fur chart, not the World provider's grid. No second chart is transferred.
The same two-float attribute stays attached through gait, blink and jaw
motion. A shared pole naturally compresses the chart. Very fine hairs fade
there and on a receding surface instead of flickering.

Furnishings and undercoat influence the nap and roughness; pigment variation
sets the strength. In the [PBR viewer](../../../apps/client/gallery/rendering/microstructure.ts)
Eco and Standard resolve the underfur. **Near + HD** also resolves two
finer directions and tapered guard strands. Feather barbs, scales, eyes,
noses and tack keep their own finishes. This is surface relief, not moving
hair geometry or baked highlights. Mid and Far omit the fibre chart.

[Projection checks](../../../tests/integration/assets/animal-coat.test.ts)
cover all families at three LODs and compare an unseen dog against the
original indexed skin. On the German Shepherd at 1240 × 840 in Chromium
software WebGL, the neutral studio inspection used six model draws and
one floor draw in both Standard and HD. The fur chart used 68,160 bytes
(8,520 vertices); neither tier added a texture map. These are not phone
frame-time measurements.
