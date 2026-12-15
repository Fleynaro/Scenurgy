# Automobiles

[Vehicles](../README.md) · [Editor and admission schema](parameters.ts)

One four-wheel platform accepts independent silhouette, stance, lighting, trim and paint constraints. The invariant is that the same wheel envelope determines wheel openings, wheel centres and the road contacts. A short high-clearance hatch with maximum tyre size, a glass roof and a long-wheelbase coupe with two-tone paint must keep four ground contacts as detail changes. A request for an unsupported axle arrangement must fail at admission.

The drawing is right-handed in metres. X runs across the vehicle, Y is up from the ground and the nose points towards positive Z. Length and width measure body stock before bolt-on equipment. The signed axle and cabin datums come from the assignment and remain stable across detail levels. The parameter groups are display metadata. They carry no preset-specific geometry.

![Six cars assembled by the same road-car provider](cars.jpg)

[All 28 presets with names](showroom.jpg) · [Orthographic views and LOD comparison](levels.jpg) · [Public registry checks](../../../tests/integration/assets/automobile.test.ts) · [Editor test](../../../tests/browser/automobile.spec.ts)

## Modern car

Run `npm run dev` and open [the local workbench](http://localhost:5173/models.html?model=vehicles%2Fmodern-car), or select **Vehicles → Modern car** in the asset library. Expand **Browse 28 presets** to compare previews or use the **Preset** dropdown. Pick one of the 28 [showroom presets](presets.ts), filter the parameter groups and edit any field. For a large refit, turn off **Live update** and use **Regenerate** once. A preset always restores every field, including the camera-independent detail level. RGB values can be selected visually or entered as six hex digits.

The class combines cues from the supplied compact sedan, long-roof estate, luxury crossover, upright 4×4, streamlined electric hatch, retro coupe, mid-engine sports car and striped muscle car photographs. They inform the proportions and detailing. The emblems, plates and names are fictional. No photographs, external models or branded textures are used at runtime.

The installed operation is `automobiles:modernCar`, producing `automobiles:Car` with design `automobiles:road-car-v1`. The [catalog](catalog.ts) is unscoped. A host must still admit its pack pin. The [entry point](index.ts) accepts sparse typed pins. For example, the following car has a tall ride, white roof and trail equipment.

```json
{
  "body": "offroad",
  "length": 4.42,
  "width": 1.94,
  "height": 1.98,
  "clearance": 290,
  "boxiness": 96,
  "grille": "utility",
  "lights": "round",
  "tread": "trail",
  "flares": "bolted",
  "bullBar": true,
  "roofGear": "rack",
  "livery": "roof",
  "paint": 3239776,
  "secondary": 16777215
}
```

## Controls

The [typed field list](parameters.ts) is authoritative for allowed values, increments, defaults and help. The editor exposes 63 design controls in eight groups plus two representation controls. A percentage is an artistic interpolation across a feasible range unless a physical ratio is stated.

| Group              | Controls and effects                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Body & proportions | `body` changes the glass feet, rake and belt profile for a sedan, hatchback, wagon, coupe, SUV, offroader, pickup, supercar or van. `length` (3.5–5.8 m), `width` (1.58–2.18 m) and `height` (1.17–2.24 m) resize the shell. `doors` chooses two or four side doors. `era` shifts the cabin, `aggression` drops the nose, `boxiness` tightens the corners and `haunch` narrows the waist between the wheels. `beltLine`, `hoodLength`, `windscreen`, `rearSlope` and `roofNarrowing` set sill height, front overhang of the lid, glass rakes and top taper. |
| Chassis & stance   | `clearance` sets the main floor 70–350 mm above the road. Aero parts may extend below it. `wheelbase` spans 52–68% of the body, `bias` moves both axles together. `wheelSize` interpolates within the arch limit. `tyreWidth` is 155–345 mm and `track` controls inset. `flares` selects plain, painted, rugged or bolted arches.                                                                                                                                                                                                                           |
| Front end          | `grille` chooses mesh, horizontal slats, vertical bars, split, sealed or utility hardware. `grilleWidth` and `grilleHeight` scale its opening. `intake` styles the lower apertures. `plate` enables both serial plates.                                                                                                                                                                                                                                                                                                                                     |
| Lighting           | `lights` selects blade, round, twin, matrix, rectangular, boomerang or split units. `lightSize` and `lampTilt` shape their housings. `lightBar` and `fogLights` add equipment. `tailLights` selects blades, a bar, rings, uprights or blocks. `powered` changes emission and `temperature` chooses daylight, ice, halogen or amber.                                                                                                                                                                                                                         |
| Roof & cabin       | `roof` selects solid metal, a sunroof or a panoramic opening. `roofGear` adds rails, a rack, an auxiliary light bar or a box. `mirrors`, `handles` and `windowTrim` change hardware. `interior` selects seat upholstery. `tint` gives glass opacity in percent.                                                                                                                                                                                                                                                                                             |
| Wheels & brakes    | `rimStyle` selects split, star, mesh, aero, steel or turbine construction. `spokes` is the count for spoke-based designs, `rimSize` gives the rim/tyre diameter ratio and `rimFinish` the coating. `tread` chooses road, slick or trail. `brakes` changes the brake assembly and `caliperColor` sets its packed sRGB colour.                                                                                                                                                                                                                                |
| Aero & tuning      | `splitter`, `bullBar`, `sideVents` and `diffuser` enable fittings. `sideSkirts` selects plain sills, carbon, paint or steps. `hoodDetail` adds vents, a scoop or a power bulge. `spoiler` chooses a lip, wing or track assembly, with `spoilerHeight` for the raised options. `exhaust` selects zero, one, paired, quad or central tailpipes.                                                                                                                                                                                                               |
| Paint & graphics   | `paint` and `secondary` are packed sRGB8. `finish` selects gloss, metallic, satin or matte, `trim` colours hardware. `livery` selects solid, roof, lower, paired stripes, centre band, side spear, rally, track or blackout. `stripeWidth` scales graphics. The roof insert replaces the paint wherever glass is chosen.                                                                                                                                                                                                                                    |
| Representation     | `seed` feeds the feature-addressed decorative plate number. It cannot change proportions. `lod` requests near, mid or far. The provider receives seed and level through SDK context, outside the stored design parameters.                                                                                                                                                                                                                                                                                                                                  |

## Construction

[Layout](layout.ts) resolves axle, glass and roof positions before subdivision. A 720 mm minimum roof can reduce both requested rakes together. Tyre radius is limited by overhang, belt and clearance. The model does not claim a production vehicle would be mechanically feasible at every extreme.

[Bodywork](body.ts) and [surface equations](coachwork.ts) use shared stations for door seams, actual arch cutouts, rolled shoulders, bumper caps, lid edges, wheel liners and the open pickup bed. [Tuning](tuning.ts) evaluates fittings against the lid or roof. [Cabin](cabin.ts) partitions the glasshouse into non-overlapping panes, pillars, seals and roof panels around [furnishings](cabin-fittings.ts). [Front and rear equipment](fascia.ts) use the same end curves. [Wheels](wheels.ts) share the same radial frame with their hubs, brakes and arches.

The [builder](builder.ts) seals an inventory with a body root, parent-local component poses, separate substance, finish and optical slots, two body boxes, four approximate tyre spheres and four road support ports. Panes transmit a fraction of light determined by tint. The [mesh writer](mesh.ts) preserves owner ranges while batching by finish. A count pass sizes owned typed arrays before a single emission pass at the requested level. Coarser representations reduce surface rows, tyre segments and spokes' cross sections, then drop small fittings. The inventory, support datums and contacts persist. Only actual surfaces are listed in the level's exact coverage.

## Side doors in Models and Flight

In **Interact → Control** select **Front left door**, **Front right door**,
**Rear left door** or **Rear right door**. **Open**, **Close**, **Stop** and
the 0–100% slider act on one door at a time, without rebuilding the car.
**Side doors → Two** removes both rear hinges; the rear panes stay fixed.
The controls also work without handles or the **Detailed cabin** option.

The [door layout](side-doors.ts) uses the actual leading seam as a vertical
hinge, with mirrored 1.1 radian strokes. Glass, seals, handles, panel lining,
optional pocket, armrest and release move together. Front doors take their
own mirror; fixed quarter glass, posts, roof rails and sills stay behind.
Near, Medium and Far retain the opening, dropping only culled fittings.
The [integration probes](../../../tests/integration/assets/automobile-closures.test.ts)
check real indexed openings and damage ownership. Run
`npm run test:browser -- gallery-interactions.spec.ts -g "car side doors" --project chromium-reference`
for independent controls, worker build counts and HD views. These are
[visual interactions](../../../apps/client/gallery/interactions/README.md),
not changes to the signed World v1 recipe or its collision proxies.

## Open the hood and luggage compartment

In Models or Flight, open **Interact** and choose **Hood** or **Trunk**.
Each command moves the geometry that was already built, without a new generation
job. The real lid, folded underside, and deck-mounted scoop or spoiler travel
together; the surround, apron and recessed compartment stay on the body. A
wagon, van, hatchback, SUV or off-roader has a roof-hinged liftgate including its
rear glass, frame and seal. A pickup already has an open bed, so it does not
advertise an enclosed trunk.

For a surveyed full-height hatch, set `CoachSurvey.liftgate` with the sill
station on the rear apron and the swing in radians. The coachbuilder supplies
the fixed `tailPanel` and `bootSurround` plus the moving `boot` sheet. Attach
its hardware as `boot.*` parts: the shared **Liftgate** control (`trunk`) and
impact model carry those parts and the rear glass around the roof pin, with
the latch at the sill. `quarterStart` locates the D-post edge as a fraction
of the side glazing span. See the [classic wagon](../../russia/automobiles/vaz-2105/wagon.ts)
and its [opening tests](../../../tests/integration/assets/russia-wagon.test.ts).

Use the [service controls](service-settings.ts) to change the contents before
building:

| Control                        | Effect                                                                                      |
| ------------------------------ | ------------------------------------------------------------------------------------------- |
| Power unit                     | Straight-bank engine, V engine with two covers, electric motor and inverter, or a bare bay. |
| Engine orientation             | Lay the package across the front axle or along the centerline.                              |
| Engine footprint / height      | Independently fit the length/width and height within the actual bay.                        |
| Engine cover                   | Dark polymer, satin metal, or body-coloured finish.                                         |
| Cooling and auxiliary hardware | Adds radiator, smaller battery, reservoir and a bent service line.                          |
| Cargo well depth               | Changes the recessed floor, constrained by the actual underbody.                            |
| Cargo fittings                 | Adds liner and separate anchor fittings.                                                    |

The lids and well liners persist at all three LODs. At Far, the power device is
reduced to its main castings; hoses, caps and small hardware are omitted. All
materials respond to scene lights. These are visual interactions in Gallery;
the World v1 provider and its existing kinematic proxies are unchanged. There
is no powertrain simulation or animated collision proxy for these preview
hinges.

![Carmine S in Models with both lids open at HD](runtime-service-bays.jpg)

**Cabin detail.** The [preview controls](cabin-interior.ts) add seat bolsters
and rails, belts and buckles, fitted door cards, controls, pedals, floor mats
and an open cupholder. Adjust the bolsters or console height independently;
choose analogue gauges, a digital instrument display or the era-appropriate
default. Medium simplifies the fittings; Far retains the basic original
cabin. These visual controls do not add new pins to the World provider.

![Interior inspection with belts, side bolsters and console cupholder](preview-cabin-detail.jpg)

## Measured costs

Local runs built all 28 examples at each level through the linked provider and checked the buffers against the SDK. Ranges include each allocated position, normal and index buffer. The construction record adds 96,662–146,658 UTF-8 JSON bytes for 179–263 logical parts and 344–516 surface slots, shared across levels.

| Level  |     Triangles |      Vertices |        Buffer bytes | Batches | Visible parts | Triangle cap |
| ------ | ------------: | ------------: | ------------------: | ------: | ------------: | -----------: |
| Near   | 31,004–37,918 | 64,244–79,396 | 1,728,504–2,133,012 |   23–26 |       175–259 |       50,000 |
| Medium | 12,250–15,456 | 25,334–31,940 |     681,516–859,296 |   23–26 |       155–239 |       22,000 |
| Far    |   5,100–6,266 | 10,580–13,032 |     284,520–350,364 |   17–23 |       120–183 |        9,000 |

These baseline measurements are for static kinematic assets. The drive channels below are visual kinematics, not an engine, collision or tyre solver. The collision proxies intentionally simplify the silhouette. Software-rendered browser checks do not measure mobile frame rates.

Run `npm run test:builder -- --provider modern-car` for the recipe, contact, optics, random recombination and gallery checks. Run `npm run test:browser -- automobile.spec.ts` for the actual editor and camera exports.

## Visual and geometry review

The showroom contains the actual Babylon canvas for each near preset in display order. To reproduce its angle use the studio rig, grid off, perspective FOV 0.436 radians, azimuth 2.33 and elevation 0.243. Aim at (0, 0.46 × height, 0.043 × length) from 1.81 × max(length, 1.85 × (height + 0.54)) metres. The [comparison](levels.jpg) uses the workbench's native fixed views and PNG exports for Carmine S with 35,744, 14,444 and 5,666 triangles. The browser test also changes a packed colour, resizes the body and verifies a subsequent preset restores both.

A short coupe with maximum wheel size exposed a reversed rear-quarter triangle at seed 79, zero-based row 5 in the odd recombination test, at far detail. The bumper return now starts after the 5 mm vertical arch runout. The regression stays in the seeded matrix. Independent rays into the SUV fixture distinguish near-side doors, side glass, roof glass and tyres at all three levels, without consulting the collider proxies. This tests the rendered part bindings. In-world recognition and gameplay decisions still belong to the host.

The [preset thumbnails](thumbnails.jpg) are cropped from the same renders in four columns and seven rows. Resize each 831 × 581 frame to a width of 272 pixels, then take a centred 272 × 164 crop with a six-pixel downward offset. Keep the row-major order aligned with the preset list. Only expanding the chooser requests the bundled image, and selecting a tile applies its full assignment through the usual draft controls.

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Modern car · Carmine S · Sports sedan**

![Modern car, Carmine S · Sports sedan, rendered in the asset inspector](../previews/hd/modern-car.jpg)

### Live road contact

The preview and the host use the same immutable mechanism channels. **Roll wheels** moves both tyres, rims, hubs and brake rotors forward along +Z, not the brake calipers. **Steer** turns the front rolling assemblies and calipers around the hub centres, not the inboard suspension joints. The live wheel houses reserve room for the swept tyre and full jounce at all three LODs. Nominal front lock is 34° either way; an extremely inset custom tyre may hit its packaging limit sooner. The hand-wheel turns fourteen times the road angle (±476°, or 2.64 turns lock-to-lock on a standard rack), with the same signed stop supplied to the seated driver. The 0–1 range of the control spans both stops. Do not multiply this full span by the ratio a second time. Each corner has its own **Wheel travel** channel; the two arms swing on a common inboard line, the carrier counter-rotates at the ball joint, then steering and wheel rotation follow. Wheel orientation is not reset by a suspension update. The body is the reference frame.

For playback, compile `compileVehicleDrive(model.mechanisms)` from `@scenurgy/vehicles-pack/motion` once per installed rig. Each tick, pass `{ distanceMetres, steering, compressionMetres: { frontLeft, frontRight, rearLeft, rearRight } }` to its `sample`. Feed the returned canonical address/fraction pairs to the direct pose sampler alongside non-drive controls. Use **signed accumulated distance**, not speed or a per-frame increment. Supply steering in [−1,1] and non-negative travel in metres, clamped at `stations.get(id)`. The **Roll wheels** range is exactly one revolution: 0% = 0°, 25% = 90°, 50% = 180°, 100% = 360°. A quarter circumference rotates a tyre by a quarter turn. The phase resets after a whole turn; never ease this wrap with a slider tween. Motion is relative to the vehicle mount: a game or physics controller still owns road contact, body pose, acceleration and slip.

In Test drive, the [tyre controller](../../../apps/client/games/drive/physics-tyres.ts) uses the installed wheelbase and full lock for parking. At higher speeds it limits the requested steering angle using a nominal lateral acceleration of 8 m/s², in either direction. This is not a traction override. [The native turning test](../../../tests/integration/physics/drive-steering.test.ts) measures the chassis-centre trajectory on a dry plane; it is not an outer bumper clearance or a kerb-to-kerb diameter.

### Boarding and simulation datums

Call `vehicleChassis(model)` from `@scenurgy/vehicles-pack/motion` after the live build. [Chassis](../fabrication/chassis.ts) describes hub centres at rest, rolling radii, upward stops, rack limit, the body envelope and installed [seat ports](boarding.ts), all relative to the same ground-centred (+Z forward, +Y up) frame. The port’s part is the generated cushion; its support point sits on top of the cushion below the pelvis. Front rails follow the actual column, not a fraction of cabin length. The driving port reports rim centre, radius, upright and signed full-right lock for hand contact. The wheel axis is perpendicular to the rim. Occupancy and motion remain external to this data. Far or undetailed cabins have no usable cushions; callers requesting occupants must mount a detailed Near/Mid interior. Insufficient footwell room can exclude individual rear seats. No World recipe, signed mesh or collision claim is changed by these preview datums.

The [parking surfaces](running-gear.ts) in `walkDecks` approximate the body, sloped glazing and narrower roof as three nested pedestrian supports. The body uses the bonnet's mid-span height; the glass step and roof use the canopy's quarter and upper stations. These are fixed chassis-space contacts, not additional meshes or the driving crash box. Decorative roof equipment and visual dents are not walkable features. See [City sandbox](../../../apps/client/games/city/README.md).

Run `npx vitest run tests/integration/assets/vehicle-chassis.test.ts tests/integration/assets/vehicle-running-gear.test.ts` to check installed contacts, hub calibration, steering correspondence and empty cabins.
