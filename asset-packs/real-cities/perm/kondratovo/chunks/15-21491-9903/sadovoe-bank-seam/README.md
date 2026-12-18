# Sadovoe Ring banks through four game cells

This period-fit roadside strip is the next section of the same original road
`11852634`, between the completed west guard and the short approaches to
the separate east crossing. The traffic line, width and road intersection
records are unchanged. The plain asset browser had the carriageway here,
but the concrete edges, planted margins and part of the continuous low
north rail were missing from its actual Near/Mid geometry.

Three reciprocal easting positions (approximately 367 / 398 / 428 m) from
the local 2025 panorama session corroborate two continuous raised kerbs
and the north-only public rail. The original surveyed world coordinates
are unchanged. The visible repeated rail geometry joins the last already
modeled post; this module does not emit that post a second time. Intervals
and surface shape are appearance fits, not a contact survey, working
fence end, certified pedestrian or traffic access description. There is
no added stripe, road sign, lane, crossing or vegetation outside the gap.

Authoring operates in one ENU metre frame. The old west kerb stays the
same width/top on contact; the eastern ends meet the independent approach
kerbs without stepping over them. Turf fills only the existing bare gap
between the real road/paths/greens (71.501 m²). The narrow southern
asphalt feather (1.486 m²) is clipped against original coverage, not
another road. Cell clips are exact
at E384 and N−384; the rail panel crossing E384 remains a single owner while
its post IDs never repeat. The southern strip enters its cell before the
centreline: the original south lawn and footway gate that payload, not a
fictional extra road. Paving, lawn and road positions are immutable.
Near retains mortar/weld geometry; Mid and Far keep the low profile but
use fewer facets, with identical join positions across distance.

The Windows native Babylon audit loaded all 30 geographic SE owners
(23 prior + 7 SE), then drove the inspection camera along 939 metres of
recorded public routes with 139 sampled views across nine game cells.
All 139 downward native picks found an existing road surface.
This is a fixed map detail visual audit, not a vehicle collision or
FPS certification. Two concealed small volumes remain archive-only.

For the host, call `drawSadovoeBankSeam(survey, tiles, cell?)` with
`sadovoeBankCells` as its load set. This module needs no archive fallback
suppression: no triangles cover an already classified base surface.

    python -B asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/sadovoe-bank-seam/compile.py --check
    npx.cmd vitest run tests/unit/real-cities-sadovoe-bank-seam.test.ts
