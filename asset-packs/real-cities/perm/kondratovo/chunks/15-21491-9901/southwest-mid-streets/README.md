# Southwest-middle public surfaces

Transfer from MapToGame HTTP page `15/21491/9901`, for E56.10850–56.11650 /
N57.98286–57.98775. Named axes are Shosseynaya, Vodoprovodnaya, Kirpichnaya
and Polevaya. Connected local road segments and original pedestrian
lines are retained as classed surfaces, not new paths inferred from vacant
lots. No private yard entrances, extra alleys, paint, lane counts, signals,
or turning restrictions are invented.

The [receipt](survey.json) records the source row identity, original polyline,
and geometry fingerprint. Widths 6.7 m / 4.2 m / 1.6 m are the scene's neutral
class widths, not surveyed transverse measurements. `compile.py --check`
regenerates only geometry from this receipt and the previous southern public
block, removes old pavement and walkway overlaps, and splits the resulting
non-overlapping surfaces by 96 m cell.

At the northern cut, 3497149 and 11855555 meet the separately owned continuation
on the exact same perpendicular cap points, at the same .027 m nominal layer.
Road 7678982 remains with its existing owner; no duplicate is emitted. A nominal
flat neutral floor is used only in the accompanying Babylon QA scene.

## Continuity pass

The archive has three omitted through connections that join road components,
not newly inferred streets. Source `6510883` joins `6510861` to Vodoprovodnaya
(`11855555`). Sources `2298974` and `2443139` both meet the same existing
branch (`10905267`) and reconnect it to Vodoprovodnaya. They reuse the archive
class-8 width fallback and have no fresh driveway or sidewalk claims.
No invented route is added to connect isolated reaches that terminate at the
selection boundary. Runtime driving/navigation on those reaches is not asserted.
