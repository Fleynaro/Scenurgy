# Theed Palace · interior construction kit

[Palace](../README.md) · [Star Wars](../../../../README.md) · [Levels](../../../../../levels/README.md) · [Editor controls and presets](controls.ts) · [Contract tests](../../../../../../tests/unit/star-wars-palace-interiors.test.ts)

![Interior cameras, left to right: Federation Spawn, Northern Hall, Main Foyer and Throne Room](presets.jpg)

The four names follow the supplied views and the [map author's chapter names](https://community.moviebattles.org/threads/the-evolution-of-duel-of-the-fates.4741/). “Federation Spawn” is a map location label, not a claim about the fictional building. The geometry and mineral textures are generated locally. The presets are editable values, **not** branches in a room generator. In particular, the utility doors are sealed, the two foyer staircases flank an open lower passage, and the throne fanlight replaces the rear exit.

## Babylon HD inspection

![Foyer, marble piers and paired stair flights](../../../review/theed-foyer.jpg)

![Northern Hall in daylight](../../../review/theed-northern-hall.jpg)

![Throne room from the side aisle](../../../review/theed-throne-room.jpg)

![Federation wing, stone lining and recessed exits](../../../review/theed-trade-wing.jpg)

1536 × 864 · [Camera and preset](../../../review.json) · [Lighting, materials and measured costs](../../../review/README.md)

## Use one room or a single component

Open Models → Star Wars → Theed palace interiors. The gallery opens the shell for inspection. Switch off `cutaway` for an intact view. The cut changes presentation only; consume `complete` and `contact` for assembly.

```ts
import {
  buildPalaceInterior,
  buildPalaceComponent,
  palaceDefaults,
} from "@scenurgy/star-wars-pack/levels/theed-palace-interiors";

const court = await buildPalaceInterior(0, {
  ...palaceDefaults.foyer,
  cutaway: false,
  corridor: true,
  returnTurn: 18,
  lamps: false,
  finials: false,
  steps: 29,
});
const bay = await buildPalaceComponent("bay", 1, { mullions: 3 }, "window");
```

The room origin is the floor centre in metres, +Y up. The `entry` faces −Z; `rearExit` adds a +Z `return`; `stairs` and `upperExit` add another +Z mouth at `stairRise`. Use [the planner](plan.ts) for actual `plan.mouths`, whose socket, port and native Levels run agree on floor datum, orientation and finished square section (normally 4.2 × 3.8 m). Each storey has its own plan chart. Set `corridor` only when this room, rather than a neighbouring assembly, owns the entering run. Do not route through decorative doors.

## Controls

The [canonical table](controls.ts) lists each numeric channel as minimum, maximum, editor step, default, label and group. Switches list default, label and group. Dimensions are metres; colour channels are packed RGB. Sparse inputs receive compatible defaults. Explicit conflicts (two uses of one bay, an obstructed stair or incompatible end apertures) throw rather than silently erase a requested feature.

- **Shell:** `width, depth, height, bays` set clear span, length, spring height and repetition. [Vault](vault/README.md): `crown, ribs`.
- [Wall bays](bays/README.md): `sideWindows, sideDoors, rearWindow, windowRatio, sill, fanRise, mullions, transoms, glassOpacity, courses, lining`.
- [Colonnade](colonnade/README.md): `lanes, columns, laneOffset, pierRadius, facets, engaged`.
- [Pavement](marquetry/README.md): `tileCount, diamonds, rings, sectors, medallion`.
- [Stair and landing](stairs/README.md): `stairs, stairRise, steps, stairRun, railHeight, landingDepth, upperExit`.
- **Levels:** `rearExit, portalWidth, portalHeight, corridor, linkLength, returnTurn`. The last two set the sweep length and bend in degrees.
- [Optional independent props](../../../../props/theed-palace/README.md): `chairs, statues` are counts, `lamps, finials, throne` enable sconces, stair urns and the throne/desk pair. Disable all five for a bare shell.
- [Materials and inspection](kit/README.md): `wallColor, shaftColor, trimColor, floorColor, inlayColor, polish, veinStrength, seed, cutaway, lod`. For API builds the explicit first argument sets the visual LOD.

## Inspection and cost

![Main Foyer cutaway, reverse view and same interior at medium and far LOD](inspection.jpg)

Chromium/SwiftShader captures of generated geometry in the client’s Babylon viewer. The main sheet uses intact rooms, LOD0, studio light and these eye → aim pairs: (3.6,4.6,−11.7) → (−1.3,5.5,5.7), (−3.84,5.25,−10.6) → (1.25,3.87,4.5), (2.42,5.3,−8.15) → (−1.24,5.01,4.8), (−2.52,2.03,−4.77) → (0.48,2.96,5.67). The grey openings are real exits, not scenery painted into the arch.

| Default          | Intact triangles LOD0 / 1 / 2 | Resident buffer bytes LOD0 / 1 / 2 | Contact faces |
| ---------------- | ----------------------------: | ---------------------------------: | ------------: |
| Federation Spawn |          23606 / 12902 / 6246 |         4688676 / 1649220 / 368868 |          1580 |
| Northern Hall    |         44798 / 25694 / 12598 |         6054580 / 2502004 / 757956 |          4208 |
| Main Foyer       |         41870 / 21494 / 10474 |         5999028 / 2248548 / 626556 |          3068 |
| Throne Room      |         45182 / 25158 / 13416 |         6052340 / 2445668 / 803184 |          2702 |

Run `npx vitest run tests/unit/star-wars-palace-interiors.test.ts` at repo root. Tests sample actual doorway and tread triangles, compare contact and ports across LODs, reject invalid peers and inspect the separate Models cards. These are static room tests, not a live navigation, physics or mobile frame-rate certification.
