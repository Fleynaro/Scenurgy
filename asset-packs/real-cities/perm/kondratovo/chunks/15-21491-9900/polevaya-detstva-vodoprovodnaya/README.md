# Eastern Polevaya link

A source-first pass continues the existing Detstva terminus along Polevaya
and rejoins the existing Vodoprovodnaya: 329.913 m of recorded centerlines,
1324.060 m² of new road in five game-grid cells. There are no added roads
west of the original Detstva junction and no assumed paving surface finish.

| Source | Preserved point (east, north in m) |
| --- | --- |
| 15/21490/9900 #29, road 16164316 | Detstva start [144.107,1413.861] |
| 15/21491/9900 #82, road 16164316 | West seam [243.469,1289.324] / [243.509,1289.324] |
| 15/21491/9901 #115, road 16164316 | South seam [284.287,1238.318] / [284.287,1238.279] |
| 15/21491/9901 #116, road 11853544 | Exact T [313.681,1202.107]; source page cap [359.807,1238.285], existing road cap [359.807,1238.324] |

The little archive page gaps are closed only in the rendered surfaces.
A 4 m working pavement allowance is not a measured width and transitions to
the world model's existing 6.7 m Vodoprovodnaya at the join. A 22 cm envelope
buffer trims 2.793 m² of provisional margins without touching the source
centerlines. An existing 4.289 m² is explicitly omitted rather than stacked.

25 whole original building groups (30 feature parts) keep their source plans
and heights. No façade, roof pitch, fence or street furniture is inferred.
Rebuild: python compile-link.py <directory with all four 21490/21491 x
9900/9901 MapToGame HTTP geometry pages>. Requires Shapely 2.1.
