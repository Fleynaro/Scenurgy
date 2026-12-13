# Gable cottage: measured reference shell

[Settlement pack](../README.md) · [Public API](../index.ts) · [Stage 1 building contract](../../../docs/STAGE_1_WORLD_GENERATOR_PLAN.md) · [Visual direction](../../../docs/images/README.md)

The stateless [GableCottageBuilder](builder.ts) creates one modest single-storey gable house for a west-facing level entrance. The coordinator supplies a frame and finished threshold; the pack owns the construction. There are no Babylon/Havok objects, World writes, network requests, stylistic random draws or mutable per-scene caches here. This is one pinned T08 reference edition, not a generic architecture grammar, furnished hall or runtime character controller.

## Inputs and physical contract

Pass `{frame, westMm, floorMm, centerZmm}` to `buildCottageShell`. The anchor is the centre of the **outer west wall plane at the finished floor**, not a lot corner. +X points into the house, +Y is up, Z runs across the frontage. Coordinates must be integral multiples of 125 mm within ±65,536,000 mm; the offset grid is dyadic in metres and all frame-space Float32 output coordinates remain exact. Rebase into an appropriate frame before exceeding this range. Unsupported input raises a classified requirement error rather than snapping a threshold or changing its height.

The 6 m deep, 8 m wide shell has 250 mm walls and an embedded 125 mm floor slab. The west opening is 1.5 m wide and 2.25 m high; timber jambs and a lintel flank actual void, not a door texture. The south and north walls each have a 2 × 1.25 m unglazed opening above a 1 m sill. Twin slate roof prisms pitch 1:2 towards their eaves, overhang 500 mm and reach 5.25 m at the ridge. The exterior corner, tie and kingpost geometry has clearly separated faces and slots. No door leaf, glass, step, stair, basement, floor load rating or furniture is promised. Placement must independently verify the entire parcel and the physical approach-to-threshold connection.

## Construction and measurement

The deep-frozen [profile](profile.ts) is JSON-safe for catalog fingerprinting. Its local convex (Z,Y) sections extrude along X. Splitting the structure at its seams keeps jambs, wall panels, sill, lintel, gable and pitched roof identifiable without imposing an architectural hierarchy on the engine. The floor, two gables, walls and roof form **27 individual static solids**. Solids touch at construction joints. Never take the convex hull of a whole house; it seals the entrance and room.

The builder calculates exact output capacity before allocation. Each extrusion shares corner indices in its closed collision piece; render vertices split per face for a sharp exterior normal. Both streams are independently owned and transferable. The SDK render batch binds contiguous ranges to stable `stone`, `plaster`, `timber` and `slate` slots. Surface roles are opaque; openings do not supply optical hits. The current edition produces one static reference level. It has no separate display LOD, dynamic door, fracture simulation, actionable semantic window, engine optical query registration, or native physics body. These CPU solids are not a readiness receipt.

Call `verifyCottageShell(request, shell)` before trusting geometry. [Topology read-back](readback.ts) checks each *actual* render and welded-collision face against its permitted convex boundary, including orientation, normal, slot/part coverage and the complete oriented boundary of every face. It admits a different valid diagonal; equal area alone could hide an overlap and a hole. [Aperture measurement](verify.ts) uses actual floor, jambs and lintel and tests the full open cross-section against every solid with separating axes. It covers the space **from the outer west roof overhang to 1 m inside the threshold**. The floor supports the whole cross-section from the threshold inward; exterior support belongs to the site verifier. A rejected candidate is not a general infeasibility proof.

Construction and read-back are bounded by this fixed profile, independent of world size. At 27 solids the actual pair contains 316 render triangles and 316 contact triangles, 636 split-normal vertices and 212 welded vertices (21,600 packed bytes excluding metadata). An optional host observation factory supplies one aggregate OpenTelemetry operation per build or check, recording outcome and counts or measured opening. Exporter failure cannot change geometry; no per-triangle logging occurs.

## Reproduce

Run `npm exec vitest run tests/integration/assets/cottage-shell.test.ts`. The [independent fixture](../../../tests/integration/assets/cottage-shell.test.ts) ray-intersects actual render and collision triangles near the jambs, through both windows and into the floor and pitched roof. It varies signs and frame translation, transfers buffers, changes legal diagonals, creates equal-area overlapping faces and checks that a render-only success cannot mask a closed or damaged collider. It checks fixed buffer size, unsupported coordinates and diagnostics failure. These are static reference checks, not proof of player entry, city generation or mobile performance.

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Gable cottage · Finished cottage**

![Gable cottage, Finished cottage, rendered in the asset inspector](../previews/hd/gable-cottage.jpg)
