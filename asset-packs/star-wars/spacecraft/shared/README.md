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
