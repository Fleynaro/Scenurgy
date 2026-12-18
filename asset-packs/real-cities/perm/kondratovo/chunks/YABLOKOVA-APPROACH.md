# First northern approach to Yablokova Street

The owner-marked north-east expansion is a separate geographic scope. This
first delivery is only the one source road 7678982. The existing regional
selection, navigation graph, buildings (342 groups), street surfaces, and
existing limited Vodoprovodnaya sidewalk are not edited.

## Source and endpoints

Both source records are physical road (not road_labels), class 7 / ground
level, index 111. Selected exact vertices are present in
15-21491-9902/northeast-expansion/vodoprovodnaya-tail.source.ts and
15-21491-9901/northeast-expansion/yablokova-first-page.source.ts. Read-only
MapToGame vector receipts are attached in those records.

* Start is the existing approved [357.87,244.05] ENU segment end. Its
  previous point [327.72,211.48] determines the old cap tangent.
* The southern new piece of the same road is 470.9502 m and stops at
  [678.73905,588.41385].
* The adjacent source page begins at [678.73904,588.45352]. The physical
  3.967 cm separation is closed by a 0.18803 m² rasterization seam over the
  actual terminal caps, not by moving either source vertex.
* The start of the Yablokova name line 1656375 shares the exact physical node
  [799.78995,709.11275]. The same 7678982 geometry meets that node after
  642.3583 m from the old cut then continues another 120.0938 m to the
  x21491/x21492 source page cut at [893.43506,774.62643].
* The Vodoprovodnaya name line 899469 coincides with the approach until that
  T and then follows physical source 11855555 toward Shosseynaya. Only the
  main edge of the T belongs to this delivery; 11855555 is not emitted.

Both archival fragments use WGS84 ENU with the original Kondratovo anchor.
Road appearance is the existing class-7 archive ribbon width of 6.5 m, not a
survey of the legal carriageway or of its elevation. No drainage, terrain
rise, road markings, buildings, or additional sidewalk were guessed. Source
archives and photos are not redistributed.

## Integration and check

drawKondratovoYablokovaApproach(s, gameCell?) draws a full-scene or one-key
gameplay view of precisely the same 14 game-cell subdivisions.
yablokovaApproachCellBounds is the bounding box per 96 m cell for adjacent
loading; yablokovaApproachMetrics exposes the recorded cut and distances.
Do not place a different archive ribbon above the same two portions. No owner
IDs are added to the existing district manifest by this isolated change.
