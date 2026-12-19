# Imperial Star Destroyer

![Imperial Star Destroyer · Imperial fleet · Babylon HD, orbit](hd.jpg)

Open **Model library → Star Wars → Imperial Star Destroyer** at `/models.html?model=star-wars%2Fstar-destroyer`. The **Imperial fleet**, **Sealed hangar** and **Silent running** presets share a seed. Use **Bottom** to inspect shutter travel and **Back** to see the three luminous and four dark drive outlets.

The [Models refit](refit.ts) keeps the original ship card, controls, part addresses and `star-wars:imperialCruiser` provider ID. Its [gallery link](gallery.ts) hashes a distinct inspection manifest. Worlds still resolve their signed version of the [builder](builder.ts), including the original v1 drawing. The refit does not change existing saves or introduce a second selectable ship.

![Imperial Star Destroyer · Imperial fleet · Babylon HD, bridge detail](hd-detail.jpg)

## Embarked MB2 hangars

In **Imperial fleet**, open **Camera locations → Ventral dock: both entrances** to look from beneath the ship into the large keel recess. The two entrances share the aft wall of this recess, not the outer skin or the smaller forward shuttle well. **Port MB2 hangar** and **Starboard MB2 hangar** start on the two different decks. **Port hangar: inside the doorway** looks back at the threshold. All are views of one resident ship, not cutaway levels.

Each entrance is 30 m wide by 12 m high on the 1,600 m class hull. Beyond it is a separate 42.8 × 18.3 × 45.1 m [surveyor-built MB2 chamber](../../../levels/mb2-sdestroyer/embedded-hangar.ts). Changing the ship's length scales the two rooms and the cutouts together. An exterior jamb and a shared stepped sill terminate against each entrance; there is no opaque face painted in place of it. The original keel shutters still close under the receiving well. Running lights switch the fittings, not the geometry.

The native Models and SpaceSim geometry includes both rooms at Near, Mid and Far. The [acceptance test](../../../../../tests/integration/assets/imperial-mb2-hangars.test.ts) checks real entrance rays, back walls, floor, ceiling, stock contacts and subdivision into independently addressable port/starboard surfaces. Historical World save geometry remains pinned. This is a geometric installation: it does not add a docking or boarding command.

The **Port hangar: wall detail** camera is offered only at Near, where the corresponding recessed service panel and cast lamp foot exist as individual surfaces. On the final pass each room measures 14,446 / 7,896 / 3,082 triangles at Near / Mid / Far. Both decks share one live reflector in the static HD/Ultra Models view; the bright strips themselves remain ordinary modeled lights when real-time reflections are disabled.

These three frames were exported from one resident ship using the camera locations above (Babylon, Windows, Near, HD). In addition to checking each doorway, the [native flight mesh test](../../../../../tests/integration/assets/imperial-mb2-hangars.test.ts) traces a continuous open approach from beneath the original shutters into either room and verifies that the closed shutters block that approach. It does not simulate a landing.

![Both open MB2 hangars in the aft wall of the ventral well](mb2-ventral-pair.jpg)

![View along the port hangar wall and threshold from the deck](mb2-port-threshold.jpg)

![Near detail of recessed service covers, white lenses and cast footings](mb2-port-wall.jpg)

## Reference pass

The four additional views show a shallow wedge, a dark recessed belt and stepped shoulders beneath a short T-shaped bridge. The proportions are estimates, not surveyed dimensions. No reference image or imported ship mesh is embedded in the model.

![Three stepped shoulders and the dorsal service strip](refit-fleet.jpg)

[Deck plans](refit-island.ts) widen in steps rather than scaling the bow outline. Each pitched roof meets its own recessed fascia. The pylon, split dome supports and aerial remain visible above it.

![Forward bridge face, central windows and dome cages](refit-bridge.jpg)

[Service bands](refit-bands.ts) stagger projecting cases, vent slots and groups of tiny viewport panes. The [finish table](materials.ts) gives the lenses a warm emission and the armour a finer procedural plate pitch. The surrounding metal has no painted highlights, glow or shadows. Switching off both lighting circuits leaves the geometry intact.

![Recessed flank lights below the projecting armour](refit-trench.jpg)

[Hull strakes](refit-hull.ts) follow the sloped armour and stop short of both openings. Three illuminated banks on each flank sit behind the outer lip. The central shutter closes only the large aperture.

![Underside with the main hangar open, forward shuttle bay and aft bulb](refit-keel.jpg)

