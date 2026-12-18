# Zemlyanichnaya archive connection

This next first-pass block follows 206.645 m of original street axes
inside 15/21490/9901. Only 797.487 m² of new road is emitted in four
independently streamed cells; the 4 m working envelope is provisional.

| Original source | Boundary / native joint (east,north in m) |
| --- | --- |
| #49 11853544 | Existing T [106.678,923.363] to exact join [197.157,986.516] |
| #36 3642939; label #34 446447 | Named Zemlyanichnaya, ending [149.196,1070.012] beside existing receiving axis [149.142,1070.079] |

The native offset at the northern T is 0.0861 m. The surfaces already
overlap and are joined without moving either centerline. A 22 cm building
margin trims 13.400 m²; 12.158 m² of prior pavement is removed from the
patch. No bridge or new road outside this native page is added.

16 whole building groups (17 original feature pieces) retain their exact
positions, source 3/6 m heights and exposed caps. No speculative façade
details are introduced. Rebuild with Python + Shapely 2.1 using archived
MapToGame HTTP geometry pages 21490/21491 × 9900/9901.
