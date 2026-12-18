# Complete west-bank road 11437415

MapToGame vector page 15/21492/9901, feature 339, class 9. The original
centreline has 40 vertices. Only unbuilt ranges `8..30` (404.16 m) and
`32..39` (128.10 m) are added. The existing west-bank packages already
own the other ranges, and the same three 4.2 m cross-sections touch them
without double drawing. No centerline, height, road to Yablokova or
walk route is invented. The road label, exact width and actual surfacing
are unverified; 4.2 m with neutral mineral stock is the inherited class-9
preview convention. The new face stays at least 6.10 m from the archived
water face. The near-bank road geometry and nominal water extent remain
independent.

The build is a constrained triangulation per 96 m cell of the original
station chain. Reproduce `python compile-loop.py --check` with
Shapely >= 2.1 to check the three cap joints and water clearance.
There are no raw photographs, archives or generated collision routes.
