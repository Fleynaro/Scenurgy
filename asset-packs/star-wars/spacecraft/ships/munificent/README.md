# Munificent-class star frigate

![Munificent-class star frigate · Munificent-class star frigate · Babylon HD, orbit](hd.jpg)

Use the two separated forward shells and the transverse spar to inspect deep recesses, edge glints and small emissive apertures in the same view.

[Reproduce this view and compare LOD costs](../../README.md#native-gallery-review).

[Star Wars](../../../README.md) · [Gallery](gallery.ts) · [Class builder](builder.ts)

The design invariant is a clear central opening between two independently curved forward leaves, a narrower pair of aft shells, a transverse spar through the waist and separate upper and lower tail fins. Changing span, fin height or livery must not move either set of shell stations. A held-out short, broad frigate with clipped wings, tall fins, no markings and a live engine should preserve those openings at each level. A cruiser pin must fail before drawing.

![825 m Separatist frigate in the Babylon model gallery](munificent.jpg)

[Six elevations](views.jpg) · [Aft and underside](stern.jpg) · [Bridge, waist, exhausts and bow](details.jpg) · [Three levels from one camera](levels.jpg) · [Banking Clan and Silent picket](refits.jpg)

## Selection and replay

Open **Model library → Star Wars → Munificent-class star frigate** or use `/models.html?model=star-wars%2Fmunificent`. The repeatable design `star-wars:munificent-v1` belongs to the `star-wars:Frigate` type. Ask the registry for `frigate` in the Star Wars setting. The linked provider is `star-wars:munificentFrigate`. Edition 1.6.0 introduces this class. The [catalog tests](../../../../../tests/integration/assets/arclight-catalog.test.ts) also exercise the six retained editions and incompatible pins.

[Parameters](parameters.ts) are checked at admission and again on recipe decode. The sparse input can use defaults. A stored v1 recipe needs a complete assignment. Variation seed and level belong to the caller and are separate from that assignment.

| Gallery control | Standard   | Domain and effect                                                                                                  |
| --------------- | ---------- | ------------------------------------------------------------------------------------------------------------------ |
| Hull length     | 825 m      | 630–1,000 m. Scales all three axes.                                                                                |
| Beam            | 100%       | 85–115%. Stretches every transverse coordinate, including drive centres.                                           |
| Wing span       | 100%       | 70–125%. Moves the tips and interpolates the outboard parts while the roots stay fixed.                            |
| Fin height      | 100%       | 65–130%. Extends each fin away from its socket. The mast sets the upper bound on shorter variants.                 |
| Livery          | Separatist | Blue Separatist, ochre Banking Clan or Graphite. Banking changes the crest to a sun.                               |
| Insignia        | On         | Removing the two badges also removes their construction entries.                                                   |
| Panel density   | 85%        | 0–100%. Changes eligible near-detail sites. Stable per-site samples preserve the existing layout as density grows. |
| Weathering      | 80%        | 0–100%. Controls metre-scale wear on the gallery metal finishes.                                                   |
| Running lights  | On         | Switches pane and marker appearances between powered and unpowered lenses.                                         |
| Engine glow     | 90%        | 0–100%. Scales gallery core and liner emission independently of running lights.                                    |
| Variation seed  | 1729       | 1–99,999 in the gallery. The host also supplies feature identity, so use the same feature when comparing builds.   |
| Geometry detail | Near       | Near, mid or far. Each request generates just that level.                                                          |

The **Banking Clan** example uses seed 911, 115% span, 110% fins and 25% weathering. **Silent picket** uses seed 2603, graphite panels, 78% span, 72% fins, 55% density, 65% wear, dark windows, no crests and 12% drive emission. To check independent controls, turn the windows back on and set drive emission to zero. The five opaque nozzle centres must still be present.

## Constructing the shape

The five supplied views constrain different features. The blue oblique and elevated front views establish the split, taper and crosswing span. The isolated side view fixes the shoulder rise, exposed waist, bridge offset and fin heights. The ochre profile supplies the alternative markings. The aft image shows a high central exhaust and four lower openings. Cross sections and the unseen underside are estimates. There are no external model or image dependencies.

1. Work in right-handed drawing coordinates, origin at mid-length on the central girder. Positive Z points towards the bow, positive Y towards the dorsal fin, negative X towards port. [Profiles](profile.ts) cover −500 to +500. One drawing unit is `length / 1000` metres. X also receives `beam / 100`. For example, the nominal span is `2 × 380 × 0.825 = 627` m. The common writer reflects winding on port and corrects normals for transverse scale.
2. Each station gives the throat, outer radius, crown and lip. Interpolate the four measurements first, then bend each [shell](shell.ts) through a quarter ellipse. Retract the nose's outer edge up to 46 units, without moving the inner tip. Inset the lining along both axes. Close exposed rims and leave the waist open. The [insignia](markings.ts) uses the same surface map, so widening the hull moves both the crest and its part datum.
3. Build the [central girder and keel](hull.ts), [open links](waist.ts), [spar](wings.ts) and [fins](fins.ts) from fixed sockets. Port and starboard share a projected span law. The aft slot exposes the upper [drive](drives.ts). The [command decks](bridge.ts) step forward above the central opening. The lit face has individual panes at inspection distance.
4. [Construction](construction.ts) subtracts each parent datum before converting to metres. Its 49 contact boxes approximate a single kinematic body. The required `ventralDock` on `hull.keel.dock` sits at drawing position (0, −60, 145), facing down. Its composed position is (0, −49.5, 119.625) m on the standard ship. The construction recipe contains no interior or pre-generated fragments.

## Parts, surfaces and cost

Nine jobs each count and then write directly into sized arrays. The [component inventory](components.ts) defines stable paths before emission. The default construction has 328 parts and 1,646 legal [slots](slots.ts), including reduced finishes. The `hood` and `wings` nodes group child surfaces. A bay owns its service marks. Individual links, wing joints, bridge panes, fin caps, nozzle rims and cores have their own identities where present. For example, `engines.upper.nozzle.core` and `engines.portInner.nozzle.core` share a draw and have distinct ranges.

[Skin](skin.ts) selects each owner. The shared [facet writer](../../../shared/facets.ts) reserves one contiguous interval per owner and finish, including later visits to that owner. For triangle number i in a batch, look up the slot containing index offset 3i. The slot supplies the part, appearance, substance and optical response. The opaque lenses terminate a ray even with their lamps off. The gallery inspector groups mixed-owner draws by their common ancestor and keeps the individual bindings in `surfaces`. These probes establish geometry ownership and occlusion. Actor recognition requires the separate perception pipeline.

Measured on the default gallery assignment at 627 × 230.175 × 825 m (X, Y, Z). Geometry bytes count position, normal and index arrays once. The last column measures the optional range arrays encoded as compact JSON, excluding construction and JS object overhead.

| Level | Triangles | Vertices | Geometry bytes | Batches | Index ranges | Hit parts | Range JSON bytes |
| ----- | --------: | -------: | -------------: | ------: | -----------: | --------: | ---------------: |
| Near  |    34,380 |   69,336 |      1,870,344 |      83 |        1,134 |       326 |          112,992 |
| Mid   |    13,598 |   27,708 |        746,580 |      49 |          507 |       273 |           49,498 |
| Far   |     5,284 |   11,026 |        296,328 |      39 |          255 |       160 |           23,388 |

The three levels use 18, 10 and 6 angular intervals per leaf. Mid drops the small surface marks and fine pane divisions. Far retains structural bay boundaries, crests, the open tips, the dock and five drive cores with coarser profiles and fewer tones. The [limits](construction.ts) reserve 50,000 / 19,000 / 7,000 triangles at up to 78 bytes each. Declared deviations are 0 / 12 / 32 drawing units multiplied by the length scale and the largest dimension multiplier. These are design allowances. The physical proxies, hierarchy and port stay fixed when detail changes.

A supplemental sweep of 36 assignments at all three levels measured maximum counts of 35,280 / 13,926 / 5,612 triangles and 1,919,904 / 765,252 / 315,000 bytes. To repeat it, start from preset `i % 3` for i = 0…35 and seed `1601 + 1229 * i`. Cycle beam through 85, 115 and 99. Alternate length 630 and 1,000. Change fin height between 65 and 130 every two iterations and span between 70 and 125 every three. Disable insignia and set density to zero every fifth assignment starting at zero. Use insignia and full density otherwise. These are geometry measurements. No phone frame times were collected.

## Flight damage

On the optional destructible Models build the two fin crowns and their raised foil follow the actual collars and pedestal. Losing the contact releases the crown together with its relief and lining. The [structural checks](../../../../../tests/integration/assets/munificent-fracture.test.ts) also keep a dented but supported crown in place. The exposed manifold uses [bundled conduits](../../../../../apps/client/gallery/rendering/bundles.ts), a continuous field across the broken shell, rather than a new image on each face. Opposing material is required: the open space between forward lobes and the recesses over the drive assembly remain open. [Native section checks](../../../../../tests/integration/assets/ship-section-materials.test.ts) cover repeated cuts at Near, Mid and Far.

## Verification

From the repository root with dependencies and Playwright Chromium installed, run

```sh
npm run test:builder -- --provider munificent
npx vitest run tests/integration/assets/arclight-catalog.test.ts tests/unit/pack-gallery.test.ts tests/unit/asset-validation.test.ts
npm run build
npx playwright test munificent.spec.ts --workers=1
```

The [provider tests](../../../../../tests/integration/assets/munificent.test.ts) check extents, actual gaps, both sides of section boundaries, ownership and occlusion, attachment composition, repeated builds and invalid requests. The [browser run](../../../../../tests/browser/munificent.spec.ts) exports 31 frames per browser profile. Seven views cover the default, three show refits and 21 cover all levels of a short 630 m ship with 125% span and 130% fins. The local headless Chromium run disabled gamepad discovery to avoid a platform crash. This workaround is external to the application.

The review images above are Babylon gallery captures with the grid and floor hidden. The perspective comparison uses camera alpha 2.169 rad, elevation 0.54 rad, vertical field of view 0.332 rad, radius 1,730 m and target (0, 0, 41) m. Inspect the outer tips from below, the bridge face from ahead and the drive rims from directly astern. Elevated angles naturally hide part of the outer drives behind the hood.

For an approximate profile check, threshold the supplied 1,200 × 400 side image at alpha 128. For each orthographic side view, take pixels differing from the background by more than three levels in any colour channel, face the bow right, match the occupied horizontal extent and map the girder to row 200 using a uniform scale. The rendered masks overlapped the reference by 85.4% and 85.9% (intersection over union). The largest difference is the exposed waist around the links. This score describes a two-dimensional silhouette only.
