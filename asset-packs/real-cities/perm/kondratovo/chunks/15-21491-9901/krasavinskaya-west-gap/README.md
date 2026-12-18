# West Krasavinskaya source gap

The missing western portions of Krasavinskaya (20345640) include 15/21491/9901 #107, 15/21492/9901 #317 and only the western side of 15/21492/9900 #154. The corridor spans 225.285 m in ENU before the east package's already-compiled cut. The source axis intersects public branch 8718334 and meets Shkolnaya 352128 with a 0.2269 m positive centerline gap within the nominal 6.7 m rendered road widths. Neither axis is moved to mask the native gap. Existing roadway footprints are subtracted before triangulation, preserving a single surface at both junctions.

The east NE archive pavement supplies the two exact open boundary vertices. The same 20345640 centreline continues in the eastern package; west pavement ends on the shared geographic meridian rather than adding a second cross-section east of it. Nominal local height changes by 2 mm at its eastern end to match the neighbouring render. This source transfer does not infer a turn restriction, crossing marking, landscaping, private drives or facades.

Integration exports `drawKrasavinskayaWest` and `krasavinskayaWestBounds`. Compile with Shapely 2.1 using `python compile-network.py <directory of the four original named local HTTP responses>` and verify `tests/integration/real-cities-krasavinskaya-west-gap.test.ts`.
