# Vesennij lane

104.257 m of native road 12000226 connects the two already-modeled
junctions. The east page 15/21491/9901 #121 starts at [286.680,1048.758];
its source page cap [243.518,1125.985] meets west page 15/21490/9901 #68
at [243.479,1125.985]. The visible-width surface crosses the 0.039665 m
gap, preserving both original points. The west end is clipped where the
real axes meet [235.298,1139.434], rather than extending a redundant 14 cm
to the source clip's barely overhanging cap. Both archive pages label the
lane Vesennij (#103/#33, label ID 446445).

Only 401.131 m² of new nominal 4 m pavement is emitted in two grid cells
(15 triangles). 15.978 m² of prior pavement is subtracted; no building
clearance clips were needed. The route does not use or alter road #38.

Five new complete source groups keep their original 6 m envelope and cap
geometry. Existing owners are unmodified. No unobserved facades are
invented. Rebuild with Python/Shapely 2.1 using the four archived MapToGame
HTTP pages 21490/21491 × 9900/9901.
