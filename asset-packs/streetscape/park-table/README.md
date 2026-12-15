# Park café tables

[Streetscape](../README.md) · [Native provider](index.ts) · [Survey](../construction/README.md) · [Review plan](../previews/hd/city.json)

![Four editable park-table examples](examples.jpg)

[Bryant Park](https://blog.theagencyre.com/midtown-south-neighborhood-guide/) suggested grouping seats under a common shade rather than scattering chairs along a path. Local origin is the foot of the table, with additional support and facing datums at the individual chairs. Reserve a circular island of radius max(spread, radius + seatGap + 0.34 m) to clear all seat corners.

`seats` 2–6 (4), `radius` 0.42–0.72 m (0.55), `seatGap` 0.32–0.5 m (0.37) and `back` (on) describe the seating. `shade` (on), `spread` 1.15–1.85 m (1.45), `height` 1.94–2.36 m (2.12), `crown` 0.18–0.6 m (0.39) fit a shared sunshade and `paint` colours it. The supports are evenly spaced by 2π / seats at a radial distance radius + seatGap. Near adds ribs, Mid individual chair backs and Far seats, stems, tabletop and canopy. No guest, moving chair or actor is spawned.

All dimensions are metres. The class `park-table` is available through the Vector resolver as well as Models. Read the control table in [index.ts](index.ts) for exact sRGB defaults and step intervals. Wear and polish are unit fractions. The pack checks controls before allocation, seals the semantic inventory, and batches by substrate. The [street tests](../../../tests/integration/assets/streetscape.test.ts) exercise every example and two held-out settings, checking real Near/Mid/Far buffers, stable supports, contacts and triangle owners. See [review](../previews/hd/README.md#city-stock) for reproduction. No runtime fracture or mobile timing claim.
