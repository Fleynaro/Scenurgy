# Шоссейная–Строителей, пешеходная связь 5921273

The public passage stays where the archived network draws it. This package tessellates only the source parking polygon #208 (244260), signed fence #229 and the narrow rough verge visible from the path. Archive shapes are WGS84 → the common scene ENU origin. Existing road and pedestrian triangles are subtracted, including the already drawn public walkway. The previous northern fence and lawns are also masked out, not overlaid.

Two downloaded local ground views (station suffixes 1758789423 and 1758789819) show the grey coarse surface, green wire, rough plants and closed double gate. The gate position is the sight-line intersection with the source fence; its size is an estimate. A secondary nearby archive view 1758789416 provides context only. No vehicles, painted bays, toy/play equipment, imagined rear objects or public motor access are added. No source pixels or scene data dumps are retained in git.

Local regeneration: `python compile-site.py <directory containing MapToGame HTTP tile 21491-9900.json>` with Shapely >= 2.1, from any path. Surfaces are clipped into ordinary 96 m world cells. The perimeter is visibly open-wire at all LODs, with fewer strips farther away.
