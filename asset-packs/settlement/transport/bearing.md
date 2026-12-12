# Registered road bearings

[Road structures](README.md) · [Provider and measurement](bearing.ts) · [Integration probes](../../../tests/integration/spatial/road-bearing.test.ts)

## Use and limits

A road planner supplies a serializable `RoadBearingRequest`. Call
`buildRoadBearing(request, level)` to materialize a proposal, not a certificate.
Then `verifyRoadBearing(request, proposal, { deck, foundation, clearances })`
checks a local load path against the **installed** buffers. Supply each contributor's
durable ID, frame, indexed geometry and collision. The deck may be the
[regular stock](planar-deck.ts) with its registered ID. The lower witness is
either an actual soil patch or a separately authorized foundation surface.
A field height, a support count or a coincident name is never evidence.

- Use right-handed XYZ, +Y up. The recipe uses signed frame-local millimetres;
  output positions and port poses use metres in the same frame. IDs of frame,
  bearing, deck and foundation must all be distinct. Pins belong to the caller.
- `fromMm` and `toMm` are midpoints of the transverse edges of the
  **underside contact**, not the elevated driving surface. They can delimit
  a sub-run offset across the road. They may run along ±X or ±Z; the cap
  follows the signed grade. Example: a 375 mm thick lane at heights 6375 and
  6625 mm over the shoe needs contact heights 6000 and 6250, not 6375 and 6625.
- Construction uses a 125 mm lattice. Keep all endpoints and footprint edges in
  ±64 m. Run 750–12000 mm; full `widthMm` 750–16000 in 250 mm steps;
  absolute rise ≤ run. Height above horizontal `groundMm` at either end
  must be 1625–48000 mm. These are geometric stock limits, **not** grades,
  load ratings, maximum spans or claims of geotechnical suitability.
- The planner retains survey admission, easements, prior publication and
  ownership checks, resolves terrain/pad extraction, certifies the road above,
  budgets bearing spacing and checks other routes against the installed shape.
  This check neither approves a span on its own nor registers new World stock.
  Preserve rejection (including budget refusal) as missing evidence, not
  proof that no alternative exists.

## Construction and evidence

The rectangular footing and top seat share the contact projection. Both include
250 mm solid flanges; a 250 mm transition leads to each side of the core.
A column recedes on both axes, an abutment retains its full transverse wall.
Near detail adds two 250 mm cast collars. Mid detail keeps the two-stage
bevels. Far detail rules the bevels directly onto the web. One flat-normal
triplanar batch per requested level carries seven disjoint semantic ranges:
grout bedding, footing, haunch, column or abutment, corbel, steel cap and
soffit seat. The core owns the transitions, the terminal faces belong to
the respective flanges. The two mandatory attachment ports turn +Y toward
the measured outward normals. Their positions have zero slack. No force
or fracture capability is inferred.

| Level | Draw vertices | Triangles | Raw draw bytes | Deviation bound |
| --- | ---: | ---: | ---: | ---: |
| 0 | 184 | 92 | 4968 | 0 |
| 1 | 120 | 60 | 3240 | 177 mm |
| 2 | 88 | 44 | 2376 | 180 mm |

Each missing detail differs by at most 125 mm per horizontal axis at equal
height, hence √2 × 125 mm < 177 mm. Collision always uses the near silhouette,
48 welded vertices, 92 triangles, 1128 raw bytes, alternate diagonals and no
internal faces. Near-geometry and collision align **without** using triangle
indices as semantic identity. On the 2 × 2.5 m column with 6–6.5 m height the
UTF-8 JSON representation of parts, slots, levels, attachments and ranges is
2901 / 2900 / 2899 bytes respectively, separate from the draw.
These are transfer/metadata costs, not device timings.

The verifier remeasures both streams. It checks the intended outward quadrilateral
partition and every panel, allowing either triangulation but no overlap or missing
half. Only stored unit normal components get a Float32 tolerance (0.000001).
The deck must have one closed consistently wound positive-volume shell, not
a detached contact patch. Foundation terrain may be open. In exact half-mm ticks,
the cap plane is flattened by multiplying signed height error by the run.
The original horizontal projection and winding remain available for signed
coverage. [Strip coverage](../../../packages/generation/spatial/routes/coverage.ts)
checks the entire foot and seat, not just points. Exact clipping also rejects
intrusion over their footprint. Avoid sending a whole terrain tile unnecessarily:
the route reader caps each stream at 8192 vertices and 4096 faces, and each
contact admits at most 48 relevant coplanar faces.

