# Northeast extension: map correspondence and first connection

The requested extent is the rectangle east of the old Kondratovo survey, around Shosseynaya, Yablokova and the west bank of the Mulyanka. Do not shift the first district to fit a screenshot or draw new roads across an evidence gap.

- Approximate selection in WGS84: west 56.10850, south 57.98286, east 56.12942, north 57.99239. This is a working visual envelope (about 20 metres), not a geographic survey or a mask that cuts building groups.
- The fit uses the ellipsoidal source map grid: approximately 365.5 displayed pixels per native z15 tile, x21492 at screenshot x1092.5 and y9901 at screenshot y361.5. The archived southwest end of Yablokova [56.116580218, 57.983850043] projects back to x1040/y659, matching the labelled junction. The opposite Yablokova/Nifantova junction is within about six displayed pixels.
- Local read-only MapToGame verified label chains: Shosseynaya 7229/7230, Stroiteley 3006398, Krasavinskaya 3006399, Artemyevskaya 3006400, Nifantova 2286768 and Yablokova 1656375. All six native tiles x21491–21493 by y9900–9901 returned geometry, which does not imply continuous photo coverage.
- Keep the existing perm-kondratovo-enu-v1 origin [56.103061, 57.977484, 0]. The rectangle's south edge is about 355 metres north of the old district's north edge. First find an existing road connection in the intervening tiles; add only its necessary approach, not the whole gap by default.
- In the next stage build from original clipped feature geometry and retain one owner across seams. Re-check actual carriageway boundaries and riverbank separately; labels are not pavement and the working rectangle is not a clipping plane. Existing district views remain available.
- This note records scope and source availability. It does not claim that new geometry has been placed or that the selected district is photo-reviewed.
