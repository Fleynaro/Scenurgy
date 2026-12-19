# Timber merchants, inns and market counters

[Buildings](../README.md) · [Builder rules](../AGENTS.md) · [Settlement scope](../../../docs/MEDIEVAL_SETTLEMENTS_HANDOFF.md)

The [public entry](index.ts) builds exterior or occupied stock in right-handed metres. It does not
own a street layout, road, pavement, people, vehicle, shop inventory simulation or furnished
interior. A coaching inn reserves an open side lane, a turning court and a rear store instead of
using the whole site as one building. A stall is an independent commission, not a model preset
or part of a larger house. Composition remains in the generation pack. There is no new
persistent Buildings edition, gallery card or default switch for modern commissions.

![Timber shop fronts and separate market counters in a Babylon HD reference street](trade-street.jpg)

This is a **pinned stock review street**, not evidence of automatic site selection or coherent
period street paving. See [the generation adapter](../../generation/resolver/timber.ts) for
both offers. Only the medieval era admits them; the two building needs share
`buildings.merchant`, while `market-stall` uses `buildings.market-stall`. Never advertise a
generic fallback for these. Address-keyed draws keep stock stable across LOD and page order.
`timberRecipe` computes the exact house/inn envelope and upper ridge without importing the
mesh builder. It deliberately returns no distant house for a low counter. An unsupported
control, an infeasible lease or a mismatched provider fails the request; no authorship with
explicit zero/false is silently overridden. No new network, lifecycle or cache is involved.

![Inn court seen from the lane with split billets under the repaired lean-to](wood-store.jpg)

## Editing

```ts
import { tradeProfile, MerchantStock, timberAccess } from "@scenurgy/buildings-pack/merchant";
const profile = tradeProfile({
  kind: "coaching-inn",
  // Standalone reproducible example. For variation supply a keyed [0,1) stream.
  sample: () => 0.49, detail: 1, cost: 0.7, warmth: 0.55, snow: 0.1,
  maxWidth: 13.1, maxDepth: 16,
  params: {
    floors: 2, joinery: "close", ridgeAlongZ: false, pitch: 1.14, lucarne: true,
    sign: true, emblem: "tankard", display: false, awning: false, doorRight: true,
  },
});
const anchors = timberAccess(profile);
const lod0 = new MerchantStock(profile).build(0);
```

[Profile](profile.ts) is the rule for derived defaults and dependent limits. Use the raw
dial set as input, not a returned survey with derived fields. Climate, cost and detail are
unit fractions; a more expensive block favours a third floor, snow favours a steeper pitch
and warmth favours shade. Detail zero omits discretionary counter, sign and awning on a
building unless explicitly requested. A standalone stall always has a counter. Sight and
collision never depend on the camera to add a threshold.

| Dials | Meaning and limits |
| --- | --- |
| `interior` | Boolean, omitted or false by default. Opens a house or inn including the yard store. Stalls are open counters. |
| `kind` | `merchant-house`, `coaching-inn`, `market-stall` |
| `width`, `depth` | Total leased metres, including any lane, court and apron. House 6.6–13 × 8–17; inn 10.4–17 × 13–22; counter 2.6–5 × 2.2–4. Defaults fit available maxima or vary with sample. |
| `laneWidth`, `yardDepth` | Inn only. 2.8–3.7 and 4.2 to depth minus 7.7 m; default lane 3.06–3.60, yard about a third of site depth. |
| `floors`, `storeyHeight` | House and inn only. Two or three storeys of 2.90–3.65 m. |
| `jetty`, `bays` | Upper projection 0–0.26 m, once only. Two bays up to one per 1.55 m of plinth, integer; default pitch about 2.2 m. |
| `ridgeAlongZ`, `pitch`, `lucarne`, `chimney` | Gable toward street or across plot. Rise/run 0.55–1.45; rise capped at 6.8 m. Optional dormers opposite the shaft; inn defaults both to on. |
| `joinery`, `shutters` | `plain` storage rhythm, `saltire` crossed framing or `close` upright panels. Inn defaults close. Hinged-looking leaves are static. |
| `doorRight`, `sign`, `emblem` | Boolean entrance side and board presence. Pictorial `tankard`, `loaf`, `key` or `leaf`; pigment on both faces, never text copied from a modern sign. |
| `display`, `awning`, `wares` | Attached counter on/off; shade independent of display. Freestanding shade defaults on. `pots`, `cloth`, `fruit` or `bread` alter the actual silhouettes. |
| `wallColour`, `stoneColour`, `roofColour` | Packed sRGB 0–0xffffff on buildings. Independent keyed defaults. |
| `beamColour`, `woodColour`, `canvasColour`, `wear` | Same colour range on all three uses; weathering 0–1, default 0.1–0.6. |

