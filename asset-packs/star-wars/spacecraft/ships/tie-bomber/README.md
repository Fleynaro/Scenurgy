# Imperial TIE/sa Bomber

![Default twin hulls and inward-folded arrays in orbit](hd.jpg)

**Pilot eye → Near** exposes [four independent cockpit geometry tiers](../../shared/tie/README.md#pilot-station-geometry), from Eco fittings to a raised Ultra instrument panel. The material selector remains independent.

The TIE/sa keeps **one** [TIE family cockpit](../../shared/tie/construction.ts) and adds a second, opaque cylinder. From the front, the crew viewport is on the viewer's left. The dark spot at the centre of the other dome is a recessed metal plate, not a second window. From behind, both ends are sealed.

The two supplied front-quarter studies inform the proportions and panel layout; the separate TIE aft study informs the shared grille. See the [Star Wars TIE Bomber entry](https://www.starwars.com/databank/tie-bomber) for the identification. The generated geometry is procedural; the dimensions below are modelling choices, not canonical measurements.

![Two different opaque rear caps, with one collar and pair of red lamps](rear.jpg)

## Models and integration

Open **Models → Star Wars → Imperial TIE Bomber**. Imperial TIE/sa, Hangar inspection, Pilot eye, Cabin inspection, Dorsal entry and Depot rebuild are six editable starting points. The last one changes casing length, offset, cap, wear, trim, array taper and both bends while using exactly the same code. No style switch chooses prebuilt geometry.

```ts
import { bomberAnchors, buildTieBomber } from "@scenurgy/star-wars-pack/spacecraft/tie-bomber";

const edits = { parked: true, opening: 104, gap: 0.6, upperFold: 82, lowerFold: 47 };
const near = await buildTieBomber(0, edits);
const { mouth, seat, eye, grips, boarding, feet } = bomberAnchors(edits);
```

The inspection provider is for Models, not a replacement for a signed World installation. Pass **physical** fields to the builder. The card also takes `lod` (near, mid, far) and `view` (hull, pilot, seat, hatch). The pilot and seat cameras fall back to the exterior if the interior is omitted or the far mesh is selected. Renderer HD quality is independent of these geometry levels.

![Hangar preset, separated hubs and raised hatch](hangar.jpg)

## Coordinate frame, fit and surface identity

- Metres, Y up, Z forward. The crew shell stays centred on `[0, height / 2, 0]`, even when the gap changes. With radius `r`, the auxiliary radius is `q = r × barrel / 100` and its centre shifts by `pitch = r + q + gap` along +X. Both aft closures follow `-r - extension`.
- [Casings](casings.ts) lathe the two sleeves around their own axes and join them with a saddle. The auxiliary nose narrows to a closed well. Its vents, slats and clasps follow the dome instead of sitting on one flat disc. The family module supplies the forward panes, frame, hinged hatch, pressure shell, upholstery, controls, aft grille and their contacts.
- [Collectors](collectors.ts) place the hubs at X = `-span/2` and `pitch + span/2`. The centre web, two returns and both sides of each cell share stations at the bends. Independent upper and lower percentages use the available pylon run, so increasing the radius does not push a tip through the adjacent skin. Sweep shifts the ends fore/aft; taper changes their chord. The exterior camera fits this asymmetric outline, not the origin of the crew sphere.
- The construction retains assembly, subpart, occurrence and surface-slot identities across geometry levels. Panes, lid, seat, grille slats, clasps, saddle strips, panel cells, rails, hubs and contact runners remain distinguishable even when batched by finish. Omitted details do not produce coarse-mesh hits. Only the forward crew panes transmit light. PBR paint, metal, glass and emissive lenses respond to the shared stage; shadows and lighting are not painted into the ship.
- With `interior` enabled, the seat, eye and grip anchors describe a fitted static cabin. Opening the hatch at least 90° exposes the boarding port. `parked` supplies deck contacts at Y = 0. These are attachment and inspection data, not an animated character boarding sequence, flight controls or a combat simulation.

![View through the front window from the shared pilot eye](pilot.jpg)

![Dorsal access through an open, hinged lid](entry.jpg)

## Local evidence

Babylon / Chromium 134, 1536 × 864, HD. Default mesh totals exclude stage geometry. Batches refer to geometry, not all shadow/render passes. No mobile throughput claim.

| LOD | Detail retained                                                       | Triangles |     Bytes | Batches |
| --- | --------------------------------------------------------------------- | --------: | --------: | ------: |
| 0   | Cabin, cap slats, trim and fine conductors                            |    24,364 | 1,393,032 |      13 |
| 1   | Fitted cabin and reduced surface divisions                            |    10,612 |   616,632 |      12 |
| 2   | Closed ends, forward glazing, hatch, paired shells and folded outline |     2,996 |   175,992 |       9 |

The all-maximum assignment measured 27,776 / 11,368 / 3,044 triangles. The focused tests check real face intersections from both ends, an open throat versus a closed lid, parked contacts, independent framing extremes, invalid controls, budget refusals, all six examples across all three geometry levels and isolation from installed World symbols.

Run from the repository root with the local Chromium fixture available. The output directory must not exist. [The review plan](review.json) also generates the underside, cockpit reverse view, rebuild and medium/far checks.

```sh
npx vitest run tests/integration/assets/tie-bomber.test.ts --minWorkers=1 --maxWorkers=1
SCENURGY_REVIEW_SCOPED=1 SCENURGY_NO_GAMEPADS=1 SCENURGY_REVIEW_WIDTH=1536 \
  node tools/provider-fixtures/asset-review.mjs review-tie-bomber asset-packs/star-wars/spacecraft/ships/tie-bomber/review.json
```

## 66 physical controls

### Twin cylinders

| Key         | Meaning                             | Range        | Default |
| ----------- | ----------------------------------- | ------------ | ------- |
| `gap`       | Separation between skins            | 0.31–0.96 m  | 0.43    |
| `barrel`    | Second cylinder / crew diameter     | 88–112 %     | 101     |
| `extension` | Hull aft extension                  | 1.28–3.35 m  | 1.96    |
| `offset`    | Second pod nose offset              | -0.25–0.36 m | 0.06    |
| `crown`     | Dome depth / second cylinder radius | 33–72 %      | 54      |
| `recess`    | Centre recess / dome radius         | 17–32 %      | 25      |
| `vents`     | Radial grille count                 | 5–12         | 8       |
| `blades`    | Slats per grille                    | 3–12         | 8       |
| `clasps`    | Paired centre clasps                | on / off     | on      |
| `strips`    | Longitudinal casings                | 8–18         | 12      |
| `bands`     | Aft bands per barrel                | 1–5          | 3       |
| `spine`     | Bridge ridges                       | 0–12         | 7       |
| `chin`      | Ventral fairing                     | on / off     | on      |
| `drop`      | Ventral fairing depth               | 0.22–0.62 m  | 0.49    |

### Bent arrays

| Key          | Meaning                  | Range        | Default |
| ------------ | ------------------------ | ------------ | ------- |
| `centreBand` | Straight section height  | 1.36–1.88 m  | 1.43    |
| `upperFold`  | Upper return / pylon run | 10–98 %      | 93      |
| `lowerFold`  | Lower return / pylon run | 10–98 %      | 93      |
| `ribStation` | Chord divider from aft   | 27–73 %      | 58      |
| `sweep`      | Tip aft sweep            | -0.45–0.63 m | 0.12    |
| `shoulder`   | Hub along aft cylinder   | 27–62 %      | 39      |

### Solar arrays

| Key        | Meaning                     | Range       | Default |
| ---------- | --------------------------- | ----------- | ------- |
| `height`   | Overall height              | 4.6–7 m     | 4.82    |
| `span`     | Hub spacing minus pod pitch | 5–8.4 m     | 5.8     |
| `chord`    | Full chord                  | 4.5–8 m     | 5.72    |
| `taper`    | Tip chord / centre chord    | 42–83 %     | 82      |
| `gauge`    | Rail thickness              | 0.08–0.18 m | 0.12    |
| `rim`      | Border inset                | 0.09–0.21 m | 0.19    |
| `spoke`    | Collector divider width     | 0.07–0.18 m | 0.11    |
| `channels` | Conductors per sector       | 0–36        | 27      |
| `hub`      | Hub radius                  | 0.41–0.75 m | 0.56    |
| `lugs`     | Hub shoes                   | 6–18        | 12      |
| `spar`     | Spar radius                 | 0.17–0.3 m  | 0.28    |
| `flare`    | Pylon root height           | 0.9–1.38 m  | 1.16    |
| `parked`   | Deck runners                | on / off    | off     |

### Pressure shell

| Key           | Meaning              | Range         | Default |
| ------------- | -------------------- | ------------- | ------- |
| `radius`      | Pod radius           | 1.14–1.34 m   | 1.19    |
| `port`        | Viewport radius      | 0.61–0.77 m   | 0.77    |
| `centre`      | Centre pane radius   | 0.2–0.35 m    | 0.31    |
| `strut`       | Mullion width        | 0.024–0.054 m | 0.048   |
| `hatch`       | Hatch clear diameter | 0.78–1.04 m   | 0.88    |
| `opening`     | Hatch rotation       | 0–110 °       | 0       |
| `panelCount`  | Hull divisions       | 6–18          | 12      |
| `hatchGrille` | Hatch vents          | on / off      | on      |

### Cockpit

| Key          | Meaning                 | Range        | Default |
| ------------ | ----------------------- | ------------ | ------- |
| `interior`   | Fitted interior         | on / off     | on      |
| `seatWidth`  | Cushion width           | 0.42–0.54 m  | 0.48    |
| `seatDepth`  | Cushion depth           | 0.4–0.5 m    | 0.45    |
| `seatHeight` | Seat top above deck     | 0.39–0.5 m   | 0.44    |
| `slide`      | Seat travel             | -0.06–0.06 m | 0       |
| `padding`    | Backrest ribs           | 3–10         | 6       |
| `yokeReach`  | Column offset           | 0.34–0.47 m  | 0.39    |
| `gripSpan`   | Grip spacing            | 0.38–0.52 m  | 0.45    |
| `console`    | Instrument shelf height | 0.51–0.62 m  | 0.57    |
| `keys`       | Controls per bank       | 4–12         | 8       |
| `steps`      | Boarding stirrups       | on / off     | on      |

### Finishes

| Key          | Meaning           | Range   | Default |
| ------------ | ----------------- | ------- | ------- |
| `hullColor`  | Pod paint         | RGB8    | #b5bbc4 |
| `edgeColor`  | Rails and collars | RGB8    | #a3acb6 |
| `panelColor` | Collector cells   | RGB8    | #17191e |
| `glassColor` | Smoked glass      | RGB8    | #182431 |
| `metalColor` | Pylon metal       | RGB8    | #717a89 |
| `wallColor`  | Interior panels   | RGB8    | #3a404a |
| `seatColor`  | Seat vinyl        | RGB8    | #202329 |
| `opacity`    | Window opacity    | 4–88 %  | 68      |
| `wear`       | Paint wear        | 0–100 % | 34      |
| `gloss`      | Lacquer gloss     | 0–100 % | 43      |

### Practicals

| Key           | Meaning              | Range   | Default |
| ------------- | -------------------- | ------- | ------- |
| `signalColor` | Instrument LEDs      | RGB8    | #ff2741 |
| `lampColor`   | Work lights          | RGB8    | #d7f3ff |
| `signal`      | Instrument intensity | 0–100 % | 68      |
| `lamp`        | Cabin illumination   | 0–100 % | 48      |
