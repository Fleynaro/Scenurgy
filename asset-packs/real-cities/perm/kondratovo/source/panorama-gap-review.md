# Kondratovo: public panorama gaps, red-area scope

Read-only checkpoint: 2026-12-18 05:26–05:28 UTC. The full local
catalogue traversal found 1,174 readable panorama stations. Eight had a
photo sidecar mtime later than 05:24 UTC; none was within 155 m of the
still-unreviewed ordinary source groups inside the area. File mtime is
only discovery triage, not the photography date. Some photographs
elsewhere in the catalogue were added while this pass was running.

These are review directions, not download jobs or an access inventory.
No archive content or source footprint was changed.

| Public road / source road-label IDs | Still-neutral source groups and saved stations (within 75 m / 120 m of each saved source group anchor) | What photo evidence is missing |
| --- | --- | --- |
| Встречная ул., `7156` | `1580394574` (0/6), `6799224764` (0/8) | A direct exterior from the public part of the street nearest the two groups. Far open-field photos in which №41 and №45 are readable place a *different* nearer house in front of these two outlines. A similar roof in that direction does not verify the target. |
| Садовый пер., `3007608` | `1580484914` (2/14), `1580484904` (0/3), `4335160130` (0/5) | A southward section of the public street with a lateral view of the subject roof and wall. The current distant stations mostly see trees, a neighbouring façade or only an enclosed mass. The official one-point discovery was blocked on its first attempt; this is not an absence result. Do not duplicate the attempt while blocked. |
| ул. Садовое Кольцо, east stretch `899465` | `1580486064` (21/57), `1580488574` (12/42), `1580485514` (0/22) | Opposite side or leaf-off frontage from a public street. Many pictures cover the same obstructed approach, so a higher station count is not a verified building, even if visible roof fragments are close in screen coordinates. |
| ул. Садовое Кольцо `899464` / Уральская ул. `3007515`, southwest | `3530477265` (0/2), `1580480564` (0/1), `1580480514` (0/0), `1580483444` (0/1), `1580483374` (0/7), `1580480804` (0/0), `1580487194` (0/0) | The existing northward public run stops short of a clean view; many targets are over 100 m even from the named road geometry. First check actual public forward coverage of the named streets; don't assume that frontage tracks are mapped/public. Leave the structures neutral until a photo identifies the same wall. |

Reproduce the counts with `area-buildings-v1.json` (accepted red-area
owned record, `building.id`, `anchorWgs84`) and the local MapToGame
`SceneArchive.open("data").evidence.pins`. Project the anchor and pin
WGS84 [longitude, latitude] through MapToGame `planar`; use strict
horizontal distance <75 m and <120 m, count only `availability ===
"downloaded"`. For the numerical rows the snapshot contained no
discovered-without-local-image record within 120 m. Keep that class
separate if refreshing the counts. The red boundary, uncertain
border records and real footprint are unaffected.

To reproduce the most consequential occlusions, project physical wall
edges from the source owner into the actual station's yaw/pitch/FOV;
inspect the picture against both the target and the positive foreground
occluder, not just the distance. Representative local station IDs:

- Встречная: `1408445695_648971941_23_1758789085` and
  `1408443369_648974378_23_1758789088`. Two exterior owners farther north
  are identified, but `1580394574` / `6799224764` are screened here.
- Садовый пер.: `1408409492_649031856_23_1759225505`,
  `1408424996_649033259_23_1759225482`. Group `1580484914` is also
  screened in its closer candidates; the large pale/orange façade on one
  side of the frame is outside the projected boundary.
- Садовое Кольцо, east: `1408433705_649034887_23_1691909554` and
  `1408430734_649031923_23_1691909194` overlap the screened `1580486064`
  target, not a confirmed complete facade.
- Southwest: `1408392265_649020471_23_1759223636`,
  `1408407965_649027679_23_1691909157`. Distant views with foliage and
  near neighbours; don't use them to extract a residential roof or facade.

A photograph must show the same target outline or a uniquely registered
part of it. Because foliage and fencing are not reliably encoded by the
wall projection, geometric line of sight alone is not evidence.

## Partial pass kept separate from complete building reviews

The closest `1408443542_648995665_23_1789969490` street view also shows
one brick wall of `1580394464` (2Г). At approximately 7–10 m the upper
visible brick rays hit its physical southwest wall first. Far viewpoints
do not independently confirm this roof; measured elevation is not
claimed. The separate partial builder changes only the confirmed
pigments on the visible wall section, retaining 3 m nominal height and
the exact source footprint, and is not a completed house. It can use
the same public street station as the adjacent orange box.

For `1580474764`, six alternative archival views still leave an
unambiguous view of only one plausible exterior fragment. Do not
promote the nearby gable, chimney or glass bay on that basis. The
facility-context candidates `1580616074`, `4353383166`,
`4353382956` and `6457155372` are not detailed in this pass.
