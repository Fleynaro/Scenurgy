# Invisible Hand · transfer corridors

[Ship interiors](../README.md) · [Levels](../../../../levels/README.md) · [Public entry point](index.ts) · [Geometry tests](../../../../../tests/unit/star-wars-transfer-corridor.test.ts)

![Looking through two brass equipment bays into the three-bay turbolift lobby](approach.jpg)

This is an open, walkable **Levels** passage. The image above combines the default transfer and an independently built [turbolift lobby](../turbolifts/README.md). The room is not painted onto the end of the corridor. For the connected route from the General's Quarters, see [Observation route](../observation-route/README.md).

## Babylon HD inspection

![Curved transfer, shoulder lamps and inset service panels](../../review/hand-transfer-corridor.jpg)

1536 × 864 · [Camera and preset](../../review.json) · [Lighting, materials and measured costs](../../review/README.md)

## Inspect the kit

In **Models → Star Wars → Levels**, select **Invisible Hand · Transfer corridor** (`/models.html?model=star-wars%2Finvisible-hand-transfer-corridor`). **Lift transfer** and **Ship service spine** are edits of the same construction. The first uses narrow, warm slat banks, bronze service wells and deck roundels. The second widens the structure, adds blue haunches, cool-white lights, silver hydraulic banks, conduits and small low guides. Both views below leave the far mouth open. These architectural proportions are estimates based on supplied views, not surveyed plans of the fictional vessel.

| Lift transfer                                     | Ship service spine                                      |
| ------------------------------------------------- | ------------------------------------------------------- |
| ![Open transfer in amber and slate](transfer.jpg) | ![Wide passage with cool practical lights](service.jpg) |

| Independent model                            | Function                                                  | Attachment                               |
| -------------------------------------------- | --------------------------------------------------------- | ---------------------------------------- |
| [Portal rib](portal-rib/README.md)           | Repeated open hoop, inset downlights and oval pier lenses | Two wall shoes                           |
| [Service panel](service-panel/README.md)     | Canisters, access covers, vents and foot lights           | Mid-wall face                            |
| [Shoulder grille](shoulder-grille/README.md) | One bank of high strip lights                             | Inclined shoulder                        |
| [Inlay deck](inlay-deck/README.md)           | Tiles, pale edge lanes, roundel and dash groups           | Finished floor                           |
| [Transfer junction](junction/README.md)      | Real T or crossing with independent side apertures        | Three or four outward Levels connections |

The [overhead system](crown.ts) is fitted within each bay. Bent tubes return to the ceiling at both ends. There are no loose boxes, characters, vehicles, runtime lamps or implied lift mechanics in the passage builder.

## Connect to existing rooms

```ts
import {
  buildTransferCorridor,
  buildTransferPart,
  checkTransferMate,
  continueTransfer,
  transferChart,
  verifyTransfer,
} from "@scenurgy/star-wars-pack/levels/invisible-hand/transfer-corridors";
import { buildTurboliftLobby } from "@scenurgy/star-wars-pack/levels/invisible-hand/turbolifts";

const passage = await buildTransferCorridor(0);
const lifts = await buildTurboliftLobby(0, { cutaway: false }, passage.exit);
const audit = await verifyTransfer(passage.construction, passage.intact, 0);

// Alternative to the lift: carry the same mouth on to a different deck.
const turn = await buildTransferCorridor(
  1,
  { length: 12.4, turn: 53.6, rise: -1.1, endWidth: 3.1, endProfile: "round" },
  continueTransfer(passage.exit),
);

// A replacement for one service cassette. Do not install it on top
// of the original. Test the real curved seat, not a flat preview.
const bay = transferChart(turn.run).bands[0];
const host = turn.mounts.find((m) => m.face.id.endsWith(".bay.0.port.panel.seat"));
if (bay && host) {
  const spare = await buildTransferPart(
    "panel",
    1,
    { canisters: 3, reflect: true },
    { bay, side: -1 },
  );
  const plug = spare.mounts[0]?.part;
  if (plug) checkTransferMate(host.face, plug);
}
```

Metres, +Y up. The default near mouth is at (0,0,0), facing −Z along the run. Supply a real Levels room `Socket` as the third argument to move this datum to any deck. Bearings in a socket are radians from +X towards +Z. `entrance` and `exit` store the _adjacent room's_ frame at finished floor level. A room accepts `exit` unchanged. Another **sweep** requires the half-turn supplied by `continueTransfer`. `planTransferCorridor` returns the native run before mesh allocation. `buildTransferRun` accepts an already planned, open Levels run; the run, not the surface edits, owns the path and both sections.

The two native `levels:Passage` v1 IDs are `link.<run.id>.port.0` and `.1`. Match both origin **and** profile using [matchPassageEndpoint](../../../../levels/plan/connection.ts). Mismatched floor, heading or clear section requires an explicit transition; there is no end cap, implicit scale or hidden offset. Local kit seats use +Z out, with a half-turn about local Y to mate. `checkTransferMate` verifies contract, physical section, position within 0.1 mm and clocking, not merely a matching name. A standalone part advertises a required back; an installed pair is already occupied.

## Controls

The [range table](controls.ts) supplies defaults, bounds, editor steps and all per-card field lists. Direct code may use non-quantized dimensions; counts are integers. Each model hides irrelevant groups. Presets store complete values, not a hidden style choice.

