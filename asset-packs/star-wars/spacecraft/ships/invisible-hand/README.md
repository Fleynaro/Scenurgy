# Invisible Hand • Providence class

![Invisible Hand · Invisible Hand · Babylon HD, orbit](hd.jpg)

The thin tower and the forward flanks are both visible here. Check the oblique blue bands for broken normals where the hull narrows.

[Reproduce this view and compare LOD costs](../../README.md#native-gallery-review).

[Star Wars pack](../../../README.md) · [Class builder](builder.ts) · [Gallery](gallery.ts) · [Catalog](../../../worker-assets.ts)

![The standard flagship viewed from the bow quarter in Babylon.js](invisible-hand.jpg)

[Six orthographic views](views.jpg) · [Engine cluster](stern.jpg) · [Through-deck hangar](hangar.jpg) · [Striped variant](blockade.jpg) · [Three detail levels](levels.jpg)

## Inspect the flagship

Run `npm ci` and `npm run dev` with the project's Node version. Open `/models.html?model=star-wars%2Finvisible-hand` or choose **Model library → Star Wars → Invisible Hand**. Select **Right** for the supplied broadside orientation, then orbit a few degrees to look across the hangar floor. The three presets demonstrate the same design with different settings.

| Preset           | Seed | Hangar | Visible features                                                              |
| ---------------- | ---: | -----: | ----------------------------------------------------------------------------- |
| Invisible Hand   | 1729 |   100% | Blue ribbons, white teardrop centres, gold trim and a crest on each shoulder. |
| Blockade stripes |  911 |    50% | Blue and yellow recognition bars and partial shutters.                        |
| Graphite patrol  | 2603 |     0% | Closed doors, dark enamel, dim drives, unlit navigation lamps and no crests.  |

The worker links `star-wars:providenceCruiser` under the `star-wars:galaxy` setting in manifest 1.2.0. A caller can select the repeatable design `star-wars:providence-v1` or resolve the named subject `star-wars:invisible-hand`. The host owns subject identity, placement and continuity. The gallery runs the same checked provider without committing an entity. Editions 1.0.0 and 1.1.0 remain separately addressable.

## Parameters

A caller can supply sparse assignments such as `{"length":1000,"bayOpening":37,"livery":"blockade","bridgeHeight":93}`. The [codec](parameters.ts) validates every explicit assignment and seals the full set for replay. The gallery also supplies `seed` (1–99,999) and `lod` (near, mid or far). These select a variation and a representation via the SDK.

| Field         | Range                          | Default    | Effect                                                                                        |
| ------------- | ------------------------------ | ---------- | --------------------------------------------------------------------------------------------- |
| length        | 800–1,500 m                    | 1,088      | Distance between the forward cutwater and the rearmost cowl.                                  |
| beam          | 90–110%                        | 100        | Transverse scale of the hull, bay and fittings.                                               |
| bridgeHeight  | 85–115%                        | 100        | Vertical stretch of the observation spire about its foundation.                               |
| bayOpening    | 0–100%                         | 100        | Retract both pairs of lateral shutters. At full travel the passage is 150 drawing units wide. |
| panelDensity  | 0–100%                         | 85         | Seeded maintenance panels and object-space weathering.                                        |
| livery        | separatist, blockade, graphite | separatist | Forward pennants, recognition bands and pigmented enamel.                                     |
| insignia      | boolean                        | true       | Hexagonal shoulder crests, independent of the main livery.                                    |
| runningLights | boolean                        | true       | Windows and guide lamps.                                                                      |
| engineGlow    | 0–100%                         | 85         | PBR emission of the three drive throats and their annuli.                                     |

## Geometry

Six supplied views establish the silhouette and two different paint schemes. The side elevation constrains longitudinal stations, the spire rake, the forward bulb and the landing shoe. The three-quarter, bow, rear and hangar views constrain the curved shoulders, cowls, deck walls and fittings. The exact transverse sections, underside and hidden hangar details are estimates. The construction uses generated geometry and procedural finishes. No source photographs or imported ship meshes are required at runtime.

- [Stations](loft.ts) describe a 1,000-unit drawing with +Z forward and +Y up. Scale by length / 1,000 and additionally by beam / 100 along X. The hull reaches X = ±103, the keel reaches Y = −110 and the antenna reaches Y = 68 + 161 × bridgeHeight / 100.
- [Mirrored sides](shell.ts) omit the strip between the hangar lips from Z = −252 to −92. The [hangar](hangar.ts) supplies the floor at Y = −6, ceiling at Y = 12, service walls, lane markings and gates. Each leaf retracts by 0.75 × bayOpening units. Its last five units stay in a pocket. The [collision stock](construction.ts) uses the same gate travel and leaves the transverse path clear.
- [Markings](markings.ts) split the skin at rail crossings. This keeps the teardrop edge continuous across plate boundaries. [Finishes](materials.ts) select hull alloys, paint and emitting glass. [Panel weathering](../../../../../apps/client/gallery/rendering/patina.ts) adds wear without a mesh for each scratch.
- [Deck and keel](fittings.ts), [bridge](bridge.ts) and [drives](drives.ts) preserve the divided bow, inclined observation tower and three independently visible exhausts in every representation. The central outlet sits farther forward than the other two.
- [Construction](construction.ts) binds seven selectable assemblies, a downward ventral docking frame, approximate kinematic box contacts and a rigid fracture policy. This exterior models the transverse flight bay. It provides no personnel interiors or flight simulation.

## Local verification

Measured on the default preset, using the production geometry buffers. Bytes include Float32 positions, Float32 normals and 16-bit indices. Batches count owner and finish pairs before viewer processing.

| Detail | Triangles | Buffer bytes | Batches | Triangle ceiling |
| ------ | --------: | -----------: | ------: | ---------------: |
| Near   |    42,076 |    2,297,304 |      73 |           45,000 |
| Medium |    13,603 |      751,530 |      40 |           14,500 |
| Far    |     4,998 |      280,548 |      29 |            5,400 |

Run `npm run test:builder -- --provider invisible-hand` for [indexed geometry probes](../../../../../tests/integration/assets/invisible-hand.test.ts). Rays sample the forked bow, both faces of the painted nose, the swept pylon, three glowing discs, the ventral port and both sides of the opening at 0%, 37% and 100%. The fixture also checks budget rejection, invalid assignments, cancellation and repeatability. [Catalog tests](../../../../../tests/integration/assets/arclight-catalog.test.ts) compare retained manifest, recipe and geometry digests.

Run `npm run test:browser -- invisible-hand.spec.ts` for the [Chromium fixture](../../../../../tests/browser/invisible-hand.spec.ts). The gallery exports its native views, then changes presets and detail. The images here show the actual Babylon.js meshes with the studio floor hidden for inspection. The close-ups use additional camera positions. Review included all six elevations and perspective for each preset, plus matched cameras across the three default LODs. This desktop run gives no physical mobile frame-time measurement.
