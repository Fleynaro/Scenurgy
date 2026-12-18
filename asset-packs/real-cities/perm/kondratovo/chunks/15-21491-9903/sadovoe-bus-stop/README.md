# Public “Ulitsa Sadovoe Koltso” stop

The stop marker 1543158382 is the archive identity, not the physical post.
Four already archived public-road views from 15 September 2025 show the
front, sheet-metal rear, east end and boarding edge. They show a long
low grey shelter with two open bays, a wide central red/grey frame, two
dark benches, a separate blue notice board and a blue bus flag. The visible
Cyrillic fascia text is geometry; there are no panoramas or camera media
in the asset, no people or vehicles, and no active timetable.

Matching the horizontal rays to the front and rear roof endpoints gives
an approximately 8.81 m long, 1.64 m deep shelter at the retained ENU
coordinates. Heights use vertical differences at matched corners
(approximately 2.4–2.6 m); the apparent elevation of the front camera is
a render fit, not a known survey height. Narrow panels, sign centers,
ground margins and wear are estimates rather than measurements to the cm.
The frontage location is not the name of the through road.

Only additional walking and paved arrival surfaces were modeled. The
authored triangles are clipped out of every existing road, parking,
lawn and walking ribbon. Existing through road 13565979, footway
1701606 and the marked forecourt 209743 retain their exact archive
geometry, parking poses and connectivity. The platform meets the original
footway without a new curb across that walking route. The only continuous
new kerb is along the observed edge facing the vehicle approach.

The asset is single-owned by gameplay cell x4-z-3 within geographic sheet
15/21491/9903. The city-wide schematic intentionally does not render
detailed shelter furniture. Ground data can be verified without pictures:

    python -B asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/sadovoe-bus-stop/compile-platform.py --check
    npx.cmd vitest run tests/unit/real-city-sadovoe-bus-stop.test.ts
