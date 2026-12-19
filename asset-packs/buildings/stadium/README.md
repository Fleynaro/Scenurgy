# Stadium

The standalone Buildings provider generates an open-air stadium, not a
two-volume neighbourhood sports hall. Pitch, runoff, optional running track,
seating bowl, roof coverage and public promenade have independent controls.
The geometry and materials are procedural. Geometry detail is independent of
the material quality selected in Models.

## World placement and approach

Optional stadiums can be nominated in modern Russian and American cities
with a large enough surveyed site and a retained authored collector road.
A successful placement reserves its own land before local infill; it is not
a new requirement for every city, an occupied-house replacement or a reason
to clear a protected area. Unfit or unspecified sites can omit the venue.
The circus has its own provider and siting rules.

For an automatically placed, level modern Russian stadium, the public
approach can fit both the exterior concourse and the existing sidewalk.
The connector has physical support and does not move the stadium, reshape
the road or replace a standing terrace with a walk. Difficult or unsigned
contacts keep the ordinary approach. Explicit placements, American and
unspecified localities retain the earlier service treatment.

The native seed-1 test city connects the approach's full centre pedestrian
band (2.10 m) over a 14 m authored collector. Near, Mid and Far inspect the
actual exterior walking and ground triangles in the venue and road owners.
The test is not a citywide accessibility survey, a proof of player navigation,
or a venue placement in the Kama hillside example.

```sh
npx vitest run tests/integration/vector/shared-venues.test.ts \
  tests/integration/vector/russian-stadium-entry.test.ts
```
