# Historical cottage compatibility

[Pinned river editions](../README.md) · [Siting compatibility](river-house-siting.md)

The [adapter](river-house-specialist.ts) binds the historical cottage recipe to the recorded
parcel inputs and delegates coordinate and connector search to the [settlement placement
builder](../../../../../asset-packs/settlement/parcels/frontage-placement.ts). The shell builder
supplies its own measured clearance. The pack's [flush entrance check](../../../../../asset-packs/settlement/geometry/flush-entrance.ts)
is the independent joint boundary; the host just seals its result for F11 and saved-world recovery.

The [legacy siting profile](river-house-siting-profile.ts) describes the v1 evidence format and
narrow allowed inset; adding a new scene must not alter it. [The browser preview](../../../../client/rendering/previews/README.md)
only draws accepted buffers. The [siting and fault tests](../../../../../tests/integration/settlement/river-house-siting.test.ts)
check support holes, changed frames and forged geometry.
