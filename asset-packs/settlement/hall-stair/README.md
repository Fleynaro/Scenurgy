# Straight hall stair: a measured, welded flight

[Settlement pack](../README.md) · [Public pack operation](index.ts) · [Vector World design](../../../docs/VECTOR_WORLD_GENERATION_PLAN.md) · [Independent fixture](../../../tests/integration/assets/hall-stair.test.ts)

The stateless [StraightHallStairBuilder](builder.ts) supplies a fixed straight flight and upper landing for the 16 × 14 m, two-floor hall reference. It writes neither World state nor scene/physics objects. The two adjacent floors, open stairwell, outside access, headroom and readiness belong to the composition, not to a stand-alone staircase certificate.

## Datum, geometry and physical use

Pass `{frame, westMm, floorMm, centerZmm}` to `buildHallStair`. This is the hall's west-wall centre at its finished floor, **not** the first tread. All buffers are right-handed frame-space metres, +Y up. Anchors use the exactly representable 62.5 mm grid within ±65,536,000 mm. Off-grid or excessively distant anchors raise a classified requirement error, not a silently displaced seam. The deeply frozen [profile](profile.ts) includes all dimensional, slot, ownership and policy pins. Change the edition when its interpretation changes.

Relative to the hall, the first riser is at X = 3 m, centred at Z = −3.5 m. The sixteen vertical rises of 187.5 mm total exactly 3 m. There are **fifteen regular goings** of 312.5 mm; the sixteenth rise at X = 7.6875 m leads directly to the 1.25 m landing ending at X = 8.9375 m. Treads and landing are 1.50 m across, Z = −4.25 to −2.75 m. Their level, full-width faces are the actual support. The lower approach is supported by the independently supplied level substrate. A composition must leave clear space above the stairs and supply a real upper floor flush with the landing exit. The stair does not produce a void by hiding other geometry.

The SDK batch uses `timber` for the fifteen tread parts and upper landing and `stone` for risers, cheeks, base and closed end. The 36 stable range IDs own all triangles. The cheek boundary splits at the smaller tread height of its neighbor: both sides share real indexed half-edges rather than visually coincident T-junctions. Rendering carries split face normals; contact welds the entire concave boundary. No hidden interior box faces, smooth ramp, decorative overlay or invisible upper slab. Install the **indexed triangle mesh** as static collision; using its convex hull fills space above the steps. This single reference level does not ship dynamic bodies, guardrails, damage/fracture, alternate stair forms, optical query registration, character stepping logic, material variation, or LOD simplification.

## Read-back and resource bounds

`verifyHallStair(anchor, candidate)` first fences the edition, frame, typed buffer sizes and stable bindings. The [boundary reader](readback.ts) independently assigns submitted triangles to permitted planar facets; it checks outward winding, visible normals, the exact oriented boundary of every facet and welded manifold incidences of native contact indices. Repeated faces cannot offset a missing face of equal area. A different valid diagonal or contact triangle ordering does not invalidate a boundary. Only then are [actual support rectangles](verify.ts) used to measure riser count/height, goings, width, landing depth and the adjacent seams in both streams. `Rejected` describes only this submitted candidate. `Verified` is a constructive certificate of a static, complete flight, not whole-building clearance or a physical-device performance result.

Work and transient storage are bounded by this edition, independent of world extent. The actual render and collision streams have 192 triangles each, 354 split-normal versus 98 welded vertices, and 11,976 packed bytes combined (without metadata). The caller owns the exact-size transferable buffers. Detached, shared or oversized backing stores cannot be certified. An optional host-owned OpenTelemetry observation covers each build/read-back, with fixed phase, outcome and aggregate counts; exporter failures never alter acceptance.

Run `npm exec vitest run tests/integration/assets/hall-stair.test.ts`. The fixture ray-intersects actual indexed triangles at both ends and both shoulders of every tread, checks individual risers and the landing, and exercises nonzero frame origins, a changed diagonal, missing or overlapping contact, slot misuse, transfer and failing telemetry. Use the composed hall's separate passage/physics and visual fixtures to exercise the shared upper-floor seam and surrounding headroom.

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Straight hall stair · Complete flight**

![Straight hall stair, Complete flight, rendered in the asset inspector](../previews/hd/hall-stair.jpg)
