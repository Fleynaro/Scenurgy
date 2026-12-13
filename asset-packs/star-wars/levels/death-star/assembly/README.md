# Death Star · Hangar sector

## HD inspection

![View from the connected upper overlook through glass into the flight bay below](../hd/death-star-deck.jpg)

**Death Star · Hangar sector** · LOD 1 · 110,824 triangles · 27 draw calls in this view.

[Capture settings](../hd-review.json) · [HD rendering notes](../README.md#hd-inspection)

<!-- End of HD inspection -->

![Looking through the east observation window at the real lower hangar](window.jpg)

The [Death Star](https://www.starwars.com/databank/death-star) is the setting.
The [supplied Movie Battles II map references](https://github.com/Fleynaro/WorldGen/tree/cecbd45d251f5fdaf340710ebfc69de14f9457d8/model_references/star_wars/mb2_deathstar)
inform the two opposing wings, white flight apertures, overhead rails,
central deep hall, upper observation room and green transverse light.
Use **mb2_deathstar**, not its CTF namesake. The measurements, entry, junction
sequence, mirrored circulation, gallery returns and room-to-room links are
Scenurgy design choices, not surveyed map coordinates or a canonical deck plan.
The saddles are intentionally empty. No ship, actor or weapon behavior is
part of this building.

![Twin bays, removable roof survey](survey.jpg)

![Horizontal inspection cut at +1.9 m showing the lower route](section.jpg)

## How the modules connect

```ts
import { buildDeathStarDeck } from "@scenurgy/star-wars-pack/levels/death-star/flight";

const deck = await buildDeathStarDeck(1, { upper: 8, depth: 47, panes: 6 });
const { entry, seams, views, tracks, complete, construction, contact } = deck;
```

- Right-handed metres: Y up, X across the two wings, +Z towards the flight
  openings. The intentional public threshold is `arrival.front` at
  (−18, 0, −19), facing −Z. It is a 4.2 × 3.8 m square-profile Levels mouth.
  No other walking port is loose. Every joint has two opposite normals,
  matching width, height and profile, and a 0.1 mm position tolerance.
- Follow the bridge through operations and the distribution spine. On each
  side, a pair of branches reaches the two doors of one [hangar](../hangar/).
  The adjacent stair ends at its [overlook](../overlook/), not at a floating
  transparent wall. The different local Y origins meet at the same window.
  The glass is physical but transmissive. The two panes and all 18 empty
  cradles are named independently. These are not walking ports.
- Each service return descends via two real stair modules to Y=−11.7.
  It crosses two elbows, the service room and another corridor to a
  [light gallery](../channel/). In Hall 1 a separate illuminated insert
  fits both square optical openings at Y=−10. It carries no walking ports.
  The upright chases in the well are separate architectural accents.
- There are 48 walk-connected occurrences and one light insert. The two
  parallel pairs of hangar approaches form cycles, so 49 seams is deliberate.
  The assembly checks connectivity from the actual unmatched threshold,
  rather than counting rooms and assuming they are reachable.

![Stair flight from the main deck to the overlook](stairs.jpg)

![Hall 1 light insert, facing the bridge from below](shaft.jpg)

![The same light seen vertically through the bridge inspection pane](bridge.jpg)

![Lower service return and side gallery](service.jpg)

## Parameters and bounds

The [28 controls and exact domains](index.ts) include common finishes below.
The two bays share `width`, `height`, `depth`, `bridges`, `seats`, `platform`
and `size` (inspection platform span). The actual door branches stretch to
match bay width. `upper` changes the upper flight rise and glazing together;
`sill`, `window`, `panes` and `glassHeight` adjust both sides of each window.
`radius`, `haze`, `rings` change the luminous core, falloff and repeated ribs.
`lamps`, `cells`, `pitch` and `pattern` control wall-light banks, lenses,
panel spacing in metres and deterministic cassette variations. The alternate
preset raises the walkway to 8.4 m, changes both hangars and clears the floor.

![Alternative: Inspection shift](wide.jpg)

## Finishes and capture

All four [cards](../flight.ts) expose [the same PBR controls](../shared/casting.ts):
`steel`, `enamel`, `deck`, `accent` are packed RGB; `wear` and `polish` are
0–1 finish controls. `intensity` changes emissive output, not the metal
texture. The [neutral tile](../shared/finish.ts) stores plate pigment, grain,
fasteners and joints only. Camera lighting, shadows and indirect light belong
to the renderer. `cutaway` masks overhead ranges for inspection without
changing the intact semantic, geometry or contact streams. `lod` selects
detail 0/1/2. The Gallery backdrop is presentation only.

Default intact local mesh budget, with the station room kit and no preview sky:

| LOD | Triangles | Draws | Mesh bytes incl. shared map | Unique panel tiles | Contact faces |
| --- | --------: | ----: | --------------------------: | -----------------: | ------------: |
| 0   |   208,484 |   396 |                  13,434,040 |           1 × 512² |        13,964 |
| 1   |   110,824 |   396 |                   7,058,832 |           1 × 256² |        13,964 |
| 2   |    44,696 |   388 |                   2,480,208 |                  0 |        13,964 |

These are counted mesh streams, not total heap size, FPS or mobile evidence.
The Gallery composition is not a persisted World installation. The camera
survey preserves complete occurrence transforms and the mapped surface slots.

Open Models → Star Wars → Levels → Death Star. The four cards use two editable
examples each. All images here are Babylon Gallery renders (Chromium, 1440×810,
studio gain 1.3). For interiors, turn off the roof cut and move the camera
inside. Cameras below are `eye → target; vertical FOV radians`. Room cards use
LOD0, the sector uses LOD1; the section adds an inspection plane at Y=1.9.
These are real generated views, not source reference images.

| View               | Camera                             |
| ------------------ | ---------------------------------- |
| Window             | 64.85,9.04,42.45 → 89,4.2,41; 1.04 |
| Survey             | 0,215,60 → 0,−1,12; .814           |
| Section            | 0,198,33 → 0,−1,12; .828           |
| Hall 1             | .6,−3.3,11.9 → 0,−5.1,−.6; 1.21    |
| Bridge             | .2,2.43,.6 → .02,−10,0; 1.23       |
| Service            | −55,−9.8,−4.4 → −70,−10.1,.2; 1.19 |
| Stair              | 64,1.75,1.6 → 64,7.6,20; .97       |
| Alternate sector   | 0,215,72 → 0,−1,16; .814           |
| Hangar             | −19,5,16.9 → 3.5,5.5,−6; 1.02      |
| Hangar gate        | 18.7,4,−15 → 0,7,15; .97           |
| Alternate hangar   | 20,4,19 → −2,6,−5; .98             |
| Overlook           | −1.5,1.9,−19 → 1,2.3,0; 1.13       |
| Alternate overlook | 1.9,1.9,−15 → −2,2.3,−3; 1.08      |
| Light gallery      | −11,1.67,−3.65 → 3,1.8,−.8; 1.16   |
| Alternate gallery  | 11.5,1.67,−4.1 → −2,1.8,−.8; 1.12  |

Run `npx vitest run tests/integration/assets/death-star-flight.test.ts`.
The fixture probes actual meshes and contact at every threshold, verifies
the uncut components, checks a dark injected obstruction against the pane,
tests independent Levels fit and compares atlas and contact digests.
