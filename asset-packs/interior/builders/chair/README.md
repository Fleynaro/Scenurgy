# Joinery chair provider

[Interior pack](../../README.md) · [Asset SDK](../../../../packages/asset-sdk/README.md) · [Reference gallery](../../../../docs/images/README.md#7-pbr-materials-and-reusable-object-families)

[JoineryChairProvider](provider.ts) builds a wood frame with four load-bearing legs, a seat and four aprons, rear posts and a ladder or upholstered back. The optional seat and back padding belong to distinct semantic parts. The provider is stateless. Its constructor takes an exact authorized package manifest digest; `prepare` pins assigned shape parameters, keyed bevel variation, construction metadata and dependencies. `build` reconstructs the same stock profiles from that data. It uses the shared base bevel algorithm and never imports a renderer or asks another worker for geometry.

The [parameter schema](parameters.ts) defines defaults and bounded dimensions in metres. Frame width and depth measure the seat, seat height is the top of the sitting surface, and back height is above that surface. Lean is in radians toward the rear. `ladder` uses two chamfered slats and a top rail. `upholstered` uses a joined back panel and separate padded seat and back. Oak and walnut choose distinct appearance and density bindings. The deterministic bevel draw varies softly within the chosen family without changing the assigned dimensions, material, port IDs or placement. The local asset faces +Z and has its floor at Y=0.

Defaults apply to omitted controls. An explicitly supplied value must satisfy its declared scalar range or enumeration. A JSON null produces an invalid requirement with the affected parameter path.

[Stock construction](stock.ts) defines the member dimensions and rotated back geometry. Tilted posts and slats share an axis and move into the rear of the chair. Apron ends overlap their leg joinery. The [descriptor assembly](descriptor.ts) exposes stable part poses, exact slot bindings, opaque optical surfaces, a fixed sitting port and load demands at all four feet. Solid collision uses construction-aligned boxes with a conservative approximation of the bevels. The piece graph covers all stock, carries independently named cap slots and derives mass and centre of mass from analytic rounded solids. Actual damage execution, detached caps, optical ray checks and load qualification are runtime gates.

The finest LOD retains sampled bevels; the far LOD removes bevel curvature and keeps all members, attachments and identities. Its deviation bound comes from the distance between a sharp box corner and the corresponding rounded corner. Costs are measured before allocation. Budget exhaustion returns unknown and never drops supports or parts. Verification measures emitted geometry, physical contact positions, correspondence of slots and joins, footprint, seeded reproducibility and reduction in vertex and index work.

Run `npm exec vitest run tests/integration/assets/chair.test.ts` for the independent stock checks. Open [Studio](../../../../apps/studio/README.md), select **Joinery chair**, and use the five canonical camera choices. `npm run test:browser -- --grep "Studio reviews the actual chair"` produces a report and PNGs for both Chromium profiles. The seed is 1729. The ladder/oak and upholstered/walnut near variants and the upholstered far perspective were inspected. The review corrected repeating grain aliasing and an exposed floor edge. Furniture fit across rooms, certified load limits, articulated recline and soft dynamics remain separate capabilities.

See the [parent module](../README.md) for the installation and responsibility boundaries.

## Gallery reference

![Joinery chair: actual Models capture](gallery-reference.jpg)

Default editable preview rendered in Chromium/SwiftShader (`/models.html?model=interior%2Fjoinery-chair`): 8,232 display triangles. This is reference imagery, not a mobile measurement.

## Native Models review

![Joinery chair · Dining chair · native Babylon HD](context.jpg)

**Joinery chair · Dining chair** · 8,232 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
