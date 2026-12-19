# Invisible Hand • Providence class

![Invisible Hand · Invisible Hand · Babylon HD, orbit](hd.jpg)

The thin tower and the forward flanks are both visible here. Check the oblique blue bands for broken normals where the hull narrows.

[Reproduce this view and compare LOD costs](../../README.md#native-gallery-review).

[Star Wars pack](../../../README.md) · [Class builder](builder.ts) · [Gallery](gallery.ts) · [Catalog](../../../worker-assets.ts)

![The standard flagship viewed from the bow quarter in Babylon.js](invisible-hand.jpg)

[Six orthographic views](views.jpg) · [Engine cluster](stern.jpg) · [Through-deck hangar](hangar.jpg) · [Striped variant](blockade.jpg) · [Three detail levels](levels.jpg)

## Inspect the flagship

Run `npm ci` and `npm run dev` with the project's Node version. Open `/models.html?model=star-wars%2Finvisible-hand` or choose **Model library → Star Wars → Invisible Hand**. Select **Right** for the supplied broadside orientation, then orbit a few degrees to look across the hangar floor. The exterior presets and the Embedded decks preset use the same hull.

| Preset           | Seed | Hangar | Visible features                                                              |
| ---------------- | ---: | -----: | ----------------------------------------------------------------------------- |
| Invisible Hand   | 1729 |   100% | Blue ribbons, white teardrop centres, gold trim and a crest on each shoulder. |
| Blockade stripes |  911 |    50% | Blue and yellow recognition bars and partial shutters.                        |
| Graphite patrol  | 2603 |     0% | Closed doors, dark enamel, dim drives, unlit navigation lamps and no crests.  |

The worker links `star-wars:providenceCruiser` under the `star-wars:galaxy` setting in manifest 1.2.0. A caller can select the repeatable design `star-wars:providence-v1` or resolve the named subject `star-wars:invisible-hand`. The host owns subject identity, placement and continuity. The gallery runs the same checked provider without committing an entity. Editions 1.0.0 and 1.1.0 remain separately addressable.

## Parameters

A caller can supply sparse assignments such as `{"length":1000,"bayOpening":37,"livery":"blockade","bridgeHeight":93}`. The [codec](parameters.ts) validates every explicit assignment and seals the full set for replay. The gallery also supplies `seed` (1–99,999) and `lod` (near, mid or far). These select a variation and a representation via the SDK.

| Field         | Range                          | Default    | Effect                                                                                                        |
| ------------- | ------------------------------ | ---------- | ------------------------------------------------------------------------------------------------------------- |
| length        | 800–1,500 m                    | 1,088      | Distance between the forward cutwater and the rearmost cowl.                                                  |
| beam          | 90–110%                        | 100        | Transverse scale of the hull, bay and fittings.                                                               |
| bridgeHeight  | 85–115%                        | 100        | Vertical stretch of the observation spire about its foundation.                                               |
| bayOpening    | 0–100%                         | 100        | Slide the exterior blast-door sections. At full travel the passage is 150 drawing units wide.                 |
| panelDensity  | 0–100%                         | 85         | Seeded maintenance panels and object-space weathering.                                                        |
| livery        | separatist, blockade, graphite | separatist | Forward pennants, recognition bands and pigmented enamel.                                                     |
| insignia      | boolean                        | true       | Hexagonal shoulder crests, independent of the main livery.                                                    |
| runningLights | boolean                        | true       | Windows and guide lamps.                                                                                      |
| engineGlow    | 0–100%                         | 85         | PBR emission of the three drive throats and their annuli.                                                     |
| destructible  | boolean (Models only)          | false      | Enable flight damage metadata. The ordinary build allocates no damage survey; the optional bridge rooms are independent. |

## Geometry

Six supplied views establish the silhouette and two different paint schemes. The side elevation constrains longitudinal stations, the spire rake, the forward bulb and the landing shoe. The three-quarter, bow, rear and hangar views constrain the curved shoulders, cowls, deck walls and fittings. The exact transverse sections, underside and hidden hangar details are estimates. The construction uses generated geometry and procedural finishes. No source photographs or imported ship meshes are required at runtime.

- [Stations](loft.ts) describe a 1,000-unit drawing with +Z forward and +Y up. Scale by length / 1,000 and additionally by beam / 100 along X. The hull reaches X = ±103, the keel reaches Y = −110 and the antenna reaches Y = 68 + 161 × bridgeHeight / 100.
- [Mirrored sides](shell.ts) omit the strip between the hangar lips from Z = −252 to −92. The [hangar](hangar.ts) supplies the floor at Y = −6, ceiling at Y = 12, service walls, lane markings and gates. The external leaf sections slide into the hull. The [collision stock](construction.ts) uses the same gate travel and leaves the transverse path clear.
- [Markings](markings.ts) split the skin at rail crossings. This keeps the teardrop edge continuous across plate boundaries. [Finishes](materials.ts) select hull alloys, paint and emitting glass. [Panel weathering](../../../../../apps/client/gallery/rendering/patina.ts) adds wear without a mesh for each scratch.
- [Deck and keel](fittings.ts), [bridge](bridge.ts) and [drives](drives.ts) preserve the divided bow, inclined observation tower and three independently visible exhausts in every representation. The central outlet sits farther forward than the other two.
- [Construction](construction.ts) binds seven selectable assemblies, a downward ventral docking frame, approximate kinematic box contacts and a rigid fracture policy. The ship always includes the transverse Levels flight bay; its two command decks and escape-pod gallery are optional.

## Inspect the fitted Levels

In Models, choose **Embedded decks**. The switch **Interior → Embed bridge and escape-pod levels** adds the furnished Grievous and Dooku rooms and the pod gallery. The two ship representations use the same mounted outer shells, glazing and procedural finishes. The permanent Levels hangar is independent of this switch.

The Grievous bridge mates its aft entrance to the original forward rib at the measured portal plane. The threshold and the adjacent short passage share a continuous floor with separate jamb and header contacts. The shell's low aft superstructure retains its silhouette at every detail level. The Dooku salon sits inside the upper tower's continuous gray crown and lower fairing, with actual glazing in the opening. The fairings do not enter the surveyed room volume.

Open **Camera locations** beside **Views**. Choose **Dooku salon**, **Dooku: bow**, **Dooku: outside windows** or **Dooku: rear door**. The selector switches only the live camera. You can also pick **Grievous bridge**, **Grievous: bow** and **Escape-pod gallery**. The regular **Views** dropdown still sets model-wide angles. The hull visible through the glass is the same full ship: the forward bridge sees the short tapered nose; the much higher tower sees the forward hull and its emblems. All views and apertures follow edits to ship length, beam and tower height. Inspection viewpoints do not imply walkable connections: this revision has no lift or corridor between the hangar, bridges and pod deck.

![Grievous bridge from the command platform](inside-bridge.jpg)

[Forward blister: real bow through the glass](inside-bridge-bow.jpg) · [Dooku tower: forward hull and insignia from above](inside-tower-bow.jpg) · [Escape-pod gallery](inside-pods.jpg)

Captured in the Windows Babylon Models viewer, seed 1729, Near/Standard, Embedded decks preset. The two exterior-overlook shots use the named camera controls above, not a second model or projected sky photograph.

## Main hangar dressing

Select **Dressed main hangar**, or enable **Interior → Original Levels hangar dressing** independently of **Embed bridge and escape-pod levels**. Choose **Camera locations → Main hangar** to view both parking ranks across the bay. The exact Episode III Levels recipe supplies the two Eta-2s, MTT, static droids, and mounted service equipment. None of the duplicated architecture, fake sky, or optional approach corridors is added. The same open, permeable field stays in front of this variant; Near and Mid display the equipment, while Far keeps the structural bay and field only.

**Interact → Hangar doors → Close / Open** (or set Target to any percentage) drives ten physical leaves on each flank. Both packages stow in stern cassettes and extend toward the bow; at 50% the open half is at the bow end. At 0% the steel closes the gate; at 100% the unchanged pressure field is visible and traversable. This is a carrier control, not a feature of the room layout.

For actual boarding, use **Approach Invisible Hand hangar** in [SpaceSim](../../../../../apps/client/games/space/README.md#invisible-hand-boarding-free-flight). The flight path and the on-foot view share one Babylon scene. See the [placement and clear-lane integration test](../../../../../tests/integration/assets/invisible-hand-hangar-dressing.test.ts).

## Flight: occupied stock and open bays

Enable **Destructible** on the exterior card and enter **Flight**. The flight deck is real geometry. Its unobstructed volume follows the beam and length settings even with the shutters closed. The hangar is visible even with the two bridges and escape-pod gallery switched off.

Where the keel and dorsal fittings overlap the filled side shells, their buried caps do not indicate an empty corridor. The [flight registration](../../shared/fracture/frames.ts) requires another pair of enclosing surfaces from one surviving owner before exposing stock across that apparent gap. The [equipment finish](../../../../../apps/client/gallery/rendering/machinery.ts) shades the resulting cuts with folded metal and crushed cable runs in one object-space PBR draw. A second edit cuts the live surface, not a decal. No prebuilt partitions, texture allocation or baked light are involved.

![Two adjacent waist cuts, with the open flight deck still visible at left](flight-waist.jpg)

[Close-up of the equipment finish](flight-close.jpg) · [After recutting the same exposed surface](flight-repeat.jpg)

![After the spire separates, only the deck windows on the lower structure remain](flight-spire.jpg)

The installed glazing keeps its own response while following each local frame. The [regressions](../../../../../tests/integration/assets/providence-fracture.test.ts) strike a real upper pane, verify that its opposite partner remains, and check that all upper glazing leaves with the separated pylon.

**Capture notes.** Native Babylon Flight renderer, local Chromium, Near + HD, seed 1729, 1360 × 768, Orbit context, fixed 1/60 s presentation ticks. These are deterministic in-process renderer captures, not measurements of input or Worker latency. Replay the test's ordered waist contacts from the port side, holding the camera at `[-482,64,338]` looking at `[-29,0,174]` (FOV 0.69). The close view uses `[-219,2,270]` toward `[-40,3,250]` (0.79); the spire uses `[-373,193,-290]` toward `[0,150,-362]` (0.72). The first two openings were inspected after a further 211 ticks and the spire after 322.

The Near build started at 42,076 triangles. The single fresh-section draw held 1,971, 4,811 and 5,311 triangles respectively after the two adjacent edits and the recut. These are measurements of this sequence, not a limit on future edits. Restoring the model reproduced the original framebuffer hash in each of the three camera views.

In the test, 169 picks per central patch must reach the new opaque cut on all three detail levels. An additional **offline** projected-depth sweep checked a 220 × 60 m waist strip on a 1,100 × 300 sample grid from three bearings after each of the three edits. None of those samples exposed the opposite painted shell. This sweep is not run by the viewer, and it does not certify arbitrary contact locations.

## Local verification

Measured on the default preset, using the production geometry buffers. Bytes include Float32 positions, Float32 normals and 16-bit indices. Batches count owner and finish pairs before viewer processing.

| Detail | Triangles | Buffer bytes | Batches | Triangle ceiling |
| ------ | --------: | -----------: | ------: | ---------------: |
| Near   |    42,076 |    2,297,304 |      73 |           45,000 |
| Medium |    13,603 |      751,530 |      40 |           14,500 |
| Far    |     4,998 |      280,548 |      29 |            5,400 |

Run `npm run test:builder -- --provider invisible-hand` for [indexed geometry probes](../../../../../tests/integration/assets/invisible-hand.test.ts). Rays sample the forked bow, both faces of the painted nose, the swept pylon, three glowing discs, the ventral port and both sides of the opening at 0%, 37% and 100%. The fixture also checks budget rejection, invalid assignments, cancellation and repeatability. [Catalog tests](../../../../../tests/integration/assets/arclight-catalog.test.ts) compare retained manifest, recipe and geometry digests.

Run `npm run test:browser -- invisible-hand.spec.ts` for the [Chromium fixture](../../../../../tests/browser/invisible-hand.spec.ts). The gallery exports its native views, then changes presets and detail. The images here show the actual Babylon.js meshes with the studio floor hidden for inspection. The close-ups use additional camera positions. Review included all six elevations and perspective for each preset, plus matched cameras across the three default LODs. This desktop run gives no physical mobile frame-time measurement.

The **Initial state** fields only seed presets. Running lights and engine power are also live Interact controls; the pressure field is independent of the mechanical door.