### Exact fractional soil

Some signed pages have planar soil whose actual indexed triangles contain X/Z
coordinates that the half-millimetre decoder cannot represent. The signed
crossing host can ask [foundation measurement](bearing-foundation.ts) to use the
existing exact dyadic clipping basis for that numerical case alone. A
measured request then explicitly identifies this footing proof. Both streams
must cover the entire shoe at its unchanged authored 125 mm elevation, without
intrusion. The independent verifier uses the original indexed geometry again;
it neither rounds nor replaces the missing contact. Invalid indices, zero-area
triangles, missing faces and the original metre/resource limits still refuse.
The worker's ordinary prepared values and existing representable requests use
the previous fast path.

[Road choice](road-choice.ts) emits v2 only if a chosen footing needed the
finer basis. The complete selected footing roster is pinned; old v1 choice
bytes and stock remain unchanged. Cold replay remeasures exactly those selected
owners or refuses, never searches around a failed or altered footing.
[Signed World regression](../../../tests/integration/spatial/reviewed-road-crossing.test.ts)
compares two 4.875 m versus 5 m pairs and real sloped refusal.

Supply up to 64 open, positive-volume clearance prisms in whole local millimetres.
Inflate these first if the planner needs a margin. Equality alone is legal;
a 1 mm incursion is not. Horizontal sections of each tapered band are nested.
Intersect their elevation interval with the reservation then test the largest
remaining cross section. For the sloped seat use the maximum over the clipped
longitudinal interval. This detects a volume wholly enclosed by the shaft
without falsely blocking the empty shoulder under a corbel.

## Checks and scope

Run `vitest run tests/integration/spatial/road-bearing.test.ts --minWorkers=1 --maxWorkers=1`.
The suite includes 96 seeded signed/rotated prescriptions, reverse-axis loss of
a 62.5 mm strip, disconnected false underside, tears in one stream, shifted
soil, mislabeled ports, transfer and lower-road obstruction. The public SDK
checks all levels. The static optical backend traces the actual near detail
from both sides through repeated instances, checks all seven parts and a clear
shoulder. Coarse visual LODs do not replace the optical reference.

Visually inspected a CPU depth-buffer raster of actual indexed geometry and
normals, near/mid/far side by side from oblique perspective and orthographic
end/side views. The cases (run, width, lower-station height, signed rise in
metres) were column (2, 2.5, 6, +0.5), abutment (1.5, 3, 6, −0.5), short column
(0.75, 0.75, 1.625, +0.75) and large abutment (12, 16, 36, +12). The collars
simplified without opening the shaft; retaining walls stayed broad. The
extreme grades yield pronounced wedges as prescribed. Review used diagnostic
material colours, not a client rendering, gameplay activation, PBR approval
or mobile performance measurement.

### A seat with no prescribed height

The measured survey can leave `groundMm` open. `measureBearingSeat` checks
only independently indexed foundation meshes and never reads a height from
paint, snaps slopes to the stock lattice, or adds an artificial platform.
It picks the highest fully covered exact horizontal plane with no intrusion
in either stream. A `Measured` result is a candidate prescription, not a
verified support: the standard bearing check still joins actual deck, stock,
foundation and protected clearances. Scope admission and land rights remain
with the host.

[Independent seat cases](../../../tests/integration/spatial/road-bearing-seat.test.ts)
read two signed worlds in different orientations. They omit the elevation,
recover the original levels from both physical streams and refuse a collision
plane that has moved. Stack limits classify excess work separately from
a missing seat.

[Footprint alternatives](bearing-positions.ts) give a planner bounded positions
for an unspecified bearing. The existing deck underside and admissible span
windows constrain the whole contact length; gaps remain forbidden. The
candidate congruence is evaluated on the integer eighth-metre stock lattice.
The engine may choose a feasible length in this edition, but never rounds a
director-specified length. Budget truncation is reported explicitly and no
candidate has foundation or clearance authority until independently verified.

The [independent enumeration oracle](../../../tests/integration/spatial/road-bearing-positions.test.ts)
checks signed origins, both travel axes and signs, rising, level and falling
corridors, truncated domains and forbidden gaps.

[`measureBearingOffers`](bearing-offers.ts) combines the bounded seat lattice
with the original render and collision terrain patches. It supplies candidates
with an independently measured foundation height; omitted or truncated candidates
are not proof that a route is impossible. The caller still authenticates terrain
ownership and separately verifies deck contact, stock and traffic clearance before
installation. This path neither builds substitute ground nor admits a page.
