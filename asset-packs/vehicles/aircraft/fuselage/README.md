# Fuselage and cabin

[Aircraft builder](../README.md) · [Vehicle pack](../../README.md) · [Construction contract](../../../../docs/STAGE_1_WORLD_GENERATOR_PLAN.md#builder-owned-construction-optics-fracture-and-lod-mandatory)

This worker-local module owns the centre body from tip to tip in aircraft metres. X is transverse, Y is height above ground, Z points forward. The longitudinal fraction runs **backwards** from nose 0 to tail 1. The common section function in [profile.ts](profile.ts) is also the attachment datum for the aircraft layout. [Controls](controls.ts) lists every authored domain, display unit and default.

The invariant is that shell, apertures and fittings sample one section law. Independent recombinations reserved for checks include a twin-deck boom with open exits and a squared spindle with glazing. Removing the glazing count must remove both the panes and their holes. A style or preset name cannot place a seat, cut a door or change the body algorithm.

## Construction

[Assembly](index.ts) declares the fuselage before its own descendants or any external mounts. [Skin](skin.ts) intersects a radial ray with a Lamé curve, then scales both coordinates by the section radii. Shape progression combines raised or dropped tips, nose fullness, tail pinch and an optional eased constriction into a boom. A finite end disc of at least 1.2 percent radius prevents collapsed polar triangles. Colours follow station and angular intervals on that surface, including three discrete intermediate pigments for a fade.

[End panels](ends.ts) bound the windscreen by two swept lines. At half sweep the bottom edge turns onto the side sill. A raised cockpit adds a sine arch with zero lift around the outer edge. An open cockpit omits panes. The rear ventral hatch rotates its own curved section around a transverse axis. [Barrel](barrel.ts) allocates the remaining parallel body between windows and exits. At least a third of the original parallel run survives a long windscreen. Each deck gets the specified count on **each** side. Rounded square maps use matching edge subdivisions on all four sides of each surround. The pane or moving leaf fills the actual hole. Hinges, slides, outward entry axes and floor support datums use the same absolute coordinates at every level.

[Cabin](cabin.ts) subtracts door bays before distributing the seat rows by cumulative pitch. The visual layout can still place centreline furnishings when every wall bay is an exit. Aisles divide the seat count into banks. Combi decks allocate their rear share to pallets. Counts above 200 passenger seats retain one individually addressable owner per chair with separate material slots for its stock. Smaller cabins also identify the mounting base, pad and headrest separately. [Fittings](fittings.ts) creates aerials, a beacon, a suspended car with individually glazed openings and bilateral four-digit registration. Only the stencil uses the seed. There is no runtime text rasterisation.

## Verification and boundaries

Run `npx vitest run tests/unit/aircraft-fuselage.test.ts tests/unit/aircraft-layout.test.ts` at the repository root. The [independent triangle probes](../../../../tests/unit/aircraft-fuselage.test.ts) check open and closed half-shell rays, window transmission boundaries, matching oblique edges, high-occupancy stock, empty window runs, optical slots and decreasing buffer cost. The 106 temporary stress assignments included 100 deterministic randomized combinations, a 20 cm hull and a two-deck 900-seat shell. All three levels fabricated with nondegenerate indexed faces and matching declared surface ranges.

Measured fuselage alone with default parameters, seed 75. The byte totals include positions, normals and indices. Inventory and other aircraft modules are additional.

| Level  | Visible parts | Triangles |     Bytes | Main reductions                                                   |
| ------ | ------------: | --------: | --------: | ----------------------------------------------------------------- |
| Near   |         1,002 |    28,708 | 1,171,800 | Full upholstery, six vertical window intervals, rounded surrounds |
| Medium |           461 |    10,324 |   452,760 | Occupied seat volumes, four vertical intervals, simplified trim   |
| Far    |           270 |     3,468 |   165,912 | Two vertical intervals, floor and main glazing, fittings omitted  |

[Inspected captures](inspection.jpg) use the aircraft viewer in studio light at 900 × 520, with a 38 m narrow-body default. Compare the first three frames at target (0, 4, 15) m, range 16 m, azimuth 2.38, elevation 0.31 and FOV 0.46 radians. The fourth uses an 18 × 2 × 2.1 m spindle, 54 percent side flattening, eight windows and one door pair with stairs deployed. The remaining captures show opposing sides, nose, tail, plan and perspective. The three supplied civil transport photographs informed the nose taper, pressure-door proportion and tread arrangement. An initial oblique inspection exposed diagonal cracks beside windows and a triangular notch at the screen sill. Matching subdivisions and retaining the half-sweep knot corrected both in the reviewed frames.

These are static presentation parts. The keel and floor are approximate collision volumes. A hatch is a posed surface, with no support, animation or safe boarding claim. The step angle need not reach a particular ground plane. The glazing, control sweep, seat capacity, cargo path and crew clearances do not constitute airworthiness or actor-navigation evidence. Extreme cross-field combinations can intersect. Coarse levels can show shading seams near the screen and window belt. No whole-shell watertightness, physical-device frame time or general World solver gate is claimed here.