- **Path:** `length` 1–32 m along the horizontal arc, `turn` −150…150 degrees, `rise` −8…8 m, `stairs` to replace a ramp by individual treads. The shared planner enforces bend radius, run length, tread depth and headroom; not all slider extremes can be combined.
- **Sections:** `width`, `endWidth` 2–9 m, `height`, `endHeight` 2.3–7 m, `profile`, `endProfile` individually square, chamfer, round, arch or vault. Omitted end fields inherit the start on a direct call. `pitch` 1.8–5 m targets an integral number of bays. Narrow curved sections use shorter internal chords.
- **Structure:** `ribSize` 0.045–0.2 of a bay, `projection` 0.04–0.30 m, `arch` and `amber` 0–1 for haunch and lens, `downlights` 0–4. `pipes` 0–4, `pipeRadius` 0.015–0.085 m, `grilleWidth` 0–0.8 of the crown.
- **Racks:** `canisters` 0–6, `recess` 0.22–0.94 of the panel, `plateTilt` 0–0.24 m, `vents` 2–20, `markers` 0–6, `ports` 0–3 covers per flank and `reflect` to reverse longitudinal placement. These covers are not Levels passage ports.
- **Lighting:** `grids` 1–4 across, `rows` 1–3 high, `slats` 1–10 per bank, `fill` 0.35–0.96 of the local pitch, `bezel` 0.005–0.18 and `bars` 0–3. Emission belongs to the translucent-looking but physically opaque diffuser faces, never the whole wall. Adjacent panels carry only a fixed mill tint and wear. Changing the lamp colour does not repaint them.
- **Deck:** `tiles` 2–9 inner plates plus two fixed edge lanes, `joint` 0.002–0.018 m, `inlays` 0–1 of the shorter bay dimension, `stroke` 0.04–0.42 of the radius, `dashes` 0–36 and `rowsAcross` 0–5 per side. Stair treads get a nosing instead of a compressed roundel.
- **Branch:** `left` and `right` select actual junction arms. `branchWidth`, `branchHeight`, `branchProfile` use the same aperture ranges. `landing` 0.6–4 m gives the hub extra space.
- **Materials:** packed sRGB8 `wall`, `frame`, `deck`, `tile`, `stamp`, `brass`, `alloy`, `light`, `lens`; `glow` 0–3, `roughness` 0.15–0.95, `wear` 0–1. `lod` selects 0/1/2 in Models and is positional in direct builders. `cutaway` hides complete optical ranges for inspection only. Use intact buffers for picking, saving and validation.

| Bending chamfer-to-round adapter           | Elevated landing with individual treads            |
| ------------------------------------------ | -------------------------------------------------- |
| ![Cutaway of the curved adapter](bend.jpg) | ![Contact-aligned fitted stair flight](stairs.jpg) |

![Looking up a stepped run, with the roof reinstated](sweep.jpg)

## Geometry and cost

[Chart construction](chart.ts) takes the actual Levels section landmarks, samples both endpoint rings and follows the carrier's stations. Long side inserts are split at curved chords. Deck charts follow the exact floor chord and use the _starting_ station's elevation on steps. The underlying native shell, including risers and cheeks, remains responsible for support. Additional contact covers structural hoops, the raked skirts, recessed wells and high banks, not each pin or painted marking. The static collider is a digest of that triangle stream. The construction is conservative, not an exact collider for every visible trim.

Semantic parts such as `transfer.transfer.bay.0.port.panel.canister.0`, its collars and the neighbouring hatch are bound to distinct indexed ranges despite sharing a material draw. LOD1 reduces cylinder and ring tessellation and removes small flutes, fasteners and trim. LOD2 keeps the shell, mount positions, silhouettes and broad light banks, omitting detailed slats and painted dashes. Near/mid metal uses [a deterministic shared grain field](metal.ts) of 256² / 128² texels; far uses no map. The following are measured intact triangles and typed buffer bytes, charging atlas storage once per module, not JS object overhead.

| Gallery preset           |               LOD0 |               LOD1 |            LOD2 |
| ------------------------ | -----------------: | -----------------: | --------------: |
| Lift transfer            | 11,694 / 1,320,724 |    6,978 / 657,484 | 4,182 / 241,668 |
| Ship service spine       | 17,704 / 2,023,408 |    7,976 / 784,624 | 4,744 / 269,616 |
| Bent maintenance adapter | 24,410 / 2,679,004 | 11,330 / 1,085,836 | 7,050 / 402,780 |
| Stepped upper landing    | 17,264 / 1,831,360 | 11,272 / 1,045,456 | 8,272 / 479,328 |

![Fixed camera at near, middle and far detail for both reference configurations](lod.jpg)

A single fully dressed module admits at most 115,000 triangles, 12 MiB and 8,192 records, with earlier writer limits. Divide very long, heavily ornamented paths at a native seam using `continueTransfer`. Composite junctions have a separate aggregate limit. The planner does not reserve unrelated parts of a larger ship; the caller still owns that layout.

The images above are captures from the Models renderer in Chromium/WebGL2, 1440×810, studio light, grid off. For the assembled view use the example above with eye (−0.9,1.45,−3.32), target (0.32,1.68,−11.5) and vertical field of view 1.16 rad. The fixture matrix exercises 16 editable presets at three LODs. These are desktop checks, not a mobile benchmark.

```sh
npx vitest run tests/unit/star-wars-transfer-corridor.test.ts
```

The [focused tests](../../../../../tests/unit/star-wars-transfer-corridor.test.ts) probe actual rendered and physical triangles, check keyed replacements, profile mismatches, rise in both directions, invariance under cutaway and detail changes, and separate tees from crossings.
