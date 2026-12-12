# Passenger buses

[Vehicles](../README.md) · [Provider architecture](../../../docs/BUILDER_ARCHITECTURE_PLAN.md)

[Platform controls](platform.ts) describe editor targets including units and ranges. [Layout](layout.ts) works in metres, with +Y up, +Z forward and the road below the nose at the origin. Length and height are minimum stock. A bonnet houses a complete front wheel. Axle spacing, section lengths, floor and sills expand when necessary for tyre, driver or glazing clearance. The wheelbase percentage distributes free length between the minimum axle pitch and the rear overhang target.

Each entrance is reserved in the complement of the wheel and driving envelopes before any mesh work. The requested count is per boarding side over the whole vehicle. A short bay can reduce the module to 680 mm. If space runs out the solver omits excess entrances. The second and third sections share the walking levels and meet at a common pivot. The inner fold clearance can increase the nominal joint span. Independent [layout tests](../../../tests/unit/bus-layout.test.ts) exercise these invariants with nominal and extreme configurations.

The design separates the [sides and access modules](sides/README.md), [front and rear caps](ends/README.md) and [passenger decks](interior/README.md). The inspector and the recipe decoder share the same [field constructors](fields.ts). These controls and layout are independent of the World planner and of the final rendering adapter.

[Parameters](parameters.ts) merges the grouped control definitions. Each range has an initial value, inclusive endpoints, quantum and display units. The decoder rejects off-grid values, unknown properties and foreign pins. [Materials](materials.ts) maps each role to its substrate and gallery finish. Packed sRGB values tint gloss, satin, metallic or matte paint without changing the substrate. Glazing opacity is the complement of semantic transmission. [Assembly](mesh.ts) collects named fabrication callbacks, proxy boxes and ports for the shared [panel writer](../fabrication/README.md). Double decks leave the final 1.65 m on the left clear of tyres and doors for a staircase.

## Mounting and articulation

[Running gear](running.ts) positions the [shared wheel lathe](../fabrication/wheels.ts) in the arch coordinate frame. The 25 mm outer inset and 25 mm twin spacer leave a central underframe tunnel. A liner behind each tyre blocks light from the opposite opening. Low floors use a dropped cross tube. Wheel-end hardware, studs, mud flaps and exhaust tips simplify before the wheel silhouette. [Joints](joints.ts) interpolate corresponding corners of successive section rings after yaw. Keep the midpoints and pin ports coincident when changing the pitch algorithm. Both decks can cross a joint. Fold owners disappear behind a continuous sleeve at distance.

[Roof plant](roof.ts) fits the equipment into the straight roof after subtracting the leading aerial bay, 170 mm end clearances and any side screens. HVAC and hatch counts are targets per section, reduced for a short roof. The rack, battery cassettes, photovoltaic cells, radome and trolley shoes have distinct construction records. Twin collector poles sit on the final section only. Their transverse splay is subtracted from plan reach in quadrature. This is a posed vehicle with no overhead wire simulation.

[Passenger information](information.ts) uses the [sign and poster fields](information-controls.ts) to place removable graphics between the lower window lintel and the next slab or roof. Route zero follows the end display. Changing a legend cannot move the doors. Side signs, stop indicators, accessible entry symbols and advertising panels all have their own hit ranges.
