# Droid Tri-Fighter

[Ships](../README.md) · [shared spacecraft kit](../../shared/README.md) · [artist controls](parameters.ts) · [integration matrix](../../../../../tests/integration/assets/droid-tri-fighter.test.ts)

The autonomous droid is a **single editable Models and Space flight asset**. It has no passenger space, pilot mount, borrowed Vulture parts or hidden first-person camera. The opt-in inspection manifest adds a Starfighter edition without changing any pinned World catalog. [index.ts](index.ts) publishes the operation, admitted control schema, construction survey, inspection manifest and card.

## Artwork and assembly

The supplied front three-quarter, rear three-quarter, side and formation pictures govern the design. The [licensed vehicle listing](https://instructions.hasbro.com/en-us/instruction/star-wars-revenge-of-the-sith-droid-tri-fighter-vehicle) corroborates the name; this is an authored interpretation, not a scan or a claim of canonical dimensions. The side drawing spans roughly 740 pixels. [drawing.ts](drawing.ts) scales these units by `length / 740`, with +Z towards the face, +Y dorsal, +X starboard. The nominal 5.4 m length is a game scale.

- [orb.ts](orb.ts) builds a closed spherical casing, side bearings, rotating girder, cheek inlays and separate luminous red eyes. No transparent cockpit.
- [crescent.ts](crescent.ts) sweeps three split arch pairs around that centreline, 120° apart. Inset plates, individual chevrons and ribbed central joints reuse the same elliptical coordinates; combined changes to sweep, rise, thickness and gap preserve the attachments. The curved web under the segmented armour remains distinct from the open spaces between wings.
- [drives.ts](drives.ts) forms three rear nacelles. An oblique end profile cuts each shroud; the dark throat, amber annulus, vanes and bright disk have real depth.
- [construction.ts](construction.ts) prepares stable nested part poses and conservative kinematic contact volumes independently of display LOD. [builder.ts](builder.ts) checks lease and cancellation using the common exterior kit; the two-pass Metal writer packs visible ranges by finish, not by part. Unknown keys, invalid or fractional counts, out-of-domain dimensions and changed editions fail rather than silently reaching a different preset.
- [gallery.ts](gallery.ts) wires retained face, gyro and fan turns plus separate dimmable eye and drive buses. [flight.ts](flight.ts) registers the same asset, with authored optical pulses sampled at the surviving tips. [stock.ts](stock.ts) distinguishes solid filled core and arch plates from open wells and the optical layers, with depth-separated markings bonded to their own host. This is opt-in inspection damage, not a persistent World fracture state.
- Enamel, oxidised metal, polished lips and actual emitting surfaces use shared Babylon inspection materials; no baked spill. Eco, Standard, HD and Ultra HD presentation is independent of distance LOD and curve tessellation. Mid removes studs and face detailing. Far drops the rotors, ribs and small inlays, keeping face, wing pair silhouettes and drive openings. Omitted parts have no visible hit range.

## Editable values

The schema is the single source of both gallery ranges and recipe admission. No preset name selects geometry.

| Parameter    | Domain           | Default  | Meaning              |
| ------------ | ---------------- | -------- | -------------------- |
| `length`     | 3.7…8.2 m        | 5.4      | Overall length       |
| `globe`      | 90…108%          | 100      | Brain capsule radius |
| `hub`        | 72…112%          | 100      | Hub diameter         |
| `eyes`       | 77…119%          | 100      | Optical lens size    |
| `eyeLight`   | 0…100%           | 74       | Optical power        |
| `braces`     | 72…135%          | 100      | Gyro frame thickness |
| `radial`     | 91…112%          | 100      | Arch rise            |
| `reach`      | 85…112%          | 100      | Forward sweep        |
| `width`      | 78…123%          | 100      | Shell breadth        |
| `opening`    | 7…14 °           | 9        | Crown gap            |
| `combs`      | 5…12             | 9        | Bridge ribs          |
| `brow`       | on/off           | on       | Crest fairings       |
| `lancets`    | on/off           | on       | Outboard pulse trim  |
| `band`       | 62…122%          | 100      | Accent band width    |
| `teeth`      | 0…7              | 4        | Chevron count        |
| `roundels`   | on/off           | on       | Hexagonal roundels   |
| `pitch`      | 90…116%          | 100      | Engine spacing       |
| `bore`       | 86…114%          | 100      | Housing diameter     |
| `scallop`    | 0…131%           | 100      | Cowl rake            |
| `fans`       | 8…22             | 16       | Turbine vanes        |
| `throat`     | 68…125%          | 100      | Drive aperture       |
| `driveLight` | 0…100%           | 85       | Engine power         |
| `fins`       | on/off           | on       | Tail fins            |
| `enamel`     | sRGB8            | 0x56587f | Crescent paint       |
| `fascia`     | sRGB8            | 0x8a8684 | Aft inlay            |
| `rim`        | sRGB8            | 0xb0aaa1 | Border metal         |
| `joint`      | sRGB8            | 0x292734 | Recesses             |
| `pale`       | sRGB8            | 0xe7e6da | Markings             |
| `trim`       | sRGB8            | 0x726d71 | Core steel           |
| `eyeColor`   | sRGB8            | 0xff222b | Eyes                 |
| `glowColor`  | sRGB8            | 0xff7615 | Drive light          |
| `wear`       | 0…100%           | 48       | Panel weathering     |
| `polish`     | 0…100%           | 52       | Lacquer polish       |
| `detailSeed` | 0…65535          | 731      | Repair pattern       |
| `lod`        | near / mid / far | near     | Observer distance    |

## Reproduction

Use the default Models card in Orbit or launch Space flight directly. The first preset is the reference blue-violet ship. Patrol stretches the forward curves; Foundry exposes cold dimmers and omits markings; Salvage removes outer spires. [The camera plan](hd-review.json) fixes the view across LODs and compares additional liveries. Run the scoped capture into a fresh folder, not over existing evidence.

```sh
node_modules/.bin/vitest run tests/integration/assets/droid-tri-fighter.test.ts --minWorkers=1 --maxWorkers=1
SCENURGY_NO_GAMEPADS=1 SCENURGY_REVIEW_SCOPED=1 SCENURGY_REVIEW_WIDTH=1280 node tools/provider-fixtures/asset-review.mjs /tmp/tri-review asset-packs/star-wars/spacecraft/ships/droid-tri-fighter/hd-review.json
```

The integration matrix checks registry replay, slot ownership, sample probes, transfer ceilings, control visibility, presets, adverse dimensions and a pilotless game fleet. These are not mobile performance measurements.

## Native HD reference views

Separatist · Coruscant, Near LOD, Ultra geometry, HD materials. Captured at
1280 × 720 in Babylon / Chromium 134.0.6998.35 from `2597fc56`. The hero has
26,274 triangles and 12 geometry draws before the orbit backdrop.
The three angles show the broad crescent cheeks, separated drive wells, and side silhouette.

![Droid Tri-Fighter, front three-quarter](hd.jpg)

![Droid Tri-Fighter, rear three-quarter](rear.jpg)

![Droid Tri-Fighter, side profile](side.jpg)
