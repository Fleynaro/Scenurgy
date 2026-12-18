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

## Continuation toward crossing 17391250

The east continuation E297–335 keeps both junction axes and connects the
earlier section's curbs at the same coordinates and elevations. The case
uses reciprocal public road views from 15 September 2025, all listed in
[east-survey.ts](east-survey.ts). Older August 2023 views are retained as
their own evidence; the older alternating bands are never drawn as 2025.

- The real side drive 14816743 remains open. A 23.05 m² paint-free turn
  fan fills only uncovered pavement around the mapped greens, existing
  sidewalks and triangular island. The turn is not a replacement for the
  underlying road and no collider is invented.
- Original pedestrian traces 18383457 and 2104644 gain two narrow,
  25–52 mm visual lips where the paths meet the existing road. No new
  sidewalk centreline or building approach is inferred.
- From both directions, seven ordinary white bars are visible at the
  17391250 crossing instead of the archived 2023 colour treatment. A
  separate 15-square staggered checker sits about 22 m west. It is painted
  geometry only. Its physical height is not evidenced.
- The small shrubs are relative plant silhouettes on the actual grass
  island. An independently matched public roadside sign stack, crossing
  sign and flush cover stay in the visible positions. No vehicles or
  people, readable photo content, utilities or restricted access details
  are included.

The second clip is physically inside game cell x3-z-4 and only drawn
once in the native Models scene. Deterministic generation:

    python -B asset-packs/real-cities/perm/kondratovo/chunks/sadovoe-ring-corridor/compile-east.py --check
    npx.cmd vitest run tests/unit/real-city-sadovoe-corridor.test.ts tests/unit/real-city-south-crossings.test.ts tests/integration/real-cities-reviewed-crossing-ownership.test.ts

### Next eastern frontage E337–371

[The local visual fit](outbound-survey.ts) uses the same September 2025
road run, looking both ways from two saved stations (a third establishes
the wider context). The existing branch 2709689 keeps its actual axis.
Its curb returns remain open; the archive walk and mapped lawn stay
separate. Only 8.516 m² of missing turning surface is inserted, plus
31.877 m² of grass seams, subtracting the actual archive features.
The 15.421 m² worn-ground strip stays inside visible lawn: it is an
informal dirt tread, not a new paved sidewalk.

The long low railing rounds the photographed corner and then follows
the grass. It has 14 diamond-form panels and 15 posts founded on the
mapped or patched turf. The already verified pedestrian crossing still
has seven white bars. Farther east the photographs show distinct west
and east marks attached to a single locally calmed road zone. Both edges
are represented in their physical order, never at either previous
checker position. No bump height, new roadside lane or legal/current
sign meaning is inferred. Geometry outside this fitted clip still
comes from the archive; the two other southern segments are unchanged.

    python -B asset-packs/real-cities/perm/kondratovo/chunks/sadovoe-ring-corridor/compile-outbound.py --check
