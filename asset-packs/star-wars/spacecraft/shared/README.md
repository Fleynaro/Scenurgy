# Spacecraft utility modules

[Spacecraft index](../README.md)

These helpers share the exterior preparation, gallery controls and paint conventions of the ship and station providers. Generic indexed batching lives in the [pack-level geometry utilities](../../shared/README.md).

[Plated alloy](plated-alloy.ts) supplies a single-draw conductor finish for the N-1 and J-type. The polish control changes roughness and clear response, while oxide coverage changes metallic response. No reflection, room colour or highlight is stored in the tint. See the [close inspection views](../README.md#close-inspection).
