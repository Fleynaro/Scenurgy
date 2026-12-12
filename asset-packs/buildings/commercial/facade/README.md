# Commercial elevations

[Commercial building](../README.md) · [Building rules](../../AGENTS.md) · [Construction contract](../../../../packages/asset-sdk/README.md)

This is a local geometry operation within the building provider. Floor massing supplies the directed straight edges of a clockwise inner perimeter. The floor plan owns its partition contacts and clear entry and link stations. The elevation uses those constraints to fit and label stock in the per-request [draft](../../houses/draft.ts). It owns no renderer resources, persistent state, scene rules or separate provider registration.

## Controls

[controls.ts](controls.ts) supplies the same defaults and domains to the recipe validator and editor. The unitless controls range from zero to one. Glazing changes opening size, rhythm changes pitch, curtain wall changes the balance of opaque wall and shared glazing, and storefront lowers the street sill. The profile selector admits automatic style influence, punched openings, ribbons, round and pointed heads, and lattice. Frame depth and mullions control joinery. Signage, canopy, awnings and columns articulate the public frontage. Ornament, bands, fins, bracing and screens affect the secondary structure. Numerical defaults are declared once in the schema.

A wall uses metres. Horizontal station increases along the supplied segment, elevation starts at the finished floor, and positive depth is outward from the exterior skin. Apertures and their contacts must agree across visual levels. A link to another building requires the full door clearance without any projecting street fixtures. The building owns global admission, material bindings, support, attachment, collider and resource checks. Static fittings do not imply an opening action, structural certification or an operating shop.

## Apertures and contact

[facade](index.ts) establishes the [station chart](wall.ts). For a unit plan tangent (x,z) the exterior vector is (−z,x). A station u is relative to the first plan point. The depth origin is already one wall thickness outward. Wall height excludes the same [220 mm slab](../../apartments/interior/plan.ts) as the interior. Sorting the partition ends with a 40 mm lining allowance and sweeping a running maximum handles duplicates and overlapping intervals. A 100 mm corner reserve and terminal piers extending a wall thickness close regular and obtuse joints. Short spans under 900 mm remain opaque. A zero-length edge, overlapping partition and entrance, or two public openings at the same address are errors.

Only the complement of the sorted holes becomes contact stock. The [entrance](entrance.ts) admits two 60 mm leaves, folded through 90° outside a 2.25 m throat for accessible recipes. An exterior-only building retains closed leaves. A bridge opening has neither leaves nor extruding trim. [Glazing](glazing.ts) uses distinct 24 mm sheets, continuous frame extrusions and applied bars. Broken panes are absent from physical and optical construction. Boards can cover smaller holes as visual repairs. Abandonment samples are stable per feature, independent of traversal order.

The workload is estimated before assigning any visual level. Above 130 estimated three-metre bays the building uses larger wall panels. Above 280, one continuous glazing unit fits each free span, with at most ten principal ribs and eleven internal divisions. A partition or entrance still breaks a run. Near retains internal rails and hinges, Medium removes secondary detail, and Far retains the opening, glass, principal ribs and leaves. Geometric work is linear in emitted stock plus sorting the contact intervals. The enclosing provider measures the full product against SDK budgets. In particular, a many-sided building with many floors can still exceed admission limits.

## What if?

A skew display wall with unsorted partitions and an upper bridge opening use the same directed station sweep. Moving a partition into the protected entrance fails the local check. No provider ID, purpose, fixture or seed selects a wall algorithm. Installing an alternative building provider leaves this local operation and the semantic solver unchanged. Independent registration, gallery imagery and complete product verification belong to the parent provider.

Run `npm exec vitest run tests/unit/commercial-facade.test.ts` from the repository root. The [probes](../../../../tests/unit/commercial-facade.test.ts) measure opaque and glazed areas on 100 rotated segments, check the public clearance, verify flush bridge walls and distinguish a blank panel from damage.

## Street fixtures

[frontage.ts](frontage.ts) fits a canopy or a column-supported entablature on the entry wall. Each tapered shaft is a ring of ruled quads with 24, 12 or 8 sides by visual level. The collision proxy consists of a square foot and an inscribed shaft core. The clearance probe measures the actual foot locations and the cap-to-entablature joint. Capitals, lights, signs, awnings and trim are static visual stock. A failed lamp loses its luminous lens. The light finish is emissive geometry without a scene light source.

[sign.ts](sign.ts) fits the uppercase use label to the available plate with a small stroke alphabet. The sign control at zero removes both plate and lettering. There is no free-text input. Near and Medium retain addressable letters. Far retains the plate. The canopy span reserves the same width on both neighbouring awnings, even on an unusually low shop. Under a colonnade the common roof supersedes the individual awnings. [Regression tests](../../../../tests/unit/commercial-facade.test.ts) cover this interference and loss of the sign and lamps.

An isolated Babylon WebGL2 close-up used seed 9 on a 22 m two-level edge with a central entrance, a blank background and camera at (−3, 2.15, 8.5) looking at (0, 2.15, 0). With a 3.2 m storey, full storefront and signage, canopy 0.28 and awnings 0.74, the initial valance overlapped the first and last letters of EXHIBITION. The re-rendered plate is clear. The enclosing provider owns the canonical whole-building views. This wall study does not establish a traversal route or device performance.

## Profiles and secondary structure

[arch.ts](arch.ts) fits a round or lancet daylight opening to each principal light. A circle parameter supplies the rise and the horizontal cosine station. Mixing that rise with a piecewise linear peak forms a pointed head. Vertical strips fill the shoulders above the intrados. Each curved outline has an even number of chords to retain the apex. Near includes the underside of the rebate and an interior return where relevant. The rectangular sealed glazing and its contact continue behind these opaque shoulders. There is no vaulted load-bearing structure or separate intrados collision. An automatic profile reads the historical influences, while a pinned profile takes precedence. A bridge always uses a flush rectangular fitting.

[relief.ts](relief.ts) works on the same subdivisions as [glazing](glazing.ts). Vertical fins and applied pilasters take the pier space. Layered inlays and stepped capitals contribute to the Deco profile. The horizontal trim spans opaque panels too. Triangular sun shades project radially from a rectangular attachment perimeter, with four leaves at Medium and eight at Near. Tropical, Japanese and ecological influences use a bank of timber blades instead. The metal truss stands proud of the screen tips, unlike half-timbered braces which follow the edges of the infill. These are static exterior treatments with no engineering load claim.

Isolated Babylon inspection at seed 9 covered a round-headed portico, a lancet elevation, a Deco frame, a folded screen and a medieval lattice shop. A second pass moved diagonal framing out of the timber lights, placed truss gussets beyond the screen projection and removed conflicting straight transoms from the fanlights. The profile and screen probes in the [unit suite](../../../../tests/unit/commercial-facade.test.ts) measure the resulting shapes.
