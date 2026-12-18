# Mulyanka River source surface

The compact MapToGame scenario API omits water, so this pass reads the
native vector pages through **local HTTP**. River area 18839718 consists
of original hydro_a shapes 15/21492/9901#index 1162 and
15/21493/9901#index 66. The named hydro_l 8233534 lies in the same river.
A distinct neighboring water body 4593392 is not included. The bank
edge is the source contour, cropped only by the user's geographic
rectangle and the native game grid. No separate bank strip is drawn.

The 4 cm anti-overlap gap on the source page border is filled only
between coincident endpoint latitudes explicitly recorded on both
fragments, for the same water ID. This is page-seam repair, not a river
extension across missing geography. About 60,935 m² of nominal water
surface is represented. Absolute water level, riverbed, current, bank
profile and realistic shading need separate evidence and are not claimed.

The only verified nearby pedestrian geometry facing the water in this
window is the clipped 22.5 m of class-10_park line 844460. Its axis is
unchanged; width (1.4 m) and finish are neutral preview choices, not a
claim of paving. It is not connected to the public road layout.

Reproducible bake: `python compile-surface.py --check` (Shapely >=2.1).
No original pages, photo files or database are tracked.
