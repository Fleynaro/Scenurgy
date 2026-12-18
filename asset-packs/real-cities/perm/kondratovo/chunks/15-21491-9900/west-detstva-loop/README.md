# Western Detstva road loop / source-first

The public roads continue from the existing Detstva (20324949) west to the
signed 3642938 curve and meet the original Vodoprovodnaya (11853544) near its
existing west boundary. All centers, including the 0.1085 m source offset at
the northern T, are left in place. The continuous 6.7 m default carriageway
on the source axis joins the existing polygon without a duplicate surface.
The two saved north street panoramas (1759223135 and 1759223102) support only
the last dirt approach, so the rest uses neutral material. The width is an
existing rendering convention, not a local survey of the road edges.

12 whole roadside residential groups (13 original features) retain their
source rings, heights and exposed caps. Hidden windows, doors, roof pitches
and fences are not inferred. No separate mapped supporting sidewalk or
vegetation polygon was available inside this cut. The adjacent western road
keeps its existing source endpoint; its farther branch is not added here.

Rebuild using Shapely 2.1: python compile-loop.py <directory containing
21490-9900.json and 21491-9900.json from the local MapToGame HTTP reader>.
Only selected geometry and source checksums are retained.
