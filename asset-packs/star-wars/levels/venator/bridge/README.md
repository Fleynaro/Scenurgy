# Venator command bridge

## HD inspection

![Command station, side trenches and forward observation windows](../hd/venator-command-bridge.jpg)

**Venator · Command bridge** · LOD 0 · 24,968 triangles · 11 draw calls in this view.

[Capture settings](../hd-review.json) · [HD rendering notes](../README.md#hd-inspection)

<!-- End of HD inspection -->

[Venator levels](../README.md) · [Turbolift](../lift/README.md) · [Builder contracts](../../../../AGENTS.md)

![Command walkway between the crew pits, looking forward through the nine real windows](bridge.jpg)

Use **Venator · Command bridge** (`venator-command-bridge`) in the gallery. **Command watch** opens the roof for inspection. **Pressure shell** keeps it intact. **Night watch** removes the chart plinth and cools the lenses; **Flag bridge** expands the deck and fits more stations. All are editable recipes. The silhouette, twin recessed galleries, angled glazing, illuminated returns and ceiling banks are interpreted from the [supplied bridge views](https://github.com/Fleynaro/WorldGen/tree/main/model_references/star_wars/Venator-class%20Star%20Destroyer/мостик). The dimensions below are our mounting contract, not a claim about canon dimensions.

## Placement and construction

```ts
import { buildVenatorBridge } from "@scenurgy/star-wars-pack/levels/venator/bridge";

const room = await buildVenatorBridge(0, { panes: 11, chartPlinth: false });
const { port, socket } = room.entry;
```

The origin is at the centre of the finished walkway. +Y is up, +Z points towards the bow. The stock shell is 20 m wide × 22 m long, its roof at 4.6 m and its deepest deck underside at −2.35 m. The sole Levels socket `entry` faces −Z at (0, 0, −11), with a square-profile 2.4 × 2.8 m clear mouth. Mate an equal [Levels aperture](../../../../levels/plan/connection.ts) at the same finished elevation or insert a real adapter.

[Deck construction](room.ts) splits the slab around both voids. Each stair starts on the aft side, steps down in equal rises, and lands on the pit floor. [Instrument banks](stations.ts) occupy the remaining run, not the stair; [wall stations, bracing and overhead services](lining.ts) are independent of the pit count. The fixed chart plinth is optional. No crew, loose props or background scene are generated.

![Installed shell as seen from the entrance, including the fixed chart plinth](entry.jpg)
![Command watch with the overhead removed](survey.jpg)

The [visor](visor.ts) reaches Z = +11. The stock reveal spans the full width from Y = 0.8 to 3.7 m. Adjacent trapezoids share one alternating offset function so varying the post rake cannot open a slit. Chamfered returns reach a continuous gasket and a **transmissive but physically solid** pane 0.30 m behind the front edge. A shell behind painted glass would mask the real deck. In the fitted starboard pod, keep the stock shell and visor bounds aligned with the host opening. Standalone width, height, depth, sill or head changes do not resize a separate host.

![Outside looking in through the forward panes, without a hull or painted backdrop](vis.jpg)
![Night watch, looking aft towards the open passage and both sunken galleries](rear.jpg)

## Controls

[Canonical ranges, steps, defaults and labels](controls.ts) are validated on both entry paths. All lengths are metres. Colours are packed unlit RGB8.

- **Deck:** `width`, `depth`, `height` set the envelope. `aisle`, `wellWidth`, `wellDepth`, `stairWidth`, `stairCount` control the walking section and pitch of the descent. `deckPitch` sets floor joint spacing. `portalWidth` and `portalHeight` change the real opening and its socket together.
- **Visor:** `panes` (5–13), `sill`, `transom` (distance below roof), `splay` (fraction of bay pitch), `frame` (fraction of the shorter span), `glassInset`, `glassTint` and `opacity` (0.05–0.70). Optical transmittance is one minus opacity.
- **Fittings:** `stations` per pit, `switches` per panel, `flankBays` per wall. `chartPlinth` enables the centre fixture with `plinthRadius` and `plinthHeight`. `ribs`, `beamRake`, `lampRows`, `lampCount`, `conduits` and `pipeRadius` shape the overhead.
- **Shared finishes:** `shellTint`, `ribTint`, `deckTint`, `panelTint`, `trimTint` control metal substrates; `lampTint`, `screenTint`, `signalTint`, `glow` control separate emitter surfaces. `roughness`, `polish`, `seed`, `wear`, `grainPitch` control the finish. The seeded [grain map](grain.ts) is pigment only, not baked lighting, AO or a reflection. It uses one shared 256² / 128² RGBA store for near / medium, none for far or zero wear. Emitters do not simulate room bounce lighting.
- **Inspection:** `lod` selects a single representation; the first function argument owns it in code. Gallery-only `cutaway` removes the roof from the displayed ranges, not the returned assembly, SDK records or contacts.

## Evidence and reproduction

The [shared fabricator](stock.ts) assigns stable parent-relative part paths to decks, steps, panels, bays, individual keys and lenses. Batches group finishes, **not** semantic identities: each face range resolves to a part and a material / optical slot. Medium reduces joints and trim; far retains the main apertures, pit sections and contacts without fine keys and texture memory.

| Intact stock | Triangles | Draw batches | Resident bytes | Parts | Contact faces |
| ------------ | --------: | -----------: | -------------: | ----: | ------------: |
| LOD0         |    24,968 |           10 |      1,848,304 | 2,200 |         2,380 |
| LOD1         |    13,700 |           10 |        962,008 | 1,293 |         2,380 |
| LOD2         |     4,756 |            8 |        269,496 |   569 |         2,380 |

Measured in the desktop Babylon gallery fixture, not a device performance estimate. Each intact tower module has independent ceilings of 55,000 triangles, 12 batches, 5 MiB and 11,500 records. The [focused fixture](https://github.com/Fleynaro/Scenurgy/blob/7347935d9c73e65703007a0df359598fb2f3166b/tests/unit/star-wars-venator-tower.test.ts) checks real SDK output, transverse visor rays, deck openings, Levels compatibility, off-preset combinations and reproducibility. Run from the repository root. For each JPEG, supply a **new** filename; camera arguments are eye XYZ, target XYZ and vertical FOV in radians.

```bash
npx vitest run tests/unit/star-wars-venator-tower.test.ts
render() { node tools/provider-fixtures/venator-render.mjs "$1" venator-command-bridge "${@:2}"; }
render /tmp/bridge.jpg 3 0.45 1.76 -4.31 0 1.1 7 1.22
render /tmp/entry.jpg 3 -1.83 1.57 -8.94 0.3 1.15 3.2 0.98
render /tmp/survey.jpg 0 14.4 20 -16 0 0 -0.7 0.91
render /tmp/vis.jpg 3 3.5 2.43 16.87 1.3 2.4 5.04 0.83
render /tmp/rear.jpg 1 -2.05 1.85 7.71 0.4 1.18 -6 0.91
```
