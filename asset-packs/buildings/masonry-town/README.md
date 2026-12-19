# Warm masonry hilltown

[Buildings](../README.md) · [Builder gates](../AGENTS.md) · [Settlement placement](../../../docs/MEDIEVAL_SETTLEMENTS_HANDOFF.md)

These three independent stock programmes take surveyed dimensions in metres. They are not
Rothenburg stock recoloured warm orange, a replica of a real palace or three presets for
one box. Upper clay roofs, lime render, narrow lights, masonry arches, shady benches and
built-up landings set their character. The [Navarre Tourist Board’s guide to Olite](https://www.visitnavarra.es/en/olite/)
identifies the medieval galleries, tower and Plaza Carlos III. Its
[map of the old town](https://www.visitnavarra.es/documents/8191683/8519922/20190704%2BOlite%2BENG%2BDEF.pdf/b744aceb-0fc2-8863-0c58-d1869a8c00a3?t=1621584313275#page=2)
helps distinguish a place where small streets enter a public space from a continuous
defensive enclosure. We use the spatial hierarchy as a reference, not the modern paving,
restored battlements or precise dimensions.

![A compact tiled house and raised loggia in the native HD renderer](hill-street.jpg)

- **House** with an arched recessed entry. The default has a closed leaf.
  Enabling the interior opens the passage into a stone-floored home.
- **Loggia**: two split stone screens with genuine arches, open ground passage and an
  accessible upper covered deck. Side stairs can mirror; the same stair meets the real
  top landing. The facade does not claim to be a city gate or a fortified perimeter.
- **Court**: explicitly graded central stair and two level terraces, with optional stone
  seating and an offset shelter. It works as a flat court at rise zero. There is never a
  column or stair rail through the central pedestrian route.

## Parameters and native metre frame

```ts
import { hillProfile, masonryAccess, masonryBuilding } from "@scenurgy/buildings-pack/masonry-town";

const p = hillProfile({
  kind: "masonry-court", maxWidth: 10, maxDepth: 8,
  params: { rise: 1.64, routeWidth: 2.25, shade: true, bench: true },
  sample: () => 0.4, warmth: 0.65, detail: 1, royalty: 0.45, cost: 0.55, snow: 0,
});
const contact = masonryAccess(p);             // local, transform by the same yaw as the geometry
const previewMesh = masonryBuilding(p, 0);   // requested tier only
```

[Profile](profile.ts) is the source of truth for dial limits and defaults. A keyed fraction
from 0 inclusive to 1 exclusive changes individual eligible choices; it is not fed into
tessellation. Bright finish does not imply electric lighting. To change the age, fabric,
pitch, aperture, grade or functional access, edit the dial rather than the style label.

| Control | Range, units and purpose |
| --- | --- |
| `width`, `depth` | Footprint, in metres. House 5.4–11 × 7–15; loggia 8.6–15 × 8–15; court 7.2–16 × 6.2–15. All include their access and eave allowances. |
| `foundationDrop` | 0–2.4 metres below front grade, used for foundations and embankment supports, not a change to the doorway. |
| `floors`, `storeyHeight` | House only. One to three integer storeys, 2.62–3.35 m each. |
| `interior` | Boolean, off by default. House only. Enter through the arch and walk to all rooms. |
| `doorLeft`, `porch`, `shutters`, `chimney`, `plaster`, `twinLights` | Independent house switches. Porch is off by default. Plaster determines covering, not masonry support. |
| `bays` | Independent bay rhythm. Positive integer bounded by the clear width. Loggia requires 2 or more. |
| `ridgeAlongZ`, `hip`, `pitch` | Both roof axes are allowed. Hip fraction 0–0.78 (zero gabled); rise/run 0.21–0.63. |
| `stairLeft`, `stairWidth`, `galleryRise`, `arcadeRise` | Loggia only. Independent stair mirror; 1.18–1.64 m stair width; 2.65–3.14 m to deck; 0.43–0.85 m arch rise above springing. |
| `rise`, `routeWidth`, `shade`, `bench` | Court only. 0–2.4 m rise from +Z to −Z, 1.68 m minimum clear central apron. Shade and furniture do not alter grade. |
| `wallColour`, `stoneColour`, `roofColour`, `shutterColour` | Packed sRGB pigments, 0 through 0xffffff; rendered with metric relief and weathering. `wallColour` does not apply to a freestanding court. |
| `stoneBands`, `wear` | Independent fractions 0–1. Relief courses and material wear. No texture-size parameter. |

## Placement, support and LOD

The lane is at local +Z, up +Y. [Access](access.ts) contains local XY-height targets
and projected bearing rectangles with explicit bottom/top interval, not a whole-site
solid. The house grade pin is at the site edge and its leaf lies 299 mm behind the
front face; the threshold rises 80 mm. The closed version remains blocked behind the leaf.
Loggia exterior portal coordinates use the centre of the first bay, not the centre of
the building. All arch segments go around a real hole. The stair has a separate bridge
to the upper deck; the railing does not cross it. The court points low `(0, 0, D/2)` and
high `(0, rise, -D/2)` are level at the exact end of each landing. At a sloped site fit
*both* ends, not the mesh centre. A mismatched high approach on flat ground is not
proof of a connected route. Shortest allowed high-rise court has at least 280 mm treads.

[Adapter](../../generation/resolver/masonry.ts) opt-ins `masonry-house` and
`masonry-loggia` under `buildings.masonry-town` and `masonry-court` under
`buildings.masonry-court`. These are only for an explicit medieval era and never an
ordinary modern fallback. Invalid pins and footprint limits fail rather than make
a narrower or substituted model. `masonryRecipe` computes the roof datum and shape
without building triangles; a court is not a house proxy. Layered roof/stair components
remain separately pickable once installed. The collision geometry contract is exported,
not a claim that every game currently consumes these specific support volumes.

Three geometry tiers preserve entire passage and bridge, step run/rise/landings,
doorway, eave silhouette and apertures. Medium omits fine courses and joinery. Far
simplifies arch curves, eave hardware and benches; walking supports and visible spans
do not change. Materials use live stage lighting; HD/Ultra HD are renderer choices.
The optional fracture preview marks rooted masonry, prepared timber and glass through
the existing section recipe; procedural damage in a city is not registered here.
Work is linear in bays × floors plus tile courses and bounded arch subdivisions.
Run `npx vitest run tests/unit/vector-masonry-town.test.ts` for the geometric ray,
support and material tests; use the generator viewer for live review.

### Occupied house

Set `interior: true` on a medieval `masonry-house` request. The open variant
replaces the full foundation cap with three stepped bearing courses at the
80 mm threshold. It builds deep jambs and retains the actual voussoirs
overhead. Its [cold approach](access.ts) supplies the grade and entrance
only. [Game contact](../../../apps/client/games/drive/building-contact.ts)
instead reads structural ranges including the passage, treads, glass and
individual partitions. [Period rooms](../houses/interior/period.ts)
mirror the staircase opposite the door, leaving the central landing clear.
A narrow house gets communicating chambers. A wider one gets separate
openings from a side passage. The hill settlement generator keeps the
closed default unless an author explicitly enables the switch.

![Narrow plastered house](inside.png)
![Broad stone entrance](threshold.png)

Run `node --experimental-strip-types tools/provider-fixtures/interior-views.mjs buildings masonry-town 0 --pins`
with Vite on port 5186 and repeat for index 1. Both [fixtures](interior-views.json)
use the vector resolver and HD studio. Near / Mid / Far use 6,258 / 5,290 /
3,566 triangles and 337,980 / 285,708 / 192,612 raw mesh bytes for the
narrow house. The wider house uses 6,824 / 5,424 / 3,428 triangles and
368,592 / 292,992 / 185,208 bytes. The [route](../../../tests/integration/vector/building-walk.test.ts)
starts at street grade and reaches the rear chamber on level three using
both hands of the smallest footprint, maximum storey height and foundation drop.

### Review evidence

![The raised gallery has a real lower passage and a stair to its upper walk](gallery-passage.jpg)

![Court steps approach the shaded landing](graded-court.jpg)

Dwellings of 1, 2 and 3 floors use exposed stone and lime, different roof ends and
different bay rhythms. The same pinned block includes a three-bay public gallery and
a stone court with 1.72 m rise. The test deliberately uses flat terrain: it verifies
the stock only, not the missing upper route outside the court. Low court surfaces
project 22 mm above the nominal datum so they do not fight the soil depth buffer;
elevated high landings meet their declared grade. Do not use texture offsets as
colliders.

<details><summary>Reproduce the pinned asset review in the vector viewer</summary>

Install both masonry offers, request page (0,0) with geometry LOD 0, 1, and 2 and use
HD at hour 13. Terrain height is 5 m in this fixture. Overview camera (89,12,76) looks
at (63,9,51), vertical FOV 0.79 rad. The gallery view uses (69.1,6.69,59.28) towards
(63.7,7.81,50.3), FOV 0.83. The graded court can be viewed from (78.38,6.69,58.4)
towards (78.11,8.0,47.5) at 0.84.

```json
{"version":1,"mode":"exterior","seed":1293,"context":{"era":"medieval","urbanDetail":1,"density":0,"plantCover":0},"features":[{"kind":"area","id":"sun","role":"city","points":[{"x":-300,"z":-300},{"x":300,"z":-300},{"x":300,"z":300},{"x":-300,"z":300}]},{"kind":"line","id":"high","role":"road","width":4.6,"points":[{"x":0,"z":61},{"x":128,"z":61}]},{"kind":"point","role":"object","id":"town0","at":{"x":43,"z":50.8},"yaw":0,"need":{"classId":"masonry-house","params":{"width":6.6,"depth":9.4,"floors":1,"roofColour":10244409,"doorLeft":true,"hip":0.55,"porch":true,"plaster":false}}},{"kind":"point","role":"object","id":"town1","at":{"x":51.1,"z":50.2},"yaw":0,"need":{"classId":"masonry-house","params":{"width":8.4,"depth":10.6,"floors":2,"hip":0,"pitch":0.42,"porch":true,"plaster":true,"wallColour":15059106,"stoneBands":0.84,"twinLights":true}}},{"kind":"point","role":"object","id":"town2","at":{"x":63.4,"z":50.61},"yaw":0,"need":{"classId":"masonry-loggia","params":{"width":12.85,"depth":12.4,"bays":3,"arcadeRise":0.55,"hip":0.41,"ridgeAlongZ":false,"roofColour":11558203}}},{"kind":"point","role":"object","id":"town3","at":{"x":77.2,"z":51.9},"yaw":0,"need":{"classId":"masonry-court","params":{"width":12.2,"depth":10.4,"rise":1.72,"routeWidth":2.64,"shade":true,"bench":true}}},{"kind":"point","role":"object","id":"town4","at":{"x":88.1,"z":50.2},"yaw":0,"need":{"classId":"masonry-house","params":{"width":8.2,"depth":11,"floors":3,"hip":0.62,"twinLights":true,"stoneBands":0.68,"plaster":true,"wallColour":13341807}}}]}
```
</details>

The isolated provider scan built three uses × twelve seeds × three tiers × minimum,
maximum and ordinary site dimensions, including 0–2.4 m of foundation cut or court rise.
All 324 requests held their leases and preserved explicit values. The largest observed
Near mesh payload was 348,720 bytes (6,464 triangles), largest Far 103,128 bytes
(1,908 triangles), position/normal/index buffers only. Different page budgets and device
frame rates are not predicted by these per-object numbers. Modern/futuristic/missing
era requests in the native scan did not resolve to masonry stock.
