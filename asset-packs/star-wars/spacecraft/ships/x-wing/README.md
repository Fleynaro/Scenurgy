# T-65 X-wing starfighter

![Red Five, four S-foils deployed · Babylon HD](hd.jpg)

Choose **Star Wars → Vehicles → T-65 X-wing starfighter** in Models. Start from Red Five, Hangar, Blue or Gold and change any field. A preset supplies values, not a geometry branch. The reference is the Alliance-era T-65, not the Resistance T-70. See the [Star Wars Databank](https://www.starwars.com/databank/x-wing-starfighter). Proportions, fittings and the 12.5 m working drawing are artistic choices based on the supplied views, not canonical measurements.

## Articulation and access

| Folded · engines dark | Deployed · full engine light |
| --- | --- |
| ![Folded S-foils and dark lenses](live-closed.jpg) | ![Deployed S-foils and powered lenses](live-open.jpg) |

In **Interactions**, move **S-foils** and **Engine power** independently.
Each engine follows its wing; the brightness slider controls its lens, not
the cockpit. The parked model omits live deployment to keep its feet on
the deck. Both Babylon frames use Red Five without a resident, **Near**,
**Ultra** geometry, **HD** materials and the same camera. The controls
operate after construction: 20,648 triangles and 42 model draws at both
endpoints. [Quality and live pose check](../../../../../tests/integration/assets/cockpit-quality.test.ts)

![Hangar: folded wings, extended landing feet, raised canopy and idle drives](parked.jpg)

With **S-foils · deployment** at zero the upper and lower leaves lie parallel. The four leaves rotate through `±spread × opening / 100` about root bearings 48 mm apart. Each intake, nacelle, stripe and wingtip follows its own rigid leaf, not a separate visual interpolation. The base plane is stable in flight. With `gear` on, the solver raises the keel above the requested minimum stance if the widest deployed tip or engine would cross the deck. The rear struts follow the lower nacelles; all three soles remain horizontal.

![Raised canopy and independent pilot seat in the boarding pose](boarding.jpg)

The rear pivot lifts the canopy up to 90°. A genuine cut-out in the skin and split body proxies leave the seat accessible. The pilot station includes a sliding upholstered seat, adjustable backrest, footwell, centre stick, banks of instruments and side controls. The eye follows the seat. This is a static pose and mounting contract, not animated boarding, character fitting or flight simulation.

![Pilot eye with the front pane closed; camera angled down at the instruments](cockpit.jpg)

### First-person geometry

| Standard geometry                             | Ultra geometry                                       |
| --------------------------------------------- | ---------------------------------------------------- |
| ![Standard, pilot eye](./x-wing-standard.jpg) | ![Ultra, identical eye and lens](./x-wing-ultra.jpg) |

The [comparison plan](./flight-deck-review.json) holds preset, **Near** LOD,
**HD** materials, `eye`, aim and field of view fixed. Change **Geometry**,
not texture resolution. Eco reduces round sections; Standard is the unchanged
default. High and Ultra use [shared instrument tooling](../../shared/instrument-face.ts).
Both the raked side clusters and the main panel carry recessed dial plates, rolled lips, raised graduation marks, separate indicator apertures, screen rulers and panel retainers. The upper profile adds grip ribs, secondary readout ticks, and finer samples on the canopy seals and instrumentation.

The dials are decorative, not live telemetry. All tiers retain the same
material groups, semantic part slots, canopy mechanism and optional droid.
At preset 0 the airframe alone uses **16,692 / 17,360 / 18,694 / 20,648** triangles
(Eco / Standard / High / Ultra). The second and third distance cuts and
`interior=false` bypass these detail passes. See the
[card regressions](../../../../../tests/integration/assets/cockpit-quality.test.ts).

## Dorsal berth

![Mounted R2 between the intake lips, immediately aft of the canopy](well.jpg)

The airframe owns a **0.87 × 0.62 × 0.765 m** open well at drawing scale. Its rectangular floor, walls and open centre are modeled at every LOD. The removable surround conceals the carriage while allowing the head to protrude. Turn off both `astromech` and `collar` to inspect the service aperture. The resident comes from the independent [droid builder](../../../props/droids/astromech/README.md) via the [shared adapter](../../shared/astromech-bay.ts); no imitation dome is built into the hull. The Models composition is visual. A persistent host must bind the separate resident to the exposed deck port.

![Blue, partly deployed, looking into the drives with the service aperture uncovered](rear.jpg)

## Controls

Dimensions in metres below refer to the working drawing. `length` applies a uniform `length / 12.5` scale to that entire drawing, including the cockpit, resident and anchors. Widths are not recomputed from the airborne projected silhouette. Colours are packed sRGB integers from 0 to 0xFFFFFF. See the [typed airframe schema](parameters.ts) and [shared berth schema](../../shared/astromech-well.ts) for defaults and increments.

| Area                | Controls and accepted values                                                                                                                                                                                                                                                              |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Planform            | `length` 10–15 m; `span` 10–13.5 m between folded tip axes; `tipChord` 1.23–1.9 m; `sweep` −0.23…0.55 m aft offset; `opening` 0–100%; `spread` 8–18° per bank.                                                                                                                            |
| Hull and drives     | `noseWidth` 78–118%; `noseDrop` 0–0.34 m; `engineRadius` 0.46–0.62 m; `engineRibs` 2–9; `spires` toggles long tip fittings; `exhaust` 0–100% emission.                                                                                                                                    |
| Landing and service | `gear` toggles three struts and deck view; `stance` 1.64–2.2 m minimum parked axis; `collar` toggles the removable socket surround.                                                                                                                                                       |
| Cockpit             | `interior` toggles fittings and pilot anchors; `canopy` 0–90°; `frame` 76–132% gauge; `opacity` 5–94% pane opacity; `seatSlide` −0.05…0.1 m toward nose; `backrest` 5–16°; `instruments` 0–100% indicator emission.                                                                       |
| Markings            | `markings` toggles wing patterns; `bands` 0–8 squadron bars; `stripe` 0–120% cheek width; `seams` toggles service panels and ducts.                                                                                                                                                       |
| PBR                 | `bodyColor`, `patchColor`, `paintColor`, `trimColor`, `frameColor`, `glassColor`, `seatColor`, `glowColor`; `wear` and `polish` each 0–100%. The shared procedural wear is evaluated on the surface, not lit into a texture. Only instrument lights and drive apertures emit on the ship. |
| Models composition  | `astromech` includes the resident; `droidSeries` selects its shared recipe; `customEnamel` enables `droidAccent` colour; `domeTurn` −160…160°; `lod` near / mid / far is independent of HD lighting quality.                                                                              |

## Host contract

```ts
import {
  decodeXWingParameters,
  xWingAnchors,
  xWingConstruction,
} from "@scenurgy/star-wars-pack/spacecraft/x-wing";

const p = decodeXWingParameters({ opening: 37.5, canopy: 65, gear: true });
const construction = xWingConstruction(p);
const { seat, eye, pads, deck, lip, astromech } = xWingAnchors(p);
```

Coordinates are ship-local metres: +Y up and +Z toward the nose. `seat` and `eye` exist only with a fitted cockpit. `deck` and the three contact `pads` exist only with the gear extended. `lip` is the top centre; `astromech` is the lower sole contact (contract `star-wars:hand.deckMount`, version 1). Attachment poses in the SDK are part-relative; the helper resolves them into the ship frame. Collision is a kinematic proxy, not an optical surface. Per-material batches retain named per-part hit ranges. Glass has its own transmissive slot.

`linkXWing(pin)` and `xWingInspectionManifest()` expose the provider and its vocabulary as an opt-in inspection edition. The installed pack lock and previously saved worlds do not change. Send only airframe controls to the SDK provider; the Gallery owns the independent resident controls and view selection.

## Visual and geometry checks

| Red Five, same camera | Triangles | Mesh bytes | Subject batches |
| --------------------- | --------: | ---------: | --------------: |
| Near                  |    25,916 |  1,531,896 |              20 |
| Mid                   |     9,652 |    572,424 |              16 |
| Far                   |     5,324 |    318,264 |              14 |

These figures include the separately fitted resident but exclude the orbit background, live lighting and shadow pass. The **airframe alone** declares hard per-level limits of 24,000 / 10,000 / 4,400 triangles. Mid reduces the tessellation and instrument detail; far omits the pilot fittings while retaining the open well, canopy, drive silhouette and ports. Bounded geometry is not a mobile frame-time measurement.

![Mid representation from the Red Five camera](mid.jpg)
![Far representation from the Red Five camera](far.jpg)

At the same near camera the [tier comparison](quality-review.json) held subject geometry and all 20 batches fixed. Each orbit view added one sky draw (21,844 bytes), with no per-ship image maps. Eco limited the viewport to 1365 × 768, shadows to 512² and anisotropy to 2×, without a probe. Standard and HD retained 1536 × 864 and a 32,760-byte probe, using 1024² / 2048² shadows and 4× / 8× anisotropy. The canopy and specular highlights change in Eco; the silhouette and paint patterns do not. These are buffer counts and configured map sizes, not GPU timings or total GPU memory.

Native Babylon/Chromium captures, 1536 × 864, HD lighting, Scene on, studio at its default gain, ship seed 65. Reproduce from the repository root with a **new** output directory and the [camera plan](hd-review.json):

```sh
SCENURGY_REVIEW_SCOPED=1 SCENURGY_REVIEW_WIDTH=1536 node tools/provider-fixtures/asset-review.mjs /tmp/t65-review asset-packs/star-wars/spacecraft/ships/x-wing/hd-review.json
npx vitest run tests/integration/assets/x-wing.test.ts tests/integration/assets/gallery-render-evidence.test.ts
```

## Live flight deck
Select **Red Five - live flight deck** (or enable **Detailed cockpit** with **Pilot furniture**).
At Near or Mid detail, the **Pilot: instrument panel** camera takes the existing adjustable seat's eye point.
Dual upright CRTs beneath individual sunshades, an independent circular port scope, an industrial breaker strip and stick and throttle on separate pivots. Controls and instruments are separately named, measured geometry. SpaceSim supplies live signals; the standalone Models viewer does not invent contacts or damage. Far deliberately sheds the instrumentation.
Reference: [Squadrons gameplay still](https://www.pcgamesdatabase.de/titles/2020/starwarssquadrons/sshot65.jpg); [Crocq Clement, Squadrons X-wing cockpit concept](https://crock.artstation.com/projects/J9WXdn).
All geometry and finishes are original and procedural; no source images are shipped.