## Occupied trade houses

Set `params.interior: true` on a medieval pin. The [period rooms](../houses/interior/period.ts)
fit the stair and split landings to the measured body, leaving the jetty to project over
the ground frontage. The lower room is a shop or inn parlour. Timber upper floors lead
to private chambers off a passage. The yard store has a separate 1.25 m opening beside
the fuel rack. Wall piers, window panes and interior partitions retain independent contact
and damage geometry at every distance. The reserved lane remains outside the house.

![Shop with stone paving and joists](shop.png)
![Inn gallery leading to sleeping chambers](lodging.png)

With Vite on port 5186 run
`node --experimental-strip-types tools/provider-fixtures/interior-views.mjs buildings merchant 0 --pins`
and repeat with index 1. [Pins and views](interior-views.json) reproduce the HD studio images.
Near/Mid/Far source costs were 8117/6281/4713 triangles and 438150/339006/254334 bytes
for the shop, 8250/6536/4800 and 445596/353040/259296 for the inn. The
[walking test](../../../tests/integration/vector/building-walk.test.ts) checks entry,
stair travel, passage and yard access. [Profile tests](../../../tests/unit/vector-timber.test.ts)
check admission and measured panes. These are review candidates, without mobile timings.

## Geometry and validation

[Street openings](frontage.ts) face **+Z**. [Access](access.ts) returns local metre
`blocks`, `door`, optionally `lane` and `court`; transform all by the same yaw and translation.
With interiors disabled the wall stops at the back of a 420 mm recess. A leaf 91 mm thick closes it; the step
rises 78 mm and projects 230 mm. The door is a service target, **not** an opening action or a
walkable room. Stalls instead target the counter and block the counter plus installed posts,
not all standing space. Plot extents include overhangs and must not replace contact blocks.
The inn route runs along local +X's side towards −Z before turning left to the inner yard.
The default rear store is closed. The footprint is for pedestrian approach, not exact vehicle collision.

[Timber bays](frame.ts), [gable and roof](roof.ts), [counter](counter.ts) and signage
share measured local axes. Corners take load; storage panels do not contain glazing.
Far retains opening rhythm, cross-ridge, dormer masses, awning silhouette, apron, supports
and low grouped wares. Mid adds hardware, folds and stock groups. Near adds leaded lights,
tile courses, apron straps and turned stock. Work scales with floors × bays plus the bounded
wares and rafters. [Stock](stock.ts) uses one batch per active finish (17 in the occupied shop fixture), indexed
parts, live-lit timber, ashlar, plaster, clay and leaded lights. Occupied bays use separate glazing stock. Material tier is a renderer choice, not another local 2K dial.

The optional native preview `build(lod, true)` includes a fracture recipe for founded
masonry, separate glazing, woodwork, pottery and soft goods. Streamed geometry excludes
that temporary inspection data. Drapery and food do not borrow a false wood substance symbol:
they retain owners and swatches, but the pinned Buildings vocabulary has no textile/food
substance; this is not a complete persistent semantic or destruction registration.

