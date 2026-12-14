# Exact local triangle surveys

[Generation spatial evidence](../README.md) · [Spatial contracts](../../../../docs/SPATIAL_LAYOUT_PLAN.md)

These queries operate on geometry. A caller supplies final indexed
Float32 positions, an explicit shared frame and its own candidate profile. The survey never chooses
an entity, changes a World, runs physics, rounds a coordinate or accepts a builder's labels as proof.

- [Physical access providers](../../../../asset-packs/settlement/specialists/access/geometry/README.md) independently join supported paving or a finite spanning deck to the same complete land/water survey. Both receive frame-space dimensions, never a scene or role label.
- [Mesh reader and clearance](mesh.ts) validate a bounded indexed stream and express its
  triangles in anchor-relative, exact half-millimetre ticks. Clip triangles against an axis-aligned
  clearance prism with integer homogeneous coordinates. A wall of zero thickness still matters. The same clipper can certify a closed XZ patch is level or never exceeds a specified elevation, including edges of neighboring slopes.
- [Planar coverage](coverage.ts) proves an entire oriented rectangular patch using the union
  of actual coplanar, correctly wound triangles. Merely touching an edge or adding duplicate areas
  does not fill a hole. Work is bounded per stream and per overlapping planar candidate set.
- [Walk-strip survey](strip.ts) composes the two queries without mixing owners or streams. Only
  the designated owner can prove a floor or riser; every owner in the frame can block the air
  envelope. The layout supplies the requested strip and remains responsible for route continuity.
- [Walk-joint survey](joint.ts) pairs two independently prepared mouths in one frame. A complete
  supporting half and a shared obstruction-free envelope are required on both indexed streams.
  A half-width offset, foreign frame, non-facing mouth or missing part cannot supply a join.
- [Grade-separated road survey](overpass.ts) checks both actual deck strips and vehicle
  clearance in one frame. Their XZ overlap creates no turn; an independently supported
  ramp or junction must supply any requested connection.
- [Planar ramp survey](ramp.ts) uses directed endpoint stations and an integral maximum
  grade. It projects ramp and clearance obstacles onto an exact rational-grade support
  frame. Both visible and native triangles must be present; landing joints, turns and
  retention are independently verified by their callers.
- [Directed road network](road-network.ts) uses verified level strips, ramps and junctions.
  It connects stable declared stations, not XZ intersections. Straight landings are
  measured against both owners. A junction owns its exact, outward-bound external edge
  ports and enables only its measured directed movements. [Road footprint claims](road-claims.ts)
  reject equal or intersecting elevations in overlapping travel interiors before headroom testing;
  lawful shared border edges remain available. Required and forbidden trips share one directed
  graph of measured arms, ramps and turns. A one-way ascent can satisfy the positive trip
  without admitting a reverse descent. A projected crossing alone certifies neither direction.
  Isolation only covers this complete bounded network, not a path outside it. Input is a local
  network proposal, not a city recipe or an authority grant.

The [hall route](../../../../apps/client/hall/route.ts) supplies its own treads, turns and clearance policy. Other
compositions may choose different planes or volumes without importing any hall-specific design.
Callers interpret `Missing`, `Budget`, and invalid mesh evidence separately from infeasibility.
The [hall adversarial tests](../../../../tests/integration/hall/hall-route.test.ts) include wrong winding,
nonintegral handoffs between faces, tangent caps and missing support. Run `npx vitest run tests/integration/hall/hall-route.test.ts`.

Use `@scenurgy/generation/routes/mesh` and `@scenurgy/generation/routes/coverage` from
trusted specialists. The reader admits at most 8,192 vertices and 4,096 faces per stream.
Support coordinates must fit ±128,000 ticks. Road clearance neighbours may lie at
opposite edges of the shared 128 m stock frame, so that query admits ±256,000 ticks
for obstruction sources only. It still validates every indexed vertex exactly;
coordinates outside that budget or off the lattice are rejected rather than discarded.
Planar coverage accepts up to 48
faces per patch. The caller bounds the number of queries and interprets evidence in the
original frame. [Mesh witness sealing](../mesh-witness.ts) snapshots the same indexed
streams at publication. All operations are CPU-only and retain no renderer or World handles.

The [access survey](../../../../tests/integration/spatial/access-survey.test.ts) verifies both
water clearance and whole support. The [crossing route](../../../../tests/integration/crossing/crossing-route.test.ts)
adds separate joints and a bounded swept corridor. Run `npm exec vitest run tests/integration/crossing/crossing-route.test.ts tests/integration/spatial/access-survey.test.ts`.

[Cardinal road junction survey](road-junction.ts) verifies a level pad's entire turning
area and overhead in both materializations before confirming requested directed movements.
Perpendicular centre strips do not by themselves prove an open turning corner. Exact
edge ports are checked in the pad frame; exterior arms and a vehicle's steering radius
are separate contracts.

### Curved grade surface and mouths

[Curved strip evidence](curved-strip.ts) reads the actual bare swept slab
and two separate adjoining terminal owners. Both visible and native indexed
streams must provide every oriented triangle of every convex, non-overlapping
chord bay and the full matching edge at each terminal. Each terminal's
prepared mesh must live in the opposing vertical half-space. Provider
metadata or one centre hit does not supply either edge. A strict outward
ownership read and an inward continuation beyond the measured edge are
still the later route planner's responsibility.

The continuous minimum lateral width and distance from the inner rail to the
declared pivot are computed on the actual chord edges, not just at
stations. Each floor triangle's maximum directional gradient is bounded
independently. Coordinates are decoded as exact Float32 dyadics so an
arbitrarily oriented cut is not rounded onto the existing cardinal lattice.
Clearance clips each actual observed face against the closed projected floor
triangle and the open sloping headroom band. A wall exactly on an interior
diagonal or station cannot evade this check. The bounded observations have
at most 60 bays, 8 contributors and 3,072 decoded faces per stream; exact
narrow-phase work is capped across both streams.

This is **detached surface evidence**. It does not prove an unobserved
solid is absent, approve loss of retained pavement, find the subsurface or
certify footing contact/load. A World curved ramp still needs source/land
authority, full curved base contact or placed supporting owners, and
the exact atomic writer/replay. The [Routes held-outs](../../../../tests/integration/spatial/native-curve-measurement.test.ts)
include opposite bends and non-cardinal joins, plus native-only geometry,
insufficient radius, width and grade controls. Havok reads both real
materials at the inside/outside strips; no browser or performance release
claim is included.

For a single attached branch, the same strip kernel can inspect one
authenticated owner at the chosen boundary and leave the opposite end
unknown. Its partial result is **MeasuredIncident**, not a two-ended
passage. The new slab and any selected bearing bodies are independently
tested in the complementary exact half-space as well as the old pavement:
adjacent caps may meet, but a sloping soffit or footing may not extend into
the retained pavement. The host accounts for all retained occupancy.
