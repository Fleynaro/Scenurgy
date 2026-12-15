# Apartment wall construction

[Apartment provider](../README.md) · [Building rules](../../AGENTS.md) · [Asset SDK](../../../../packages/asset-sdk/README.md)

[facade](index.ts) handles one directed edge of a storey. The request-local [draft](../../houses/draft.ts) retains semantic owners and physical stock. The enclosing provider owns placement, loading, registration, ledges, material bindings, attachments and resource checks. The helper has no scene state, per-frame work or builder registration of its own.

## Frame and aperture contract

The plan sends X,Z endpoints A and B on the inside finish, a floor ordinal, optional wall contacts and a ground entrance. The outward normal is the unit tangent rotated through a positive quarter turn in plan. Stations start at A, vertical coordinates at the finished floor and recesses are negative relative to the outer skin. All dimensions are metres. A run of zero length is invalid. Terminal piers extend one wall thickness across the joint. This closes square and obtuse corners with overlapping stock, not a mitred masonry simulation.

[wall.ts](wall.ts) sorts and unions protected intervals around partitions and the fully open doorway. Free spans shorter than 900 mm remain solid. Each longer span fits a whole number of modules at the requested density. Glazing and curtain wall controls change width and height while retaining a narrow structural reveal. The sweep in [index.ts](index.ts) takes the complement of these holes, with no wall passing behind a pane. [Joinery](joinery.ts) uses a shared [stroke alphabet](../../commercial/facade/lettering.ts) on the existing hood above an active ground-floor tenant. Private entries keep their meeting stiles and pulls without a business plaque. At abandonment 0.8 or greater the plaque is removed. Restaurant windows use dining stock and store entrances use counters while the flats above retain the residential programme. [joinery.ts](joinery.ts) installs window units, contact glass and an entrance with two leaves folded clear when the interior is enabled. Abandonment monotonically increases the probability of missing glazing. Weathered boards are cosmetic and have no promised collision or fracture behavior.

## Identity and cost

Wall, window and door assemblies own labelled child members including glass, frames, hardware and applied trim. Assemblies use wing, floor, edge and opening addresses independent of tessellation. Consult the [control schema](../parameters.ts) for units, ranges and defaults. One three-metre module per estimated perimeter length across all floors is the common work estimate. Above 135, 265 and 650 estimated modules the provider widens the pitch, joins cast wall sections and eventually uses a continuous ribbon light per unblocked span. These choices are fixed for the recipe. Visual level 0 includes detailed profiles and hardware, level 1 thins the sash grid, level 2 retains the main openings and a sparse grid. All share the same structural contacts.

For C contacts and B fitted modules, station planning takes O(C log C + B) time and O(C + B) transient memory. The mesh and surface cost additionally scales with the number of emitted lengths. The parent provider checks the actual combined SDK budgets. The architecture is static and supplies no door animation or dynamic fracture.

## Verification

Run `npm exec vitest run tests/unit/apartment-facade.test.ts` from the repository root. The [independent probes](../../../../tests/unit/apartment-facade.test.ts) project actual output onto oblique station axes across 100 controls, compare contact boxes and slot identity across levels and inspect an asymmetric clear doorway. The parent provider owns combined scene captures and end-to-end SDK validation.

## Projecting assemblies

[projections.ts](projections.ts) apportions eligible cuts to splayed oriels, balconies and glazed loggias. The three frequencies occupy disjoint intervals on a seeded horizontal sequence. If they sum above one, only their relative proportions can fit. Grade and narrow rooms cannot accommodate suspended access decks. Full or partial shared boundaries arrive as blocked station intervals. No window is allocated in those spans.

Balcony access reaches the finished floor and preserves at least 850 mm of open passage beside a fixed full-height sidelight when the plan is enabled. Open balconies can acquire a glazed enclosure according to `balconyGlass`. Loggias have full side walls and a screen set back from the outer edge. Their enclosure occupies the projecting slab, leaving the room plan intact. A bay retains the spandrel and moves the outer pane out, joining it to two oblique pieces of contact glass. Convex soffits, face bands and corbels complete the oriel. Visual simplification retains the apron, glass, deck, guard contacts and loggia cheeks. Fine grilles are visual stock, with collision on the cap and solid infill where present. No structural strength or regulatory compliance is implied.

## Style composition

[ornament.ts](ornament.ts) fits each hood, shutter, casing, solar shade and pier detail to its own aperture. Classical and Haussmann weights thicken pilasters, Art Deco adds steps and fillets, panel construction reveals its joints, and timber preferences influence ties and braces. Roman, Russian revival, Art Nouveau and Gothic weights contribute to a hood mould. Each chord endpoint lies on a half-ellipse blended toward a pointed profile. The hood is relief around a rectangular glazed opening, not a vaulted structural arch. The terrace, industrial and Asian influences adjust shading and grille density. A fin can carry a light strip even under a historical cornice. These features respond to independent weights, with competition only for the same limited half-pier. See [reference studies](../references.md).

In the tallest tier an extended assembly uses a single precast balcony shell, continuous wraparound infill and a room-scale grid of deep ribs. The primary ribs survive at distance. Fine muntins, grille bars and shallow relief disappear before structural elements. The assembly cost is seed- and geometry-dependent. For a rectangular 21 × 14 m perimeter with seed 24, no rooms and the ordinary projection frequencies, 100 storeys used 7,579 facade records in a standalone draft. This counts unique parts including assemblies, finish slots and contact boxes. It excludes the rest of the building. The separate 100-storey curtain probe checks retained ribs at height and slot identity at all three levels.

## Distant silhouettes

Above the street storey, the two largest tiers at Far can show the outside surface of each actual wall section, window, screen and rail as an oriented quad. They still preserve the aperture decomposition and never insert an opaque billboard behind glass. Side returns use signed tangent normals. The opening glass moves forward by its reveal distance to meet these sheets without a visible seam. The beam and deck volumes, entry throat, floor-level gaps and individual labels survive. The authoritative contact boxes always come from Near. These far exterior surfaces omit inside reveals and cannot be used to inspect room interiors.

A ribbon spanning N rooms takes N minus one full pitches plus one normal light width. The intermediate opaque ribs consume the remaining wall fraction. For tall fins the pitch approaches the room pitch, and a blade's lens crosses the outside edge of the slab up to the next floor. The crest stays readable at distance even when intermediate rails disappear.
