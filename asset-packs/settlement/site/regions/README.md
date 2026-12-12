# Signed frontage planning

[Regional boundary](../frontier.ts) · [Spatial survey](../README.md) ·
[Tests](../../../../tests/integration/settlement/site-frontier.test.ts)

The [planner](index.ts) takes two independent inputs. A **host** supplies a pinned
`RegionalGrant` and the verified boundary graph. An **author** supplies disjoint
`FrontageZone` demands. A camera position, a pre-existing house and a rendered path
are not grants. This is a construction planner: its result alone does not write a
World, place a character, authorize an action or certify a native contact.

Coordinates are half-open signed rectangles of stations in the original survey pitch.
A functional type such as `site:Shelter` and a count interval suffice; a storey interval
or a regional palette can narrow the options. The solver searches actual dry street
landings, checks both construction tiers and reserves an entire graded pad and apron.
Original assigned roles never move or count as infill. Previously applicable type
ceilings include the proposed owners. The [readback](plots.ts) checks complete recipes,
counts, street bearings, reservations, high overhangs and vertical clearance without
using placement scores. A failed minimum produces no partially granted district.

Only the declared station areas are scanned: at most 16 zones, 16,384 stations in
total, 48 placements and one building per 8 × 8 detail block. There is no array for
the distance between regions. Water, other streets, excluded areas, the original
survey and its first halo are protected. This planner requires an actual existing
street port. It does not infer permission to construct through a closed boundary,
accept a flooded road outlet or create an independent city with a new road graph.
