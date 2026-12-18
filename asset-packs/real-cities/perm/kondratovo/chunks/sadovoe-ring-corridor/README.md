# Sadovoe Koltso: residential road and pedestrian connection

This local street fragment runs from the previously documented crossing
13216027 toward the next residential stretch, approximately E223–297 metres
in the existing Kondratovo ENU plane. It is one scene dated 15 September
2025, supported by four archive stations along the same public road.
Older courtyard views are context only. No cars, portable trailers,
people, provider imagery, current parking decisions, internal utility
routes or invented painted lanes are included.

[Survey constants](survey.ts) use two unchanged geographical tiles and
the original road 11852634, its side drive 18982608 and the endpoint
of pedestrian traces 18787653 and 10020421. The [small read-only
compiler](compile-connector.py) subtracts existing visible surface
geometry and triangulates three new complements:

- about 20 m of missing sidewalk link, including a matched cross-section
  at the explicit source waypoint rather than a parallel replacement walk;
- a compact mouth for the actual side road, clipped around real
  vegetation, paths and parking, with a clear opening between the curbs;
- a 4 cm road surface stitch between archival tiles, leaving both original
  records unchanged.

The roadway keeps both known curb lines and unpainted surface. Narrow
physical wear layers and one ordinary flush service cover are separately
identified; no pothole depth or traffic behaviour follows from a 2025
photo. The long north green line alternates lower shrubs with individually
matched round, young and taller autumn crowns. Their forms are reconstructions,
not a botanical survey. The single public double-sign pole and two ordinary
visible lamps are real separate references; the curb and plant ground are
not shifted to fit a decorative building.

[Runtime](index.ts) uses the same original data and rendering for static
and streaming Modes. Some foliage crosses its planning cell at height as
in the photos, but the tree has one owner. Seats, vehicles and scenery
outside the selected street are not generated. The wider district remains
partly archived gray context. See the [crossing](../south-pedestrian-crossings/README.md)
and [area](../../area/README.md) guides.

Validation on Windows:

    python -B asset-packs/real-cities/perm/kondratovo/chunks/sadovoe-ring-corridor/compile-connector.py --check
    npx.cmd vitest run tests/unit/real-city-sadovoe-corridor.test.ts
