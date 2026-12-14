# Swept retaining beds

[Settlement transport](../README.md) · [Routes curve survey](../../../routes/roadway/README.md#survey-an-inclined-curve-before-placement) · [Native Site observation](../../../../apps/client/composition/transport/native-curve-bed.ts)

This detached support provider fills the space **below the actual curved slab's
soffit**, not below a sampled centre line. The underlying soil remains the
existing World owner's indexed terrain. The native normal on an inclined
course has a longitudinal component, so the proposed seat uses the Route
frames' native normal offsets before Float32 packing. The complete native
roadway shell is matched by actual oriented facets, excluding a loose
downward sheet with no contact to the visible pavement. The retaining roof
uses the exact same diagonal as the independently measured bottom of the
road, including noncoplanar chord bands. The measured seat rejects actual
road faces protruding into the support.

The retained sole is horizontal. Its containing rectangle is rounded
_outward_ to an exact 125 mm query grid; no input geometry moves. The
measureSupportedCurve reader demands upward indexed soil continuously
underneath every point of this larger area and rejects penetration. Queries
split into closed exact 6 m rectangles, each with independent face-union
coverage. A gap under either shoulder is a refusal, even if the centreline
and both ends hit soil. The host independently refuses wet/excluded or
already occupied land, including actual old paved faces and recorded
reservations. The broader rectangle also conservatively refuses constraints
outside the actual curved edge. Missing coverage is never interpreted as empty.

This first profile requires bare, unbanked roadway, an observed flat dry
bed, at most 60 chord bays or 64 m per enclosing axis, with retaining height
0.125–6 m. LOD0/1/2 use three/two/one height bands on lateral and abutment
panels; their exact seats, soles, part slots and native body are unchanged.
There is no proof of structural loads or foundations on sloping or wet
terrain. Original dry ownership is read and sealed, never reassigned.
Independently prepared native adjoining mouths are necessary; their exterior
route continuation and their own footing authority are not implied.

[Focused native tests](../../../../tests/integration/spatial/native-swept-bearing.test.ts)
reopen two materially different curved candidates over independently generated
ordinary Sites and verify the real near and far bodies in Havok. A 31.25 mm
native-only void passes sparse rays yet fails the full-footprint rule; a
retained crossing road or missing native bed face also prevents readiness.
No route publication or extra writer is enrolled. To publish later requires
an actual signed reservation for the curved scope and original portal rights,
a complete occupancy and footing census, one F11 remeasurement and exact
cold reconstruction from its durable binding.
