# Workday frontage in service and industrial districts

[Urban generation](README.md) · [Native site fitter](workday-frontage.ts) ·
[Signatures and geometry tests](../../../tests/integration/vector/russian-workday-frontage.test.ts)

A district needs ordinary pedestrian destinations as well as loading yards.
This optional planner fits a supply-and-collection shop or a small shift café
on a vacant signed walkable bank. It has no separate road planner, generated
parking lot, delivery cut, or new asset registration. The shop uses the native
commercial builder with Cyrillic lettering and a collection rack; the café
uses a different frontage and outdoor break bay. Name and stock are derived
independently from local job catchment, street section and seed.

A prior compatible shop keeps its site if its real envelope works at either
native representation end. An authored pin, industrial building/logistics
compound, protected land, housing, recreational court, disallowed use,
graded or wet ground, or missing sidewalk receives no fallback. At least
one neighbouring potentially occupied industrial address in the same
walkable district must supply the demand. This does not simulate jobs,
retail sales, seating occupancy, or powered door state.

Resolve the commercial shell before leasing its exterior. The building’s
real portal has a zero-height frame, and the measured envelope union across
three LODs decides where the approach begins. The path and protected side
bay share exact native paving seams; the 1.55 m final join meets an existing
same-elevation public footway. Every offered actor uses the same signed
owner, and a failed load restores the old site rather than installing
a generic pad without a doorway. Far drops detailing, not the address.

The integration fixtures use seeds 1 and 3 with different access streets.
They check structural programme selections, footprint/LOD stability,
indexed thresholds and sidewalk contact, explicit zero and optional-stock
refusal without changing roads or existing industrial uses.

## Separate crew doors in compact workshop courts

A compact industrial court may retain its old goods entrance and gain a
separate pedestrian gate with a continuous staff walk. The existing van
crossing and its frontage do not move. The hall's outer door, both gaps of
the required fence, and the physical walk to the native sidewalk must agree
before any of the package is published. A warehouse keeps bearing-supported
loads on the other bank; a workshop keeps the extractor and control cabinet
there instead. The unchanged centre lane remains available for vehicles.

Use the same certified stock on a suitable inferred work street inside a
drawn city. Mature trees, unapproved land, an explicit zero industrial
control, active held frontages and unsuitable geometry do not move. Where
either the staff/yard link or the complete enclosure fails, keep the
previous workshop and its own earlier operational stock. There are no
vehicle spawns and no new street cuts.

[Native contact tests](../../../tests/integration/vector/russian-compact-staff-workyards.test.ts)
measure the working route, gate triangles, separate materials and the unchanged
motor approach in both the inferred River Town and Industrial Tram Campus
examples as Near, Mid and Far detail levels change.
