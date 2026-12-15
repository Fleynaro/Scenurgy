# Lada Niva · Нива 4×4

[Russia / Automobiles](../README.md) · [Equipment](parameters.ts) · [Drive setup](preview.ts) · [Tests](../../../../tests/integration/assets/russia-niva.test.ts)

**Models → Russia → Automobiles → Lada Niva → Test drive**, or **Games → Drive → Vehicle type → Lada Niva**. This has its own `russia:ladaNiva` provider and `russia/lada-niva` garage address. The vehicle is not automatically placed in the generated world.

![Low-sill white Niva from the front](front.jpg)
![Driver's side with one long door and a fixed quarter light](side.jpg)
![Vertical tail lamps and a plate on the moving gate](rear.jpg)
![Classic high loading lip and a stationary plate](classic.jpg)

## Source and coordinate system

Shape adapted from **[Lada Niva](https://sketchfab.com/3d-models/lada-niva-26ebf5872bce4ff4ad2baee41882d6b2) by Greg McKechnie**, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The source model and its reduced, modified stampings retain that attribution. No endorsement implied. Changes: re-registration, mesh reduction, corner-normal projection, quantisation, bonnet cut, glazed and trimmed doors, reworked tailgate and quarter partitions, native coatings, equipment and mechanical rig. Source maps and the USDZ are **not** distributed with the builder.

- Register **201 source units = 2.20 m** between axles, centre the bumper lengths about Z=0 and retain the tyre tangent at Y=0. Local +Z is forward, +X is the driver's side. The registered stock shell measures approximately **3.71 × 1.68 × 1.59 m** before mirrors and extra equipment. These are registered mesh proportions, not a claim of factory CAD precision.
- [source.py](source.py) admits exactly the supplied `Lada_Niva.usdz`, SHA-256 `635a01bea5a4038028ef1cbc352766ea3298b307c4bcd59541a3a483f3c70bce`. It reads just the embedded scene table, transforms, normals and indices. For an offline rebuild run `python3 convert.py /path/to/Lada_Niva.usdz` here with NumPy 2.3.5, SciPy 1.17.0 and VTK 9.3.1. No runtime downloader, USD reader or Python environment is required.
- [convert.py](convert.py) scores quadric error on each part **before** the bonnet and tailgate cuts, resamples normals at source corners, partitions the result, and stores source-indexed patches at 0.1 mm precision in [stampings.ts](stampings.ts). The source had **106 meshes, 53,086 vertices and 74,933 triangles**. The shared assembler builds wheels, suspension, under-bonnet equipment, lights, instruments and optical circuits as separate procedural parts. The donor body is not duplicated beneath the moving panels.
- Two long doors include their glass, mirrors and trim. The bonnet pivots forward, leaving the spare, longitudinal four and battery in the car. For the newer **low** threshold, the central apron, inner lining and number plate follow the hatch; the corner shoulders carry taller lamp stacks. The **classic** gate lifts above its fixed high sill, lamps and plate. The later body is a procedural adaptation of the early source and supplied photos, not a second scan.
- A transfer-case selector and range levers are visible cabin parts, not a differential simulation. Four torque-bearing contacts share native steering, suspension travel, tyre roll, damage and repair. The compact car seats the driver and up to three passengers. The rear bench does not expose fictional rear doors. The driver hub and hand targets use the measured steering plane. Indicator, reversing, tail, instrument, optional fog and headlamp circuits use shared vehicle controls. Wipers, demister, gear selectors and gauge needles are visual fittings.

![Three opening panels in the Models viewer](both.jpg)
![Engine bay and compact spare wheel](engine.jpg)
![Dashboard, steering wheel and transfer levers](cockpit.jpg)
![Open cargo floor](boot.jpg)

## Editable pins

Defaults come from the first preset. The white car uses daylight bulbs, while an unqualified recipe and the other presets use halogen. Colour pins are 24-bit sRGB. Numeric ranges use the indicated increment; integral counts step by one.

| Group | Controls, limits and dependencies |
|---|---|
| Rear body | `tail`: low (default) or classic. Repartitions sheet metal, trim and hatch damage ownership; not just a light swap. `rearWiper`, `demister`: on. |
| Paint | `paint` #ecebe4, `secondary` #e77724, `finish` gloss/satin/metallic/matte, `trim` chrome/black/smoke/contrast. `contrastBonnet` off uses the enamel, on uses the secondary colour. `weathering` 0.09 (0–1, .01), `tint` 21% (10–85). |
| Exterior | `doorBrightwork` off, `mirrorPair` on, `paintedMirrors` off. `sill` black/chrome/none, `grilleFinish` black/bright, `bumperTrim` aluminium/black/painted. `mudFlaps`, `plate` on; `vents` 6 (0–12); `rack` none/rails/basket. |
| Lamps | `fogLights` off, `powered` off, `temperature` halogen/daylight/ice/amber. The latter two select initial illumination and powered tint, not running brightness. |
| Axles | `ride` 0 (0–45 mm, 5), `offset` 0 (−12…12 mm, 1), `diameter` 690 (660–710 mm, 5), `tyreWidth` 185 (175–205 mm, 5); `tread` street/slick/trail. Body lift is independent of wheel contact. |
| Wheels | `rimInches` 16 (15–17), `rimStyle` steel/star/split/turbine/aero/mesh, `spokes` 10 (5–12, vent count for steel), `rimFinish` alloy/graphite/black/bronze/white/contrast. `brakes` standard/sport/ceramic, `caliperColor` #605d57. |
| Cabin | `upholstery` #534f47, `cloth` off, `dashboard` #323337; `radio`, `floorMats`, `handbrake`, `headrests`, `dials` on. |
| Service | `intake` round/sport/box, `engineCover` alloy/black/painted, `batteryColour` #247597. `spareWheel` on, `straps` on only with spare, `toolkit` off, `carpet` on. |
| Handling | `massKg` 1210 (1080–1570, 5), `acceleration` 2.8 (1.6–6, .1), `braking` 7.3 (4–12, .1), both m/s². `maxSpeed` 37 (24–53), `reverseSpeed` 9 (4–17), both m/s. `grip` .92 (.55–1.60, .01); `frontShare` .50 (.30–.70, .01); each axle divides its share equally. |
| Representation | `seed` 21213 (1–99999, registration suffix); `lod` near/mid/far. Geometry Eco/Standard/High/Ultra changes curved fittings independently of distance and material quality. The shared gallery's `destructible` opt-in is distinct from drive impact deformation. |

**Examples:** белая (photo-inspired regional version), Тайга (early horizontal lamps), Экспедиция (raised springs, basket and trail tyres), Гранат (touring wheels and rails), Север (high sill, auxiliary lighting and contrasting lid), Город (painted bumpers, dark trim and warm upholstery). All six presets supply independent assignments; no code branches on their names.

![Six independent Niva configurations in preset order](thumbnails.jpg)

The six assignments start with the same ranges; [gallery.ts](gallery.ts) is the canonical complete dependency-free assignment list.

| Preset | Registration seed | Changes from white |
|---|---:|---|
| Нива 4×4 · Белая | 21213 | Default controls as documented above. |
| ВАЗ-2121 · Тайга | 1978 | High sill, olive #536c4c and tobacco #744a34, bright details, driver's mirror only, eight vents per rim. No radio, headrests, heater grid or rear wiper. |
| Экспедиция | 8283 | Satin #59614a, black trim and bumpers, graphite rims, 40 mm lift, 205/710 trail tyres, roof basket, tool roll, fog lamps and 1.05 grip. |
| Гранат | 179 | Metallic #7b1828, rails, five-spoke 17-inch star wheels, sport brakes/intake and 1.14 grip, body-coloured mirrors/engine cover, #343437 cloth. |
| Север | 1988 | Classic gate, #3e5976 with #f0f0ec bonnet, lit halogens and fog lamps, white wheels, bright handles, .32 wear, box intake, tool roll. |
| Город | 4097 | Metallic #767873, painted mirrors and bumpers, dark trim, six split spokes in graphite, 47% tint, #a17750 vinyl and black cam cover; no sill trims or rear flaps. |

## Reproduction

Use **Models → Russia → Automobiles → Lada Niva**, choose the preset and enable the context stage. The pictures use Babylon’s **deck** stage with a matte floor, daylight at 1.0, **HD materials / Ultra geometry / Near** unless noted. Camera format: [eye x,y,z, target x,y,z, vertical FOV in radians]. Coordinates are absolute asset metres. The gallery's `scene` view accepts each tuple through `stage.camera`. `both` sets the hood, driver’s door and trunk to 1; the engine and boot detail shots open only their respective closure.


| Picture | Camera |
|---|---|
| Front / every preset tile | `[3.84,1.8,5.2,0,.775,.055,.456]` |
| Side | `[15,.80,0,0,.72,0,.183]` |
| Rear / Тайга | `[-4.29,1.56,-5.26,0,.70,-.03,.455]` |
| Open panels | `[4.41,2.47,5.42,0,1.02,.05,.546]` |
| Engine bay | `[1.64,2.32,.903,0,.876,1.24,.62]` |
| Driver | `[.09,1.31,-.34,.174,.937,.538,1.03]` |
| Cargo | `[-.52,1.48,-3.14,0,.893,-1.41,.771]` |

### Representation budgets

Assembled triangles include the complete car (running gear, engine, lights, secondary stampings and cabin). The **adapted stock** column is just the offline reduced panels retained from the supplied source. These are not counts for an individual lamp, a chassis proxy or the download. Each cell uses the white configuration and seed 21213.

| Distance | Adapted stock | Eco | Standard | High | Ultra | Standard buffers |
|---|---:|---:|---:|---:|---:|---:|
| Near | 27235 | 50,175 | 54,607 | 58,207 | 62,031 | 2,255,226 B |
| Mid | 10871 | 20,062 | 21,270 | 21,910 | 23,534 | 890,124 B |
| Far | 4815 | 7,267 | 7,267 | 7,267 | 7,267 | 280,746 B |

Buffer numbers count the unique backing stores for positions, normals and indices once, independent of the draw partitions or the optional fracture layer. At distance, the radiator fins, instrument markings, small brightwork and cabin hardware yield before closure boundaries or driving ports. Surface IDs are local to their owning panels. Source vertices are welded only within a panel at matched normal discontinuities. `Pen.indexed` preserves a single visitor range per semantic owner, with shared indices and no cross-hinge welding. The source patches are decoded only for the LOD being emitted, not in the dry recipe.

### Local checks

```sh
npx vitest run tests/integration/assets/russia-niva.test.ts tests/integration/assets/drive-vaz.test.ts
npx playwright test tests/browser/games-model-launch.spec.ts tests/browser/drive-fleet-picker.spec.ts --workers=1 -g 'lada-niva|lada niva'
```

Run from the repository root. The integration suite checks registered builds, the four mechanical closures on both threshold types, steering/contact data, sprung travel, a full crew, panel damage, repair, lamp circuits, installed fracture and the Havok obstacle. The browser routes exercise the Models → Games handoff and a terrain drive with input, cockpit and reset. Triangle counts do not establish frame rate on user hardware.
