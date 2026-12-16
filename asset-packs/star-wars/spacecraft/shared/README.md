# Spacecraft utility modules

[Spacecraft index](../README.md)

These helpers share the exterior preparation, gallery controls and paint conventions of the ship and station providers. Generic indexed batching lives in the [pack-level geometry utilities](../../shared/README.md).

[Plated alloy](plated-alloy.ts) supplies a single-draw conductor finish for the N-1 and J-type. The polish control changes roughness and clear response, while oxide coverage changes metallic response. No reflection, room colour or highlight is stored in the tint. See the [close inspection views](../README.md#close-inspection).

[Panel writer](panel-writer.ts) shares the material-batched sheet, tube and
annulus primitives between the Eta-2 and TIE/ln. The caller owns semantic
IDs and paint selection. Extracting these primitives does not change the
Eta-2 sampling equations or vertex order.

[TIE pressure pod and array kit](tie/README.md) defines the shared forward
window, opaque aft, hinged entrance, pilot frame, attachment contracts and
independent materials used by the TIE family.

[Inspection fracture stock](fracture/README.md) maps structural owners and
physical finishes onto the current LOD for **Flight mode**. Stock is local
to the inspected model. The Venator retains its dedicated native recipe.

## Live spacecraft stock

[Systems](systems.ts) projects the installed Models builder into the shared
interaction contract. It does not mutate a saved World asset. A circuit
specifies the exact drawn owners, their physical paint keys and the
full-brightness rating of each paint. Where a cold preset reuses inert
stock, restrict the rating to the emitter slots and supply its live colour.
The original parameter sets the **initial** value, not a ceiling on the
live slider. Mixed batches split by domain once. Changing the value edits
only that viewer's materials, never a global paint, object mesh or room
light. A missing optional or LOD surface emits no control.

The twenty aft-drive cards covered by the [fleet test](../../../../tests/integration/assets/star-wars-live-systems.test.ts)
include the three TIE variants and the LAAT/i (its cabin panels are a
separate circuit). No drive emission is invented for the Vulture
(optical lenses) or the royal starship (optional
position lights). Individual providers may own their own circuits instead.
See the [Venator before/after](../ships/venator/README.md#live-systems)
for independent nested rigid parts: each leaf has one writer, a parent
link carries its pose, and a transient stroke returns without resetting
the ancestors. A stationary footing is not a moving part. Damage remains
a separate inspection state; restore the authored pose before entering it.

[Flight fixture projection](flight-fixtures.ts) maps optional, authored root
IDs to real indexed drawing points. Fine-detail aliases stay semantic.
The [Venator binding](../ships/venator/flight-fixtures.ts) is loaded with the
provider, not by the launch menu. Shared assets never own an actor score.