Run `npx vitest run tests/unit/vector-timber.test.ts`. It checks aperture rhythm, extrema,
ray picks, semantic ranges, the actual yard turn, headroom, profiles and low-detail reductions.
Design references: [Southampton merchant house](https://www.english-heritage.org.uk/visit/places/medieval-merchants-house/)
for joined shop, dwelling and work use; [York inventory](https://her.york.gov.uk/Monument/MYO878)
as a reminder that later shop fronts should not be projected back in time. These are
procedural building families, not measured reconstructions of a particular landmark.

### Reproduce the review fixture

Use the vector generator with the two timber offers installed. Request page (0, 0) with
LOD 0, then 2. In the HD generation viewer at hour 13 set the 1280 × 720 camera to world
(77.3, 12.1, 88.6), target (63.4, 10.78, 60.0), vertical FOV 0.76 rad. The store view
is at (70.92, 6.68, 50.9) towards (62.75, 6.52, 48.6), FOV 0.91. Absolute terrain
height was 5 m in this capture. The [rear store](storehouse.ts) reserves its own solid
and stacks fuel under a lean-to; the court itself remains clear. The town planner,
ground, kerbs and other surrounding providers can evolve independently.

<details><summary>Exterior review map, no actor pins</summary>

```json
{"version":1,"mode":"exterior","seed":3801,"context":{"era":"medieval","urbanDetail":1,"density":0,"plantCover":0},"features":[
{"kind":"area","id":"market","role":"city","points":[{"x":-300,"z":-300},{"x":300,"z":-300},{"x":300,"z":300},{"x":-300,"z":300}]},
{"kind":"line","id":"high","role":"road","width":6,"points":[{"x":0,"z":72},{"x":128,"z":72}]},
{"kind":"point","role":"object","id":"shop0","at":{"x":46,"z":56.5},"yaw":0,"need":{"classId":"merchant-house","params":{"width":8.3,"depth":11,"floors":2,"emblem":"loaf","wares":"bread","jetty":0.21,"joinery":"plain","roofColour":6372658,"pitch":1.12,"sign":true,"display":true,"awning":true,"canvasColour":3758441,"wallColour":14458967,"ridgeAlongZ":true}}},
{"kind":"point","role":"object","id":"shop1","at":{"x":54.7,"z":56.1},"yaw":0,"need":{"classId":"merchant-house","params":{"width":8.5,"depth":11.8,"floors":3,"emblem":"key","wares":"pots","jetty":0.14,"joinery":"saltire","roofColour":9720893,"pitch":0.87,"sign":true,"display":true,"awning":true,"shutters":true,"canvasColour":8272686,"wallColour":16770483,"ridgeAlongZ":true}}},
{"kind":"point","role":"object","id":"shop2","at":{"x":66.1,"z":54},"yaw":0,"need":{"classId":"coaching-inn","params":{"width":13.1,"depth":16,"floors":2,"emblem":"tankard","sign":true,"awning":false,"display":false,"doorRight":true,"joinery":"close","pitch":1.14,"roofColour":5391680,"shutters":true,"ridgeAlongZ":false,"wallColour":14862752,"canvasColour":3233878}}},
{"kind":"point","role":"object","id":"shop3","at":{"x":77.9,"z":55.6},"yaw":0,"need":{"classId":"merchant-house","params":{"width":9.5,"depth":12.8,"floors":3,"emblem":"leaf","wares":"fruit","jetty":0.24,"joinery":"plain","roofColour":6895664,"pitch":1.08,"sign":true,"display":true,"awning":true,"canvasColour":3629129,"ridgeAlongZ":true}}},
{"kind":"point","role":"object","id":"shop4","at":{"x":87.4,"z":55},"yaw":0,"need":{"classId":"merchant-house","params":{"width":8.7,"depth":14,"floors":2,"emblem":"loaf","wares":"cloth","sign":true,"display":false,"awning":true,"canvasColour":15975241,"ridgeAlongZ":false}}},
{"kind":"point","role":"object","id":"shop5","at":{"x":57.5,"z":65},"yaw":0,"need":{"classId":"market-stall","params":{"width":3.6,"depth":2.75,"wares":"cloth","canvasColour":2906479,"awning":true}}},
{"kind":"point","role":"object","id":"shop6","at":{"x":62.1,"z":65},"yaw":0,"need":{"classId":"market-stall","params":{"width":3.7,"depth":2.75,"wares":"fruit","canvasColour":11164450,"awning":true}}},
{"kind":"point","role":"object","id":"shop7","at":{"x":78.6,"z":65},"yaw":0,"need":{"classId":"market-stall","params":{"width":3.6,"depth":2.75,"wares":"pots","canvasColour":7551020,"awning":true}}}
]}
```
</details>

As an additional offline check, the isolated provider scan requested seeds 1, 19, 28, 55,
1198, 9248, 84197, 834477, 9, 11, 2, 88, each with default, minimum and maximum site,
three uses, and all three tiers at cost 0.62, detail 1, sci-fi 1 under a medieval era.
All 324 requests respected their leases and strictly reduced triangle counts per tier.
The highest observed per-object payload was 395,622 bytes Near and 81,054 bytes Far,
counting position, normal and index buffers only; this is not a page or frame-time budget.
