# Market-side Krasavinskaya courtyard

The main east walk `10464437` and the four photographed internal sidewalk axes
`14616861`, `10509143`, `2137828` and `2137844` were already drawn. Keep them,
including both approach connections. This pass only adds three missing patches
of the signed MapToGame turf, clipped against structures and existing pavement.
The original path centre lines and building envelopes do not change.

The September 2026 station `1408503324_648880550_23_1788406889` shows the bicycle
hoops, lamp, small red-roofed playhouse and low timber sandbox. Their layout is
an approximation from that one unobstructed view, constrained to its original
grass areas and clear of paved routes. Other station views support the ordinary
paths and greens, not independent surveys of fixture size or position. The
shape-specific builds use plain procedural stocks, not the panorama images.
The ambiguous objects far behind the playground, car park, fence, and shop
entrance are not reconstructed here. Access or rights of passage are unchanged.

Run `python compile.py --check` and the scoped integration test to reproduce and
verify the two-dimensional joins and fixture containment. Far LOD keeps turf
but omits these close-range furnishings.
