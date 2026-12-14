# CR90 corvette · Tantive IV

Open **Models → Star Wars → CR90 corvette · Tantive IV** (`star-wars/cr90`).
The first editable preset is the Episode IV blockade runner. All three
presets use the [same provider](builder.ts). There is no model file,
photograph on a card, forced camera, or preset-name switch in the generator.

![Default, from above the port bow](hd.jpg)
![Stern quarter: staggered bank and service fairings](rear.jpg)

## Visual study, before construction

| Question                              | Reference used                                                                                                                                                                                                                            | How to check the generated result                                                                                                                                                                                                                                                                                                                    |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Identity, length and in-flight colors | [Star Wars Databank: Tantive IV](https://www.starwars.com/databank/Tantive-IV), including the Episode IV clip                                                                                                                             | 126.68 m nose ridge to aftermost rim. Red over warm off-white, not a blue CR70.                                                                                                                                                                                                                                                                      |
| Front and forequarter                 | [Jeff Groves' photographs of the filming miniature](https://inchhighguy.wordpress.com/2019/05/04/princess-leias-tantive-iv-model-from-star-wars-episode-iv/), IMG_3648, 3650, 3651                                                        | Transverse tapered cheeks with inset circular caps, red tips, a clipped dark visor above the paired bosses, narrow neck and rising spine.                                                                                                                                                                                                            |
| Shoulders, upper fittings and collars | Same survey, IMG_3651, 3652, 3655, 3657                                                                                                                                                                                                   | Paired domes per side, curved rectangular reflector on a braced mast and transverse red-rimmed seals. The [Johnston production dyeline](https://propstore.com/product/star-wars-a-new-hope-1977/lot-414-matted-printed-joe-johnston-tantive-iv-production-dyeline) is earlier design evidence; the photographed dish wins over a round concept dish. |
| Side and rear                         | Same survey, IMG_3653, 3654, 3668 and 3671, [side detail](https://www.therpf.com/forums/attachments/58d7fea067ec68aa475b7092aac5b3b1-jpg.1555402/)                                                                                        | Swept yokes, top access panels, grouped pipes, service rings and lower stripe. The middle three disks sit half a pitch inboard of the outer four in each adjacent row.                                                                                                                                                                               |
| Obscured plan and underside           | [Supplementary multi-view drawing](https://i.pinimg.com/originals/55/69/97/556997260e4cd6048a49b5f6d89ac2ae.png), [replica underside](https://image.invaluable.com/housePhotos/bradfordsauction/72/745972/H22021-L328887793_original.jpg) | Used only to cross-check station spacing, lower pod positions and keel where hidden in the walkaround.                                                                                                                                                                                                                                               |

Only the overall length is an official dimension here. Cross-sections and
station spacing are proportion fits, not a laser scan; individual seams,
service runs, light intensities and unphotographed surfaces are inferred.
The two additional configurations illustrate controls, not canon ships.
None of the reference photographs is redistributed in the pack.

| Bow                            | Aft                                           |
| ------------------------------ | --------------------------------------------- |
| ![Bow](bow.jpg)                | ![Aft](stern.jpg)                             |
| ![Starboard profile](side.jpg) | ![Keel](keel.jpg)                             |
| ![Plan](top.jpg)               | ![Studio inspection: drives off](control.jpg) |

## Generation and inspection

[Drawing coordinates](drawing.ts) are metres, with the origin midway along
the longitudinal extent, +Z to the bow, +X starboard and +Y up. The uniform
scale is `length / 12668`; X additionally takes `beam / 100`. The bridge
axis is at Z = 56.35, service cross-tube at −18.65 and aft rim at −63.34
before scaling. [Bridge](bridge.ts), [hull and shoulders](hull.ts),
[communications and collars](comms.ts) and [drive bank](bank.ts) emit into one
ordered [construction survey](construction.ts). Geometry uses the requested
LOD only. Paint batches retain individual triangle owners instead of
substituting the whole mesh for the selected component.

The semantic root is `hull`; separate owners include `viewport`,
`port.bridge`, `starboard.dock.plug`, the reflector and the eleven
`upper0.aperture` … `lower3.aperture` disks. Both outward registration
ports (`port.ring`, `starboard.ring`, contract `star-wars:cr90.serviceRing`)
survive every LOD. These are sealed exterior marks, **not** walkable
passages. The reflective command pane is opaque; no cockpit or interior
is implied by an optical hit. Contact boxes are coarse proxies, not
picking surfaces. The receiver turns independently after generation, if fitted. Its slider is one full 360° revolution.

The Models card opts into [shared spacecraft fracture](../../shared/fracture/frames.ts)
with closed machinery stock, bundled runs in narrow shafts and collars,
a distinct glass overlay and individual drive supports. Exterior gaps
between nacelles remain space. This is not a new persistent World lock:
the inspection manifest opts into `star-wars:cr90Corvette`, while the
durable base recipe stays kinematic.

## Live inspection

**Interact** operates on the existing model without a new build. Select
an individual tip, sleeve or base in the viewport or use its occurrence
path in the inspector. [The CR90 display rig](controls.ts) has a separate
turn, lift and short **Preview** action per mount. The tip slides back
and returns once, carrying the current lift and turn with it. Only the
selected assembly moves. Near and Mid include two central twin mounts
and four small shoulder mounts. Far drops the small finials and their
controls. The paired mounts and the optional antenna stay available.

The **Engine power** slider independently dims the 11 core disks and
their 11 rims together, not the service lamps. The generated `driveLight`
is the initial fraction in percent. The dark Studio preset can be brought
back to full brightness without replacing the geometry. These controls
only pose a display model and change material emission. They do not drive
flight or spawn projectiles.

## Controls

[Source of truth](parameters.ts). Ranges are inclusive integers; percentage
multipliers are relative to the drawing unless otherwise specified. Paint
fields are packed RGB. The design edition is `star-wars:cr90-v1`.

| Controls                                    | Meaning and admitted values                                                    |
| ------------------------------------------- | ------------------------------------------------------------------------------ |
| `length`, `beam`, `neck`, `spine`           | 8,800–17,600 cm; width 88–115%, neck girth 86–112%, main radius 92–107%.       |
| `bridge`, `taper`, `fascia`, `cheek`        | Span 87–116%, end radius 60–78%, visor width 80–115%, red band length 54–163%. |
| `sides`, `domes`, `pods`                    | Shoulder width 95–113%, dome height 66–128%, 2–5 pods per side.                |
| `collar`, `hatch`                           | Extension 95–112%, seal diameter 80–106%.                                      |
| `receiver`, `dish`, `mast`                  | On/off; reflector width 67–122%, mast height adjustment 80–130%.               |
| `diameter`, `aperture`, `ribs`, `fan`       | Sleeve 90–105%, throat 76–116%, 10–21 flutes, 17–34 radial dividers.           |
| `lines`, `stripe`                           | Independent switches for the external pipe harness and lower outer stripe.     |
| `paint`, `ivory`, `trim`, `accent`          | Main enamel, covers, replacement sheet metal and fleet paint.                  |
| `core`, `glass`, `driveLight`, `beacon`     | Drive and pane colors, drive and service light levels independently 0–100%.    |
| `wear`, `gloss`, `complexity`, `detailSeed` | 0–100% weathering, polish and panel coverage; 0–65,535 stable repair pattern.  |
| `lod`                                       | Gallery geometry: near / mid / far. Independent of renderer quality.           |

![Civil dispatch: shortened hull, different trim and pod count, no receiver](dispatch.jpg)

## Measured cost and render checks

Same default parameters, HD, 1280 × 720, orbital context in Babylon.
These counts refer to the source material batches before live controls
partition the independent moving groups. Bytes are generated geometry,
not total GPU residency or process memory.
One background draw is excluded. No phone FPS claim.

| Range                                                              | Triangles / limit |     Bytes | Geometry draws |
| ------------------------------------------------------------------ | ----------------: | --------: | -------------: |
| [Near](hd.jpg): individual seams, fittings, pipes and flutes       |   38,018 / 48,000 | 2,254,476 |             10 |
| [Mid](mid.jpg): reduced circumferences and fittings                |   14,284 / 23,000 |   867,432 |             10 |
| [Far](far.jpg): simplified caps, silhouettes, distinct drive disks |     5,976 / 9,500 |   362,064 |              9 |

[Eco](nose-eco.jpg), [Standard](nose-standard.jpg) and [Ultra HD](nose-ultra.jpg)
are the same bow crop and Near geometry. The [finishes](gallery.ts) use
shared procedural enamel and alloy, separate roughness, clear finish,
wear and two emitter intensities. No baked light, imported texture atlas
or forced high-resolution bitmap. The common renderer scales the shader,
reflections and shadows according to quality and device capability. Fine
profile detail is geometry; switching quality cannot restore omitted LOD parts.

![Bow at Ultra HD](nose-ultra.jpg)

Reproduce from the repository root with installed workspace dependencies
and Playwright Chromium:

```sh
npm exec -- vitest run tests/integration/assets/cr90.test.ts tests/integration/assets/cr90-controls.test.ts tests/integration/assets/spacecraft-fracture.test.ts tests/integration/assets/gallery-render-evidence.test.ts --maxWorkers=1 --no-file-parallelism
SCENURGY_REVIEW_SCOPED=1 SCENURGY_REVIEW_WIDTH=1280 node tools/provider-fixtures/asset-review.mjs .review-cr90 asset-packs/star-wars/spacecraft/ships/cr90/hd-review.json
```

The [focused probes](../../../../../tests/integration/assets/cr90.test.ts) exercise
deterministic replay, real bow and stern triangle hits, alternate settings,
LOD ownership, retained motion, exact length, refusal and cancellation.
[Retained-player tests](../../../../../tests/integration/assets/cr90-controls.test.ts)
check independent articulated matrices, pulse return and re-lighting from
zero on an intentionally stretched model at each LOD. Review each
captured angle before changing the catalog evidence hash.
