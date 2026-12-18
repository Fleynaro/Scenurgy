# Shosseynaya public source network

The Shosseynaya road (3497149) intersects Vodoprovodnaya (11855555 â†’ 11853544) at original public centerlines. The explicit pedestrian way 5921273 is the link between Shosseynaya and the previously modeled Stroiteley 20180145, not a new drivable link. Pedestrian source axes 5409942 and 1218613 also touch the original Shosseynaya axis. The adjacent 4542584 construction road, class-8 drives, and neighbouring workers' roads are not in this package.

Only native MapToGame HTTP page features inside the red-sector bounds are used (15/21491/9900 and 9901). Widths are provisional render defaults: 6.7 m for public class 7 and 1.65 m for pedestrian paths, not measured carriageway edges. Native same-ID page caps less than 10 cm apart are joined without moving their source coordinates. The compiler joins the road surfaces, subtracts overlaps from walking surfaces, and partitions at exact 96m game-cell boundaries. Source positions, road/foot travel types, and links are retained; kerbs, paint, lane counts, bollards and local surfaces remain unsurveyed.

Use `drawShosseynayaNetwork` and `shosseynayaNetworkBounds` to compose the full model or independent exact-owner cells. Compile with `python compile-network.py <directory of the four original named HTTP responses>` using Shapely 2.1. Tests: `tests/integration/real-cities-shosseynaya-source-network.test.ts`.

The observed gravel subsection of 3497149 is limited to the caller’s two station projections, 1758789410 and 1758789416. It is the same archived carriageway, width, elevation and road axis, with neutral vs. gravel materials partitioned before triangulation. No layered texture geometry, dark tyre strips, dust or invented continuation.
