# Lower western Polevaya loop

This first pass connects the previous western Polevaya loop on layout
geometry only: 394.867 m of archive centerlines and 1530.150 m² of new road
in seven game cells. No duplicate existing pavement or street axes.

| Original source | Boundary / native join (east,north in m) |
| --- | --- |
| 15/21490/9900 #29 and #28 | Previous T [95.313,1374.338] to native lower T [47.300,1335.433] |
| 15/21490/9900 #28 / 15/21490/9901 #43 | Page join [118.807,1238.310] / [118.807,1238.270] |
| 15/21490/9901 #43 / #49 | Native endpoint [214.285,1122.731] vs nearest Vodoprovodnaya axis [214.335,1122.668], 0.0795 m |
| 15/21490/9901 #49 / 15/21491/9901 #116 | Page join [243.478,1145.976] / [243.517,1145.976], then existing T [263.190,1161.764] |

A nominal 4 m working envelope bridges those sub-decimetre separations in
the pavement, never modifies the centerlines and is not a measured width.
Its 0.22 m building margin clips 34.218 m² of the provisional surface;
8.073 m² is explicitly removed from the earlier contact surfaces.

38 new whole building groups (40 original feature pieces) retain their
source positions, heights and cap geometry. No windows, doors, roof pitches
or finishes are inferred. Rebuild with Python/Shapely 2.1 using the four
cached archive pages 21490/21491 × 9900/9901 from the MapToGame HTTP reader.
