# Contemporary district stock

[Regional policy](regional.ts) nominates the *first suitable use* of an
already measured address. It never generates a second grid. Required pins,
period reservations, river terraces, civic leases, fitted garden strips,
public paths and worksites keep their existing ownership. A rejected regional
candidate may use the next ordinary zoned option; an explicitly pinned
building cannot. Area boundaries are read under each building, not from its
page owner or the road across the street.

## Authoring

- Omit `region` to inherit, or choose `american` to restore the common offer
  inside another style. Without a declared region no extra stock participates
  in the unpinned draw. The initial Russian policy is for modern or
  unspecified era, not medieval, sci-fi or any future period.
- An omitted `centrality` uses the planner's existing distance score for
  this settlement. A nested `centrality: 0` is an explicit outer district.
  The independent `cost` axis influences maintenance, renewal and programme
  probabilities, not an assertion that a building period implies wealth.
  Setting `density` locally below the detached-house threshold makes a
  low-rise pocket even within another district.
- Corridor and block identities select housing campaigns. Each serviced
  plot still has independent opportunities for renewal and different
  paint lots. A patch of wooden homes or individually finished masonry
  cottages is more likely on secondary outskirts than at a civic junction.
  Dense quarters retain older walk-ups and larger lift blocks; established
  avenues favour masonry corners, public buildings and older mixed-use
  fronts. New apartments and other urban functions continue to use the
  common Buildings pack. No car, pedestrian or animal is required.

## Measured geometry

[Programme dimensions](../resolver/regional-stock.ts) use whole stair
sections and finite plinth, roof, shop and projection margins.
[Resolution](../resolver/regional.ts) runs the native decoder then the
selected building gallery's own projection via the building-only urban
port. It checks actual indexed bounds, not the nominal wall rectangle.
Final placement also checks the rotated, anchored corners against the
signed site. A turning masonry block has a street bar, a pavilion and an
inhabited return; the inside corner stays open. The horizon uses the
same decoded dimensions, offset, paint and opening rhythm; it is not
a physical shell or an entrance proof. Native neighbourhood geometry
currently selects the lower-cost distance schedule, not the Models macro
inspection tier.

[Panel entrances](panel.ts) use the supplier's real local stair axes and
exterior toe at ground. On suitable sites an unbroken asphalt walk lies
parallel to the block, with physically separate planted beds and paths
to one or two stair cores. An optional bench occupies a measured spare
bay, never an entrance passage. Tight plots keep plain public paving.
Play pairs use a separately reserved clear plot, not the carriageway.
The walk is pedestrian access, not a simulated motor lane.

## Verification

Run `tests/integration/vector/regional-stock.test.ts` and
`tests/unit/vector-catalog.test.ts`. Test a second drawing, a signed
boundary, explicit zero, an independent season, and malformed hard pins.
A cold skyline does not substitute for a packet or a rendered street.
See [the review plan](../../../docs/RUSSIAN_WORLD_STYLE_PLAN.md) for the
mixed and seasonal editor cases.
