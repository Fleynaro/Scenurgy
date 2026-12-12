# Industrial walls, glazing and goods access

[Industrial buildings](README.md) · [Design controls](facadeControls.ts) · [Hall plan](plan.ts) · [Stock and coordinates](../houses/draft.ts) · [Builder requirements](../AGENTS.md)

[The envelope pass](facade.ts) adds one positioned hall to the request's transient stock schedule. It owns the perimeter frame, wall infill, front access and exterior docks. Slabs, stairs, bridges, roof and rear services use the same plan. There is no persistent renderer state, scene selection or separate builder registration here.

## Geometry and circulation

[The frame](facadeFrame.ts) takes each clockwise inner edge AB in site X,Z metres. Let **u** be its unit tangent and **n** = (−uᶻ,uˣ) its outward normal. A station s at vertical height y and relief r is located at A + s **u** + (t + r) **n** in plan, with Y = y and wall thickness t. Recesses have negative relief. Each outside corner extends t tan(turn/2) beyond its endpoint. The two bonded half-posts meet along that outside arris. Their internal overlap represents a structural joint.

The protected axial spans come first. Keep a pedestrian entry at grade when the gate count is zero. A requested vehicle entrance occupies the centre of the front wall. Preserve 2.2 × 2.6 m on a side connected to a bridge or stair, at the shared floor. Allocate auxiliary openings alternately right and left. The 200 mm allowance on each side is for jambs, guides and guards. Merge a remnant too short for a post and 600 mm of wall into its neighbour. A narrow curved facet can be entirely structural. Fit secondary windows only in remaining clear spans. Applied ribs, masonry beds and braces follow the same cut as the physical stock.

[Goods access](facadeGates.ts) fits the preferred clear width and height to the frontage and tie underside. Reserve 550 mm above a gate for drum and hood. The centred entry and bridge openings always remain clear. The open fraction only changes secondary gate poses. Roller shutters wind above the head, sectional leaves stack in the projecting guide hood and folded leaves park against the jambs. Closed leaves have a contact box. In the skeleton setting only the reserved span and primary frame remain.

A dock occupies an auxiliary span. If there are more docks than auxiliary vehicle gates, a pedestrian loading door can serve the extra apron. Deck rise H sets a 7H horizontal run out from the level indoor floor, then a 2.2 m flat transfer apron. The stock centre is half a thickness below the slope along the face normal. This makes the actual upper corners meet both walking planes. Shortened guard rails clear the folded leaf. The main entry stays at grade. These are static architectural poses. The provider does not simulate a door sweep, certify a vehicle route beyond the threshold or check regulatory ramp gradients.

## Surface and style controls

The [control declarations](facadeControls.ts) specify units, inclusive ranges, defaults and editor increments. The schema distinguishes preferred spacing and fitted gate counts from exact wall thickness. For example, a 38 × 22 m rectangle with four 4.8 m gates and two docks has room for a level centre lane and a raised lane on either side. The same preferences on a small oval admit fewer lanes. Closed walls receive [window units](facadeWindows.ts). Open sheds retain a high apron on the ground level. Skeletons expose continuous posts, structural ties and optional contact diagonals.

- Window area, sill height, reveal and mullion density are independent. Zero glazing leaves solid wall. Rectangular sealed lights can carry curved spandrel inserts, a pointed crown, a round surround or a ribbon profile. Chordal inserts shape the visible aperture. Their narrow trim has no separate contact proxy.
- Gothic, Victorian and steampunk weights affect crowns, fan bars and joint hardware. Timber traditions affect bracing and post stock. Soviet and brutalist influences change rail mass, depth and shoes. Bauhaus, Constructivist and Streamline proportions stretch the lights horizontally. Art Deco adds stepped relief. Modern, high-tech, science-fiction and cyberpunk controls change screen height, blades and luminous guides. Sustainable design adds sloped shading. These effects can coexist with a fixed [cladding material](materials.ts).
- Assembly, bar, pane, leaf, fitting, dock and guard addresses descend from the positioned hall. Random samples use stable feature keys. The missing-light probability is brokenGlass + (1 − brokenGlass) × 0.67 × abandonment. An analogous panel probability uses 0.28 × abandonment². A missing bay loses its window and collision stock. Rust, absent lighting and occasional boards use separate samples. Finish batches retain the original semantic surface addresses.

## Cost and review

The work estimate is floors × bodies × (edge count − 4 + perimeter of the bounding rectangle / bayPitch). Thresholds at 35, 74 and 180 progressively cap pane grids at 5×3, 3×2, 2×1 and 1×1. The largest tier combines free runs into ribbon lights. These physical choices stay fixed across representations. Near retains fabrication details, courses and hardware. Mid simplifies relief and some large repeated sash sections. Far represents thin sash bars as individual quads. Every level keeps the same structural opening, glass loss, contact stock and access route. Construction time scales with the cells and applied lengths actually emitted, plus ordering the bounded frontage. The parent provider checks combined resource limits. Large cross-products can exceed the single-assembly budget.

At draft seed 71, measured facade-only counts before CPU buffer allocation were as follows. A box costs twelve triangles, a convex n-gon costs n−2. Records count distinct parts, surface slots and contact boxes together.

| Admitted controls, others default                                                | Records | Near triangles |    Mid |   Far |
| -------------------------------------------------------------------------------- | ------: | -------------: | -----: | ----: |
| Default                                                                          |   1,639 |         12,728 |  6,200 | 3,608 |
| Width 38, depth 22, gate height 4.8, four gates, two docks, secondary gates shut |   1,766 |         12,084 |  6,480 | 3,532 |
| Width 23, depth 28, two floors, Gothic 0.8, Victorian 0.75, medieval 0.3         |   2,931 |         24,200 | 14,516 | 8,318 |

Run `npx vitest run tests/unit/industrial-facade.test.ts` from the repository root. [Independent tests](../../../tests/unit/industrial-facade.test.ts) inspect physical stock across 100 profile combinations, test a closed gate against the same open-throat probe, reconstruct both ramp endpoints, check side rail clearance, compare physical contacts and surviving slots across levels and vary all sixteen architectural weights with fixed materials. The loading and Gothic cases were inspected in Babylon from four orthographic sides and perspective across all three levels with the [model viewer](../../../apps/client/gallery/rendering/index.ts). Whole-building evidence belongs to the [parent builder](README.md). These local measurements do not establish mobile performance, dynamic fracture or general World planning coverage.
