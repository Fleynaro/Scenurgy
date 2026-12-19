# Northern shoulder above the closed Slobodskaya gate

Local follow-up to the already preserved `16017385/12000278` road, **north** of gate 633. The unchanged collision/navigation graph is not part of this asset; no new lane, approach, gate access, or sidewalk. The buffer runs from 1.15 to 52.1 metres along the original axis northward from the gate crossing, then stops before the existing Vodoprovodnaya junction and footway cap.

* `1408455484` (2025) looking back north shows a short worn white curb on the **west** by the closed gate's approach and local dark patches in the ash-colored road. Only the visible 3.8–17.4 m curb window is represented with small breaks, at approximate width and height.
* `1408454124` (2025) and the two junction views `1408451905`, `1408452669` show broader exposed dirt on the east, shorter green frontage on the west, and both shoulders scuffed near the upper junction. Reconstructed shoulder widths derive from those oblique views, not survey.
* Asphalt repairs reproduce the visible irregular distribution only; materials never contain photo texture. No real pothole mesh or road shift is claimed. Do not copy temporary blue structures, any people, vehicles or panorama imagery.

The checked generator clips every ground polygon and weathered patch to existing assets and gameplay cells. Turf and earth never double the existing paved road. Near/Mid have a bounded number of true 3D grass blades, removable with other close objects from city overview.

## Vodoprovodnaya public-side dirt trace 19168465

Only the photographed west interval, metres 6.189–29.3 of MapToGame 15/21491/9902#146, is drawn. It starts at the east edge of the already rendered 1681789 sidewalk and fades before the bushes. It is an approximately dressed dirt surface, not a new route, land-access claim, road graph node, or connection over the separate 5.77 m source gap near 11976381. Other branches and the rest of the feature are untouched. A Windows Babylon measurement found 91.10 square metres, zero overlap against existing terrain slices, and a 1 mm clearance at the sidewalk seam in the local test view.

MapToGame street panorama sample ordered by distance to the west source endpoint: 3 inspected, 3 usable for this clipped interval, first usable rank 1. Visual review including projection of road samples took 47 seconds; the final Windows Babylon Near/HD preview first frame took 21.55 seconds from QA launch (street frame 22.17 seconds). This is end-to-end screenshot time, not FPS. No raw photos are stored in the repository.

## Open north mouth of Slobodskaya at Vodoprovodnaya

Three public MapToGame views (1408452669, 1408451905 and 1408454124) confirm the pale, worn west flare of the existing 16017385/7678982 junction. Only that exterior surface is widened: the surveyed centrelines, east shoulder, sidewalk, curb, bench/rails, closed gate and separate dirt trace are unchanged. The generator subtracts the adjacent carriageways, sidewalk, apron and curb using their actual emitted ENU triangles, then removes only the covered older soil and turf. Its added 23.89 square metres replaces 17.20 square metres of old soil and 1.61 of old turf. Windows Babylon shows zero new overlap on hard surfaces and about 2 mm clearance at the protected pavement edge; the discarded soil/turf meet the apron within float quantisation.

Three of three selected street panorama frames were usable; the first usable was the first tested. Initial visual frame selection/review took about 14 seconds, before the independent ray geometry audit. Windows Near/HD screenshot launch to the single evidence frame took 16.82 s before and 13.36 s after (new Vite process and Chromium each time, existing dependency caches). No panorama photos or raw archive files are committed. Run python compile-vod-slobodskaya-throat.py --check from this directory to verify the generated slices.
