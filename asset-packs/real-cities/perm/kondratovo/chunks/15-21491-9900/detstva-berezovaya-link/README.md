# Western Detstva–Berezovaya link (original graph)

This is the next first-pass westward link, not an architectural survey. The four
native road axes cover 340.519 m. Their nominal 4 m procedural pavement matches
the already-modeled 6.7 m ends with short tapers; new rock or asphalt textures
are not asserted. A protected outline 0.22 m beyond the original shell clips
39.395 m² off the new pavement margin without touching either source axis.
8.190 m² of previously modeled pavement is explicitly subtracted from the patch.

| Native source | Join |
| --- | --- |
| 15/21491/9900 #71 and 15/21490/9900 #17, road 20324949 | New Detstva from original loop node [257.140,1486.250], crossing the source page join [243.497,1483.552] / [243.457,1483.552] |
| 15/21491/9900 #70 and 15/21490/9900 #16, road 16164318 | New Berezovaya from existing cap [321.721,1295.360], crossing the source page join [243.502,1392.131] / [243.463,1392.131] |
| Native western T | Berezovaya ends at [196.459,1456.064], 0.2876 m short of the Detstva axis; the visible-width pavement is continuous without shifting the axes |
| Polevaya, 15/21490/9900 #29 | Exact terminal join [144.107,1413.861]; further Polevaya is not modeled here |

The output carries 33 complete neighboring building groups, 40 original source
features. Known heights 3/6 m and source caps/parts remain fixed. Windows,
façades, pitches, and fence positions have not been independently observed on
this patch; no street photographs or inferred architecture are published.

Rebuild: python compile-link.py <directory containing 21490-9900.json and
21491-9900.json from the local MapToGame HTTP reader>. Uses Shapely 2.1.
