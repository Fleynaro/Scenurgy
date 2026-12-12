# Apartments

[Buildings](../README.md) · [Provider requirements](../AGENTS.md) · [Architectural references](references.md) · [Asset SDK](../../../packages/asset-sdk/README.md)

The [apartment domain](parameters.ts) describes one multi-unit building. It accepts sparse assignments, rejects unknown fields and explicit invalid values, and freezes every admitted scalar in a complete recipe. The same tables describe the grouped inspector fields and the model prompt domains. All distances are local metres, rotations are degrees, counts are integral, packed colours are sRGB and each architectural influence has its own continuous weight in [0, 1]. A slider step describes the editor, so continuous pins such as 0.731 are valid.

The shared invariant is a protected upright circulation core inside a variable floor outline. A rotated Gothic tower mixed with Soviet panel construction needs the same clear route as a plain rectangular walk-up. A lower-detail display must leave that physical route intact. No preset label participates in the algorithms.

Run `npx vitest run tests/unit/apartment-parameters.test.ts` to check the [admission boundary](../../../tests/unit/apartment-parameters.test.ts), including contradictory values and mixed controls.

[Circulation](interior/README.md) reserves the stairwell and optional lift before placing units or dividing a facade into bays.

[Facade](facade/README.md) builds the outside wall from the complement of its apertures. Partition stops and entrance clearances take precedence over decorative spacing.

[Materials](materials.ts) selects automatic cladding by its strongest influence over 0.5, defaulting to plaster. Six sRGB paint roles blend before surface wear. Roughness increases as lights dim, independently of optical glass transmission.

[Massing](massing.ts) arranges individually entered sections. A clockwise superellipse supports softly rounded and circular plans. A half-space fit expands occupied floors where taper or rotation would otherwise clip a stair or private hall.

[Slabs](slab.ts) cover the convex hull of the floor below and the floor above. Vertical wells are subtracted before extracting surface polygons or contact strips. The [slab tests](../../../tests/unit/apartment-slabs.test.ts) compare polygon area with both reservations removed and independently test contact overlap.

[The 36 editable recipes](examples.ts) span different heights, eras, wing combinations, exposures and conditions. The [material and preset tests](../../../tests/unit/apartment-materials.test.ts) check their domains.

[Extensions](annex.ts) place a studio, winter garden or arcaded walk on the west flank. When a curved wall or a side entrance would break that connection, an independent fourth wall closes the extension across an access lane. The [entry probes](../../../tests/unit/apartment-annex.test.ts) check both configurations.

[Roofs](crown.ts) join offset rings on the displaced top profile. The auto rule selects one structural profile while the weights independently influence eaves, rise, tiers, exposed ridge, collector banks and lantern. The [roof tests](../../../tests/unit/apartment-crown.test.ts) exercise rotated and curved tops.

[Survey](survey.ts) builds the selected level in section-local metres, then rotates the entire schedule into site space. The same rigid transform applies to directed sheets, normals, semantic datums, oriented solids and access ports. Adjacent sections blank the overlapping facade interval. [Variation](variation.ts) derives independent feature noise from the scoped seed.

## Worker

[The entry point](index.ts) links the stateless [ApartmentsBuilder](builder.ts) to the installed catalog. [Preparation](construction.ts) pins the reference contact inventory, all surviving surface identifiers and the three measured geometry budgets. Calling build materializes exactly one level. A new demand has no authority to remove a roof, stairs or an entrance from a resident building. The operation requires a level support site, carries one required entry per accessible main section and declares static, non-fracturing construction. All part positions are relative to their owner. Contact orientations use the same rotation as the visual stock. Scope failure returns a rejected assignment. Unknown detail levels, resource exhaustion and cancellation stay distinct.
