# Fortified composition: whole-district survey and signed observers

[Native stock](../../../buildings/fortification/README.md) defines the actual
wall-walk, arches, collars and their contact triangles. The standalone survey fits and addresses
those pieces. The [district lease](lease.ts) binds them to the existing
Editor road, house stock, native owner and [distant silhouette](outline.ts).

1. Give `planFortified` the **whole** buildable district polygon, its
   stable ID, seed, an occupied-reservations view and the same terrain
   sampler used to issue nearby streets. A page crop is not this input.
   Provide both named contours for authored belts. The function validates
   and canonicalizes their winding/indexing but does not move a single
   vertex; an invalid authored enclosure never falls back to an inferred
   one. Without contours it tries at most three bounded miter inset profiles,
   based on the actual outline, face grade and keyed variation. It keeps an
   intervening court clear instead of making two independently jittered rings.
2. Give it an eligible existing approach from outside both walls to inside
   the inner wall. Parallel segments, two crossings of the same belt, a
   crossing on an unusably short face or a skew gate are honest refusals.
   Split points on a straight throat remain source vertices; no synthetic
   shortcut, dug tunnel, extra overpass or arbitrary rotated stock repairs
   an unsuitable approach. An authored bent segment between the portals
   is permitted if both civil clearances and the surface grade fit.
3. Use `pieces` as stable world-space requests. Port positions and normals
   are from the builder itself, transformed without quantizing. Distinct
   sockets must meet to 1 µm in the native survey. Angular towers stand on
   level foundations; long curtains split in arclength (at most 46 m per
   stock when possible). Both their deck and their foundation track the
   terrain independently. Native grade and footprint rejections fail closed.
4. Reserve `reservations` before cottage, fixture or vegetation placement.
   `court.excludesLot(bounds)` additionally excludes the inter-belt strip.
   This reserves space for circulation, not a navigation mesh for every
   cobble or side path. Check ownership from the position provided, using
   the same whole plan for both signed neighbours. Never hook it to a
   per-page random draw. Optional unrelated page overlays do not own the
   fitted contour. Use `road.points` to locate the verified centreline
   connections and the world's actual grade service between these knots;
   the original approach is also returned separately in `road.source`.
5. If the consumer installs collision, call `fortifiedContact(piece)` for
   the exact **local** triangles and their single world transform. The
   conservative claims or whole-building boxes are **not** colliders.
   Gate openings share the original track line and choose threshold grade
   from `roadY` (default: sampled ground + 8 cm). Heights, shoulder
   samplings and reserved approach widths are checked after both gates.
   The separate above-street walkway makes a closed circuit; no interior
   guardroom simulation or vertical boarding route is claimed.

This preflight accepts only 4–24 outline vertices per belt and one bounded
public approach, with smaller probes along longitudinal and transverse grade.
The bounds protect work from continental contours. Resolver failure never
publishes half of an enclosure. Negative proofs intentionally cover blocked
branches, wetlands and abrupt slope. The integration spec measures both
native vaults at all render tiers, matches every adjoining walk and checks
authored and inferred geometry under signed observer coordinates; the last
check is a canonical owner rehearsal rather than a streamed UI test.

## Link the editor drawing

On a medieval City or District, choose **Enclosure → Gate approach**.
Select a 2.5–6.35 m road entering both circuits once and perpendicularly.
The approach and district must fit in an 860 m local survey. A maximum of
twelve districts may opt in. Leave both contours on Auto, or draw two
Context polygons and name both. Context axes still apply normally.
For example, the property on the city in **Double-wall Borough** is:

```json
{ "enclosure": { "approach": "South-ascent", "outer": "Low-trace", "inner": "High-trace" } }
```

The approach belongs to this district alone. Removing the property
disables the circuits; it does not delete the drawn street or context
areas. Broken pairs, incompatible eras under the masonry, another road
piercing the court, flood and fit conflicts report an issue instead of
silently replacing an authored contour. The compact court reserve uses
trapezoid bands, not one filled district rectangle. The planner does not
infer motor traffic, actors or physics from these placement claims.

The linked gate receives the declared public road width as
`throughWidth`. Only the two shoulder strips are stone thresholds.
The street must supply the opening's central support. Compare
[production page tests](../../../../tests/integration/vector/enclosure.test.ts)
and [editor smoke](../../../../tests/browser/enclosure.spec.ts) with the
[independent survey](../../../../tests/integration/vector/medieval-fortified-plan.test.ts).
The two signed examples and their limitations are described in
[the settlement report](../../../../docs/MEDIEVAL_SETTLEMENTS_HANDOFF.md#fortified-town).
