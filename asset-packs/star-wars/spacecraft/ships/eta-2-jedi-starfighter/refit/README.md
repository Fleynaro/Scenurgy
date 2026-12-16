# Actis inspection fittings

[Eta-2 builder and visual checks](../README.md) · [Spacecraft](../../../README.md) · [Shared berth contract](../../../shared/astromech-well.ts)

This is the **Models** edition of the existing Eta-2, not a second vehicle or a new World installation. The [card](../gallery.ts) admits the airframe and optional resident separately. [Controls](controls.ts) reuse the base dimension checks, reject unknown settings and seal the additional fittings as a different design. [ActisInspectionBuilder](provider.ts) runs the same prepare → replay decode → bounded two-pass geometry → SDK validation path as the other small craft. One worker job retains only the installation digest. No actor, GPU resources or live state enter the recipe.

## From the planform to the seat

- [Foils](foils.ts) use two independent angles in degrees. In the local +Z-forward frame the shaft follows the wing slope. Normalize its tangent, construct the perpendicular rise direction, then rotate **both** chord and face normal. Rim, radiator channels and contact proxy use that basis. Chord limits come from the available vertical distance to the deck before rotation, not from the requested angle.
- [Berth](berth.ts) cuts the sloping wing skins, paint masks and seams by four half-planes. At each plane the rejected polygon is emitted exactly once and the remaining convex fragment continues. A tiny area tolerance rejects collinear slivers. The walls and sole plate define a real through-cut; the removable shoulder cap is only fitted after assembly. Its circular edge is above the stationary shoulders. The roof of the well is not a substitute droid.
- [Pilot station](pilot.ts) locates the cushion, eye and entry in drawing coordinates. The paired controls, illuminated panels, pedals and cockpit wall lining have independent optical owners. Seat travel moves the pilot and backrest together, but the fixed instrument banks do not follow the seat.
- [Construction](../construction.ts) supplies stable physical parts and attachment poses independently of visual detail. The outer skin uses smooth analytic normals and fewer samples on the refit to make room for the separate [resident](../../../shared/astromech-bay.ts). The asset is a static inspection pose: a free optical path is not a navigation or character-fit certificate.

There is no unbounded search. Each cut costs a fixed number of half-planes on a quad, hinge and cushion loops have bounded control domains, and surface production is linear in requested triangles. The provider rejects insufficient budgets and wrong or incomplete replay editions. The resident is a separate material/geometry projection, not part of the durable aircraft payload.

## Validation

The [integration tests](../../../../../../tests/integration/assets/eta-2-jedi-starfighter.test.ts) exercise the actual provider through the registry and the shipping Models entry point. They probe the floor at nine positions on both shoulders at each LOD, test the contact datum of R2–R9 at mixed scales, and compare pairwise distances between rotated vertices at 0°, 42° and 90°. See the [review plan](review.json) and [reproduction commands](../README.md#review-and-regeneration). The original resident-free v1 hangar recipe remains covered separately.

## Refined inspection silhouette

The second Models inspection edition follows the broad shoulders and short,
concave fore-tines of the [Databank Eta-2](https://www.starwars.com/databank/eta-2-jedi-starfighter).
The supplied fan derivative is a dimensional/silhouette reference only.
The nine sections are independently authored controls; no source polygon,
UV, texture or image was embedded. A single shoulder beam value sets
station width and the moving hinge, while the station solver still owns
the conservative contact boxes and fixed-width removable astromech well.
The historical v1 World recipe retains its previous geometry and envelope.