![Sealed hangar preset with the shuttle recess still open](refit-sealed.jpg)

The [capture list](refit-hd.json) specifies ten native Babylon HD views, including a fixed-camera comparison across all three levels and the silent variant. Run from the repository root with a fresh output directory:

```sh
SCENURGY_NO_GAMEPADS=1 SCENURGY_REVIEW_SCOPED=1 node tools/provider-fixtures/asset-review.mjs review-isd asset-packs/star-wars/spacecraft/ships/star-destroyer/refit-hd.json
```

The first two captures are stored here as `hd.jpg` and `hd-detail.jpg`. The fleet, bar, trench, keel and sealed views appear above with a `refit-` prefix (`bar.jpg` becomes `refit-bridge.jpg`). [Shared camera and cost review](../../README.md#native-gallery-review).

## Drawing and controls

[Layout](layout.ts) uses right-handed metres about mid-length. Forward is +Z, dorsal is +Y and port is −X. The transom sits at −740 m. The three largest nozzle lips reach −800 m and the prow reaches +800 m. [Hull construction](hull.ts) sweeps four planar quadrants, each with a 0.205 transverse fall and a 0.062 longitudinal fall per metre. Exact longitudinal breaks allow the underside to stop at the two bay mouths. The recessed belt connects the upper and lower edges. The [writer](mesh.ts) scales all positions uniformly at the end.

| Input         | Range and default                      | Effect                                                                       |
| ------------- | -------------------------------------- | ---------------------------------------------------------------------------- |
| length        | 800–2,400 m, default 1,600             | Scales hull, circular sections, contacts and dock position together          |
| hangarOpen    | 0–100%, default 100                    | Changes the main hangar's clear width from zero to 148 m at reference length |
| panelDensity  | 0–100%, default 85                     | Controls optional access plates and relief on the island                     |
| engineGlow    | Boolean, on                            | Lights the three main bells. The four smaller throats remain dark            |
| runningLights | Boolean, on                            | Powers windows, beacons and the lamps on both gantries                       |
| seed          | Gallery values 1–99,999, default 1,729 | Drives repeatable panel sites without moving structural anchors              |

A [bay](bay.ts) leaf reaches from 0.74 times the opening percentage to 79 m from the keel. The last 5 m stays in its guide. Closing the bay covers the lamps and ceiling. The smaller shuttle recess stays open. The [command island](terraces.ts) follows the local armour slope through three receding decks. [Bridge](bridge.ts) wings share a tapered pylon and support the two independently named faceted domes. [Drives](drives.ts) revolve axial sections through the outer housing, rolled lip and recessed throat. The [transom](transom.ts) joins them to the sloped armour.

## Semantic and physical evidence

[Construction](construction.ts) provides 62 stable part IDs at all levels. Each shaft owns a nozzle and emitter. The bridge owns wings, glazing and the aerial. The bay has separate leaves, gantries, lamp banks and roof. Repeated strips and trim belong to the relevant structural bank. Each drawn index range resolves through a slot to its owner, alloy or lens, appearance and opaque optical response. Lighting changes finishes only. The range table preserves more detail than the inspector's shared draw name.

The kinematic exterior uses 126 primitive contact proxies. Strip approximations can differ from sloped plating, especially at the bow. Both mouths remain free of hull contact. Door proxies track their own moving edges. The required dock datum stays at the roof centre, 20 m above the midplane at Z = 93.5 m. These contacts do not drive recognition. The public port carries a geometric reference only. There is no automatic docking, traversable ship interior, damage simulation or flight logic.

## Verification

Each request builds just one level. Near retains fine service racks, panel lips and radial seams. Medium shortens the lists of station samples, simplifies gallery frames and merges close metal tones. Far keeps the mouths, shutters, lights, tower, seven drives and essential axial profiles with fewer radial sectors. The declared triangle ceilings are 50,000, 23,000 and 8,500. Each budget allows 78 bytes per independent triangle. Scale and contacts stay fixed.

Measured for the Models refit at seed 1,729, 1,600 m, 85% panel density and fully open doors. Buffer bytes count positions, normals and indices once per provider batch.

| Level  | Triangles | Vertices | Buffer bytes | Draws | Slot ranges | Parts |
| ------ | --------: | -------: | -----------: | ----: | ----------: | ----: |
| Near   |    45,248 |   91,192 |    2,460,096 |    42 |         266 |    62 |
| Medium |    15,654 |   31,716 |      855,108 |    37 |         238 |    62 |
| Far    |     4,558 |    9,348 |      251,700 |    25 |         135 |    62 |

The [finish table](materials.ts) reserves only coatings that the relevant kind of component may use. This brought the default construction record from 603 bindings to 286 and from 129,233 to 81,958 UTF-8 bytes in compact JSON. Each draw retains its original surface ranges.

The local sweep exercised 101 combinations per level. It covered every integer door opening, both ends of the length and density ranges, varied seeds and independent lighting states. The highest observed counts were 46,852 / 15,812 / 4,566 triangles. All 303 builds passed SDK validation. These are sample maxima. Software rendering on a desktop does not establish mobile frame time.

Run `npx vitest run tests/integration/assets/star-destroyer-refit.test.ts` for [Models checks](../../../../../tests/integration/assets/star-destroyer-refit.test.ts). Rays compare the new shoulder against the original drawing, resolve both rail lips and each lens bank and check the open keel. Two other tests vary lighting, dimensions, density and seeds, and measure real output against all three limits.

Run `npm run test:builder -- --provider star-destroyer` for the [ship fixtures](../../../../../tests/integration/assets/star-destroyer.test.ts). The five cases check transverse sections, the port, door travel and contact clearance, bridge and drive hits, appearance-only changes, replay, budget refusal and cancellation. Run `npm run test:builder -- --case star-destroyer/hangar` for the isolated bay check.

## Original drawing, retained for World replay

The [original forward view](star-destroyer.jpg) and comparisons below predate the inspection refit. The default v1 worker emits 45,074 / 15,228 / 4,198 triangles. At near detail, the refit adds 174 triangles without increasing the 42 material batches.

![Recessed transom with three luminous main drives and four auxiliaries](stern.jpg)

The supplied stern view sets the spacing of the three bright discs, the relatively small central cores and the paired auxiliaries. In the [forward and bridge views](bridge.jpg), check the paired domes, short aerial lattice and three stepped galleries. The [underside view](hangar.jpg) shows the two ranks of floodlights, ceiling rails and cargo bulkhead. The fine patterns in the maintenance bays are procedural approximations. The smaller shuttle well remains simpler than the main aperture.

- [Six workbench views](views.jpg) show front and back, port and starboard, then top and bottom. The [preset comparison](presets.jpg) shows powered and silent drives above matched crops of the open and sealed hangar.
- [Near, medium and far](levels.jpg) use the same camera, from top to bottom. The central tower silhouette, long belt and foredeck angle survive. Fine panel relief and many scattered windows disappear at distance.
- The space views use the actual Babylon gallery mesh and finishes in an off-gallery inspection scene with a static star field, no ground and a grazing key light. The comparison camera looks from (−790, 350, 1730) toward (53, 77, −5) with a vertical field of view of 0.397 radians. The background and lighting are presentation choices. The neutral inspection mode retains its own grid and studio lighting. The contextual HD frames at the top show the new edition.

Run `npm run build`, then `npx playwright test tests/browser/star-destroyer.spec.ts`. The [browser fixture](../../../../../tests/browser/star-destroyer.spec.ts) exports seven standard gallery angles and four comparison frames per environment. Both the development server and production build were checked locally in Chromium 133 with SwiftShader. These images serve as inspection evidence. They are not pixel comparison baselines.

## What if only the port side is visible?

The opposite side stays in the recipe. A ray first touches the facing side, whether both rails share one finish or use different ones. The central dock is behind the closed leaves even though its datum remains at the roof. Use the first visible surface and its range binding. Reading the part inventory alone would disclose hidden components.

## Flight: exposed structure

With Damage enabled, cuts reveal cellular structure in the wedge, folded conduit bundles in the bridge neck and stern spine, and compact equipment in the command galleries. These procedural finishes share a 6.5 m pitch on the 1,600 m hull and respond to the scene lights. They add no partitions or extra geometry to the intact model. The main hangar and shuttle bay keep their own clear volumes, even behind closed shutters.

![Bridge neck after a second cut at the same point · Near HD](neck-repeat.jpg)

![Stern spine alongside the recessed gallery · Near HD](stern-cut.jpg)

Both views use Babylon Flight at 1360 × 768 with HD Orbit lighting at 1.26 gain, gravity off. [Live-mesh checks](../../../../../tests/integration/assets/imperial-fracture.test.ts) probe the exposed surfaces and both docking bays on all three LODs. They also check that a second cut deepens the opening without displacing the opposite wall.
