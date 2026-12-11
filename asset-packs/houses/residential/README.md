# Residential construction

[Houses](../README.md) · [Provider contract](../../../packages/asset-sdk/README.md) · [Style composition](../../../docs/BUILDER_ARCHITECTURE_PLAN.md#31-style-blending)

[Parameters](parameters.ts) is the authoritative domain table. Each slider declares its label, default, inclusive limits, editor step and unit. The provider accepts intermediate continuous values between editor steps. Counts and packed sRGB colours are integers. The decoder fills absent fields, rejects unknown keys and freezes the resulting flat data. For example, `decodeHouse({ floors: 4, scifi: 0.65, gothic: 0.72, roof: "flat" })` keeps both independent influences and the explicit roof form. A request for half a storey fails. These weights are local artistic controls, with no global era selection or normalization.

[Draft](draft.ts) represents one right-handed, Y-up pass. The street faces +Z. The XZ origin sits between the exterior walls at grade, and finished storey i begins at plinth + i × storeyHeight. Full box extents are local to a piece, rotations act about its centre, and groups use absolute locations until conversion to the SDK parent frame. Each ID identifies one semantic feature, potentially built from multiple pieces. Keyed randomness prevents a removed shutter from changing wear on the opposite elevation.

**What if the input changes?** Width, depth, circulation, extension and material choices are independent of examples. An unseen narrow eight-storey hybrid must share the routing and aperture invariants of a one-storey cottage. Variations must not rely on gallery preset names. This family accepts an already selected local asset request, with no new scene-recognition path in the solver. The [unit tests](../../../tests/unit/house-parameters.test.ts) cover the wire boundary, fragment ordering and malformed domains.

## Apertures and circulation

The [interior layout](interior/README.md) reserves circulation, landing and partition contacts before the [facade pass](facade/README.md) places openings. The exterior can query only contact intervals even when the current level does not materialize the rooms. Disabled rooms contribute no intervals. The building front is always centred on its threshold.

Run `npx vitest run tests/unit/house-interior.test.ts tests/unit/house-facade.test.ts` to exercise the [traversal sweeps](../../../tests/unit/house-interior.test.ts) and [facade probes](../../../tests/unit/house-facade.test.ts), including the maximum floor count and a deliberately blocked entrance.

## Roof and mesh

The [roof geometry](roof/README.md) supplies pitched planes, gable infill, parapets and dormer openings. The [mesh writer](mesh.ts) measures a single draft, groups stock by finish and fills owned buffers. Oriented boxes use the same rotation as contact. A mirrored sheet reverses its triangle winding when its geometric normal points into the structure. Each finish retains a partition of its indices by part and slot. Validation covers the [profile matrix](../../../tests/unit/house-roof.test.ts), including ridge collapse at equal spans.
