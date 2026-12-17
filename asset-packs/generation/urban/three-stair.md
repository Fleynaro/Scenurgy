# Three stairs on an ordinary walk-up frontage

The new offer competes **after** independent buildings, shops, paired and inward yards,
drives and the civic court have been reserved. It never expands the parcel. A Russian
private walk-up with two existing stairs and two bays on either side may take three
shorter sections on a level, unbroken site (28 m minimum frontage and 19 m minimum
depth). Stock with a different rhythm, a narrow residential street, very long bars,
low density, no urban detail and user-specified construction controls keep their
existing plan. The same closed-door geometry supplies street and horizon decisions.

* A 2.8 m stair has one short wing on each side. Adjust the two modules together
  in 50 mm increments, retaining the original 0.8 m clearance at each end. Do not
  sacrifice more than 2 m on either side compared with the ordinary longer bar.
* Brick stock has a shallow visor and predominantly open, shorter cantilevers.
  Concrete stock uses a broad panel canopy; a reclad front has a deeper landing
  and more enclosed upper bays. The building supplier still owns its materials,
  refurbishment state, roof, visual weathering and individual tenant choices.
* At local world LODs, the entrance side has foot-of-wall louvres, a service
  cabinet below the ground-floor sill, and, on a pitched roof, an external
  downpipe with an eave collector and shoe. These visual fittings stay behind
  the nosing line. Far omits the fittings, not the stair flights or landings.
* The extra 2.4 m approach is cut **out of** the turf and kerb between the
  outer stairs. A three-stair court carries `centreSpur: true`; absent means
  the previous one- or two-stair layout. The matching partition drives seats,
  path lights and native blades. A skew footway or terrace is not eligible.

Reproduce with the modern Russian context in
[the integration test](../../../tests/integration/vector/russian-three-stair.test.ts).
Estate 176, page (0, −2), south-facing row on the 32 × 33 m lease and estate
162, page (−2, −2), west-facing row on the 36 × 31 m lease use the original
building and bed providers. Probe the actual point of contact from each stair to
the public walk, excluding turf and kerb meshes from the driving surface grid.
The test also checks all three asset schedules, the distant stair mask, controls,
malformed paving and native page byte limits. The housing remains an exterior,
not a navigable interior.
