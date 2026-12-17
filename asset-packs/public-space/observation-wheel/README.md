# Observation wheel

[Public Space](../README.md) · [Builder](index.ts) · [Motion and clearance tests](../../../tests/integration/assets/public-space-rides.test.ts)

`public-space:make.observation-wheel` (edition 1.2) makes **one game fixture**. In Models open
`/models.html?model=public-space%2Fobservation-wheel&preset=City%20garden`. Select the wheel revolution
control and move to Ascending or Summit; the carrier rotates while the cabins stay level.
The fixed Site contract does not animate a world, model riders, simulation physics or fracture.

## Shape and placement

The wheel lies in XY. The shaft points along Z. Its feet sit on Y=0; +Z faces visitors.
The cabin axle at fraction *t* has coordinates
`[r sin(a), h − r cos(a), 0]`, with `a = 2π(i / cabins + t)`
and `h = radius + deck + height + drop`. Each car first rotates by −2πt about its
original axle, then by +2πt about the hub, not about its own visual centre. The
mechanism owns indexed triangles via their construction parents, not material names.
The shell, glazing, collar and cross-pin are different inspectable parts.

Two chord segments per station retain the outline at all distances. Mid removes the fine
stays, glazing posts, seat backs and anchors. Far keeps both outer rings, all radial
members, through-axles, hangers, glazed cabins, hub and trestles. The clearance test
uses real partitioned vertices in four poses at every distance and a bounding-diagonal
separation check at minimum radius and maximum cabin count. Its numerical tolerance
is 0.05 mm; this is a model-space continuity check, **not** real ride safety guidance.

Align the [admission landing](../ride-entry/README.md) by matching the two
`datum.boarding` ports in the same orientation and setting the same `deck`.
The landing edge sits outside even the cabin roof overhang. Reserve an unobstructed
sweep and keep local terrain level under the supports. No unrelated ticket box,
pedestrian path or automatic park placement is added inside this fixture.

| Controls | Effect |
|---|---|
| cabins, radius | 12–16 stops; axle orbit in metres |
| spread, gauge, web, tube | Leg span ratio, face spacing, lattice depth and outer chord radius |
| laced, tie | Spoke stays and optional frame ties |
| width, height, drop, deck, sill | Car diameter, roof, suspension and landing coordinates in metres |
| mullions, seatBack | Panoramic divisions and interior upholstery |
| metal, trim, paint, glass, pad, stone | Independent procedural finishes for the frame, cabin and ground stock |
| wear, polish | Material response, independent of the selected geometry and texture tiers |

**References.** A green city park and a waterfront pier have different approaches
and skyline exposure. Compare the [Perm park operator](https://parkperm.ru/amusement/koleso-obozreniya/)
and [Seattle waterfront operator](https://www.minerslanding.com/attractions/seattle-great-wheel).
These are placement and silhouette references, not reproduction drawings. The four
editable examples vary structural span, lattice, pod count and glazing, not just paint.
