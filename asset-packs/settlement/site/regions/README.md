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

## World binding and replay

The regional edition is additive. Only a host which explicitly installs
`regionalSitePack` may authorize these new premises. A matching symbol name,
catalog lock alone, renderer request, or large survey rectangle is not a grant.
An ordinary survey still has **no** outside stock. This operation neither
creates additional role bindings nor repeats the contents of the old square.

Use `SiteSketch.frontages` with `siteDraft`, or the equivalent hard predicates
`regional:survey`, `regional:frontage`, `regional:levels`, `regional:palette`.
The example below describes the area on the west side of a site, in **signed,
half-open station coordinates**. It needs a continuing road on that side, not
a particular road ID or street preset.

```ts
frontages: [{
  id: "west",
  min: [-64, -8], end: [-2, 15],
  type: "site:Shelter", count: [2, 4], floors: [2, 3],
}]
```

The operation leaves the original square at `[0, size)²`; only local land is
charged for local population density. Volumes in the public command use metres
at the original pitch, Y from -64 to 256. The scope must be the tight envelope
of the square and all the supplied volumes. Gaps between them are **not**
eligible placement areas. Every new lot, entrance and its cut/fill apron must
fit wholly inside its zone and clear the old boundary halo. Intersecting zones,
unsupported retention amendments, missing roads, materialized foreign claims,
incompatible placements and outstanding reservations fail before publication.
The first edition is deliberately exclusive to one otherwise empty frame.
The lower-level planner also accepts independent station-box exclusions.
For both signed edges, [grant binding](binding.ts) checks the same projected
metres as the command envelope. Flooring a rounded station quotient can drop
an exactly fitting strip. [Jurisdiction tests](../../../../tests/integration/settlement/site-jurisdiction.test.ts)
exercise the exact endpoint, one station either side and a single pitch ULP
beyond it, including cold receipts and worker revalidation.

The shared worker proposes terrain and all new lots as a single result. The
writer measures every actual supplier at both detail levels, checks overall
type limits including retained placements, and verifies the construction
again at publication and cold recovery. The surface recipe keeps the exact
accepted `plan.districts` beside, **not inside**, `plan.placed`. A lot key
is derived from district ID, signed dry street station and entrance direction;
it never uses a worker, block residency order or array index. No search is
replayed on restore. See [gateway proofs](../../../../tests/integration/settlement/site-regional.test.ts).

## Signed materialization

The public [frontier](../../frontier.ts) needs the original stock registry
**and** the matching independent installation for signed recipes. A verified
sparse pad field is overlaid only after checking the unmodified terrain.
Every block samples the same apron; foundation geometry belongs only to its
signed home block. The street-side half-arm instead belongs to the dry
frontage hub, including when the lot lies across a block boundary.

The native cook streams the new owner's expected indexed corners and labels
against the authorized recipe. It checks both full road panels and cooks
each signed structure with a distinct body ID. A graded floor may tie the
earth at exactly the same elevation. The in-coverage body probe therefore
uses a face strictly above that tie, rather than treating a successful soil
hit as a house. Lack of an unambiguous elevated contact blocks this window,
not the legal zoning of a flush object. Readiness does not imply an open
door, a navigable interior or a new simulation actor. [Worker and Havok
tests](../../../../tests/integration/settlement/site-regional-packet.test.ts)
exercise independent replay on disjoint near and distant windows.
