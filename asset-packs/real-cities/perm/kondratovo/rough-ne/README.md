# Kondratovo / NE: first architectural pass

Each geographic owner has one independent TypeScript builder inside its source sheet's `chunks/.../rough-ne/` directory, with no mutable preset shared between addresses. Source polygons, their original roof tessellations, known heights, holes and joins are loaded from the **existing** gameplay cell. Neither reseeding nor a second copy of the polygons is involved. `owners.json` columns: group ID, geographic owner sheet, runtime cell, group classification, selection confidence, part count, confidently matched mapped residential door count, exterior evidence.

**Coverage:** 71 whole groups in this assigned sector of the selected area. 14 have earlier owners (retained; never returned by this draft list). 57 new independently editable owners comprise 70 map parts: 31 confidently within the selected polygon and 26 boundary-review. Centre split uses **whole outer-ring extent** in local ENU, not one polygon per tile fragment. 37 are classified only as structures; do not pretend they are all residences. No positive unambiguous mapped residential door falls within the 0.55 m exterior match tolerance in this new set. Existing mapped entrances and street surfaces in the combined settlement are unchanged.

**Photographs:** the dark-glazed tower `4499845020` is confirmed by three public street viewpoints. Brick, pale wall fields and recessed dark glass on the visible corner use the source wall indices; outer forms and archive verticals (48 m and 3 m) remain independent. Two street approaches to `1580394984` (№32) support warm masonry and a dark pitched roof. Its slope is **indicative**, not a calibrated ridge elevation. Neither owner is a fully verified façade. The warm masonry house containing the archived №30/31 labels (1580384364) now has the independently visible high gable over **only** the 8 m central source part; all five original volumes are retained. №42 (1580394794, boundary review) has a tall, dark expressively pitched silhouette seen in three different public field views. At the same station its heading is about 119°, not the adjacent №41 at 146° or №45 at 167°. A roof-ray sweep against №42’s unchanged physical polygon gives indicative ranges of about 11.9–15.4, 11.3–13.9 and 12.0–15.6 m across the three views, without claiming survey elevation or cadastral precision. Both new scopes are partial exteriors only; the low weights do not invent doors. See the station IDs in those two building files. Other owners retain a provisional outer shell; an opening rhythm on ordinary residential volumes is an approximation, not survey evidence. Source-only ancillary buildings have neither invented rows of windows nor invented doors. The nearest checked views for `1580390954`, `1580391474`, and `1580394574` show foreground walls, fences or nearer houses; none was promoted by proximity alone. Map photos are not bundled or used as textures.

`northeastLoads` is a lazy registry; keep it separate from the complete exterior-review count. Near/Mid/Far use the same fixed footprint. `northeastPartialFacadeIds` is a subset of the rough records, not extra buildings. No people, vehicles, path recalculation or indoor layouts.

Further line-of-sight review: all 14 remaining residential/mixed rough groups were searched for alternate public street viewpoints with an occlusion filter and up to three saved dated views. Thirteen had at least one candidate; the source photos still showed nearer buildings, walls or vegetation over the projected exterior, and one had none within 115 m after rejecting obstructed rays. No hidden or ambiguous facade was promoted. The geometric filter is a candidate selector, not evidence that a building is visible.

Tower ground floor: three public camera stations show dark masonry across the base, deep-framed commercial glazing below the russet/white upper elevations, and multi-storey glass loggias. These features run only on calibrated exterior wall indices. Repeated pane spacing is approximate, not a survey count; no storefront names or door locations are inferred.

## Street-visible architectural group

The pale warm-brick №32 has a distinct second gable toward the street joined
to the main hipped planes inside its unchanged polygon. For №42 the observed
broad northern belt and recessed bays are cut against the unchanged source
walls under the previously recorded high roof. For the shared №30/31 volume,
the one clearly visible short wing is separately pitched; the high east
glazing and lower masonry band remain on their own wall parts. The five
source components were not amalgamated or moved. Approximate street-facing
bays and the photo-derived roof profiles stay inactive in archive mode.

A fifth partial exterior, 1984739701, has the characteristic ochre wall and
orange/blue bands clearly seen from three public locations. Only its west
face is drafted from those photographs and its six metre archive top is
unchanged. No entries, routes to premises, interiors or private sides were
inferred. Partial owners remain separate from fully qualified
address/model counts.

## Three smaller visible street-facing volumes

The low metal hip of 6799776254 is visible from different exterior vantage
points and clips to the original long single-storey shell. The upper fascia
of 4123505952 is recorded separately from the wall in front of it. Near the
other street, 4137120606 has distinctive pale cladding with blue accent faces
under a low cap. For the latter two, the original three-metre top remains
intact. These three additions are partial exteriors only; they neither
describe nor infer entries, privacy screens, adjacent playground enclosures
or hidden surfaces. No source geometry packet or panorama is replaced.
