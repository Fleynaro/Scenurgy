# Russia housing stock for urban hosts

[Russia pack](../README.md) · [Builder rules](../AGENTS.md)

The `@scenurgy/russia-pack/urban` entry exposes the architecture leaves without
loading the aggregate pack catalog, Cars gallery, or AutoSim. Trusted callers
can choose a family, call its sparse recipe decoder, and build its existing
Gallery card or SDK provider. Existing operation IDs, recipes, pins, and
material/geometry tiers are unchanged. The Gallery arrays contain native
builders, not pre-rendered models.

This directory owns **local asset measurements and composition inputs**.
World siting, grades and roads, courtyard furnishings, settlement context
and per-page residency stay with the generation/planning host. Audit
support/entry data independently from visible architecture: real wire
entries require actual navigable rooms. The sealed regional shells do not
supply such rooms, even where an exterior leaf and landing are usable in
Models.

- Khrushchyovka and Brezhnevka are fundamentally straight residential slabs.
  Repeating bays and stair cores are editable. Brezhnevka's alternating
  offset and shoulder projection are not a connected L-shaped floor plan.
- Stalinka already has a real joined L footprint via its optional pavilion
  and a return wing. The party walls are deliberate and exclude false
  windows. Historic wings vary the flanks at setbacks within the same
  depth, not a complete U courtyard by themselves.
- Izba, Civic, Historic and Church are the actual first-party buildings; their
  exported types retain their own tolerances, budgets, and controls.

See the [individual builders](../README.md#families) for measured photographs,
construction parameters, control/optical/physics limits, and scoped tests.

## Measure, then place

- Call `measureHousing({kind, params}, seed, signal)` only for selected decoded
  construction recipes, and cache by recipe + seed within a prepared job.
  The callback samples real Near, Mid, Far pieces without allocating any
  render buffers or altering support. A rotated prism's projected half size
  is `abs(R) × half-size`, the same stock transform as meshing. Do not resurvey
  every speculative parcel: dimensions such as section spans stay appropriate
  for the shortlist, actual envelope for final placement. The signed occupied
  bearings and reference foundations remain separate from visible extents.
- The +Z porch is discovered from a real Entrance assembly, all-LOD leaf IDs
  and supported Near stair/landing stock. The reported leaf plane, net usable
  threshold width, narrowest stair span, rise above grade, outward direction
  and exterior approach are independent of colours. Width reserves 20 mm
  per jamb and is capped by the narrowest tread. The route goes **toward**
  the stairs, ending clear of the treads, not through a sealed apartment.
  Short perpendicular access segments and offset benches belong in the town
  host; reserve the exterior corridor instead of guessing the porch centre.
- Give `planPanelCourt` an existing measurement for spine and at least one
  existing panel arm plus a 4–20 m shoulder gap. Facing +Z, the spine closes
  the back; the arms have exact quarter-turns and their entrance sides face
  inward. Left/right widths, heights, finishes and wear remain independent.
  The rule rejects overlap with any module's projections or exterior access
  clearance. Separate ground foundations require one flat site datum;
  courtyard ground, path surfacing, vegetation and transit are not supplied.
  The union AABB is a reservation aid, **never** a yard-blocking collider.
  For a genuinely party-walled L, use the existing Stalinka corner/return
  pins rather than combining touching amenity-rich façades.

Verification: [regional housing plan probes](../../../tests/integration/assets/russia-housing-layout.test.ts)
build real native card levels and compare their attributed geometry to the
calculated supports, entry widths and extents. Run
`npx vitest run tests/integration/assets/russia-housing-layout.test.ts`.
The [stock families](../README.md#families) link existing Babylon evidence;
installation in a generated Russian district needs a separate planner gate.

The cold [urban/parameters subpath](parameters.ts) exports only the individual
recipe decoders and [private-house appearance pins](../private-homes/README.md).
No Geometry/Card import is made by the planner-facing subpath.

`panelEntrances()` is the cold equivalent of the native panel porch layout,
exported from `urban/parameters`. The physical builders and the query share
section and stair dimensions. It supports exact road-facing pad starts
without allocating the confirming three-LOD survey for each candidate.
The [cold-vs-stock regression](../../../tests/integration/assets/russia-private-homes.test.ts)
checks recessed, extended, staggered and high-plinth porch stations.

The [mall](../shopping-centre/README.md#occupied-arcade) is available through
the [parameter port](parameters.ts) and [trusted cards](index.ts) for explicit
urban pins only. Its setback, multiple public thresholds and separate rear
service apron are outside automatic housing-lot design.

The [theatre](../theatre/README.md#occupied-theatre) also uses explicit commercial pins. Its origin lies at the door wall with the portico in positive Z.

The [high-rise](../skyscrapers/README.md#occupied-high-rise) uses a common
street podium with independent stair shafts. Its commercial placement is
explicit even for residential or hotel upper floors. Inspect large groups
in Models before attempting a budgeted lease.

The [Intercession Cathedral](../saint-basil/README.md#occupied-gallery) is available by explicit church pin. The native origin remains underneath the central octagon. Check both stairs and the detached bell stand when reserving clearance.
