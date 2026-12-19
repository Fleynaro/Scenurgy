# A-wing Fighter

**Models → Star Wars → A-wing Fighter** · **Games → Space flight**. Start with Alliance · Red flight or choose the on-deck preset to examine the seat and belly. A single live landing stroke tucks the three pads into the frame; the canopy, engine power and panel lights are independent controls. The default 6.9 m length, name, arrowhead silhouette and twin large engines follow the [Star Wars Databank](https://www.starwars.com/databank/a-wing-fighter).

## Drawing and provenance

Visual reference: the supplied `star_wars_a-_wing.glb`. Its metadata credits Daniel ([DanielAndersson](https://sketchfab.com/DanielAndersson)) for [Star Wars: A- Wing](https://sketchfab.com/3d-models/star-wars-a-wing-eea1fe7e7cf54cb9b1b508a1841c09b9), marked [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). See the [mesh attribution and changes](LICENSE.mesh.md) and [offline importer](../../../../../tools/a-wing/README.md). Five selected exterior regions supply 4,634 indexed triangles per side (9,268 in total after reflection) at Near Standard, High and Ultra. The keel, cockpit, hatches, landing stroke, seating and material recipes are generated, not replayed from the file. No GLB, textures, authored UVs or third-party runtime are bundled. The drawing reproduces the broad red split prow, rounded ivory chines, canopy bow, raised spine, twin jackets with stand-off rings, four secondary lights, canted tail fins and saddle-coloured ribbed upholstery. Landing stroke, hatch movement and instrument details are artistic choices, not measured engineering.

Dimensions are unscaled metres (+X starboard, +Y up, +Z forward). The arrow spans −3.45 to +3.45 in Z. The two prow pieces stop at a real negative slot, not a black line. The red stripe and two wing profiles share 13 stations cut from the original triangular surfaces. Their width, crown and rolled edges are interpolated as the spine, beam and notch change. Two source fins, jacket and two collars are reflected from canonical coordinates per side; the gear and cockpit mounts stay fixed. Far, Mid and Eco use simplified local shells instead of decoding decorative exterior plates. The centre keel and paired cheeks leave an empty seat well. The eye sits 702 mm above and 25 mm behind the adjustable seat datum. Shafts pivot over the first 74% of the gear stroke, then the whole ship settles onto three pads. The starboard hinge carries only the transparent canopy, rails and frames. Pivot locations, physical dimensions, optical geometry and flight station all scale once with length / 6.9.

## Editable parameters

[parameters.ts](parameters.ts) is the authoritative field list, including limits and tick sizes. Presets only change assignments; they do not switch implementations.

- **Airframe:** length scales the drawing; park fraction, centre height and foot length set the stance. Shoulder beam, nose width, notch depth and opening, red spine width and bay count vary the plan.
- **Stabilizers:** upper height, lower depth, cant and sweep change all four outlines. Tip marks remain optional.
- **Flight deck:** opening angle, bubble rise, frame gauge and transparency; seat slide, rib count and grip spacing; display visibility and dashboard brightness.
- **Exhausts:** pod radius and spacing, jacket divisions, tooth count and drive power. The two large and four small aft lights respond smoothly to one power circuit.
- **Livery:** hull, band, panel, marker, seat, glazing and exhaust colours; surface wear and polish; integer detail seed for switches, readouts and service marks. Emissive inserts remain separate from painted metal.
- **Representation:** Near / Mid / Far are direct builds from a stable semantic tree. Fine panel seams, upholstery ribs and gauges drop away at distance. The notch, rings, cabin, landing assemblies, eye and six light patches remain. Eco / Standard / High / Ultra near curves are independent of Eco / Standard / HD / Ultra HD material quality. Budget ceilings: 46,000 / 20,000 / 8,500 triangles, at most 78 bytes per triangle.

Parts carry named optical slots and their own materials, batched by coating, not a draw call per hinge. Thick skin masses receive continuous section stock in the shared damage renderer. The empty pilot well and open rings stay empty. Laminates follow individual plates; glass and light lenses can break away. The host surveys flight bounds and seat at build time; preview motion alone does not rebuild the simulation. Existing World locks stay unchanged.

## Local verification

```sh
npx vitest run tests/integration/assets/a-wing.test.ts --maxWorkers=1
SCENURGY_REVIEW_SCOPED=1 SCENURGY_REVIEW_WIDTH=1280 node tools/provider-fixtures/asset-review.mjs /tmp/arrow-review asset-packs/star-wars/spacecraft/ships/a-wing/hd-review.json
npx playwright test tests/browser/arrow-flight.spec.ts
```

## Native previews

![Alliance flight, bow quarter](hd.jpg)
![Deck: three deployed shoes and side-hinged glass](parked.jpg)
![Pilot-eye view of the instruments](pilot.jpg)
![Six independently labelled outlets on one throttle](stern.jpg)

Babylon in Chromium captured these views directly at 1280 × 720 with HD materials and Ultra geometry. The instrument frame is composed from the pilot eye looking down at the displays, not a live game screenshot. The ship uses procedural paint and trim, not the input mesh's material colours or UVs.

Local measurements for the stock flight recipe with damage enabled. Geometry bytes count XYZ, normals and indices; range bytes measure only the UTF-8 JSON encoding of the per-batch surface lists, not a transport or heap profile.

| Detail | Triangles | Vertices | Geometry bytes | Range bytes | Batches | Damage components |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Near Ultra | 27,606 | 68,188 | 1,802,148 | 53,701 | 13 | 337 |
| Mid | 8,038 | 18,192 | 484,836 | 36,185 | 12 | 233 |
| Far | 2,434 | 5,520 | 147,084 | 12,981 | 10 | 86 |

Repeated rebuilds, a full swept-vertex test of the three struts from four initial travel positions, compound edits at both field limits, optical queries, and all four presets at all three flight levels were checked locally. The seat itself was exercised in the fleet builder with Eco geometry. These are not mobile frame-rate claims.

## Optional RZ-1 flight instruments

Use the **Interceptor · Flight instruments** preset or enable **Detailed cockpit** in the Flight deck group. At Near/Mid, choose **Pilot: flight instruments** in Camera locations. Stock defaults, seat and canopy placement do not change. At Far the detailed interior is omitted.

The optical layout follows the [A-wing cockpit in Squadrons](https://www.pcgamesdatabase.de/titles/2020/starwarssquadrons/sshot18.jpg): a freestanding port scope, tapered central target hood and two lower round readouts. Bezels, recessed glass, grip boots, throttle gate, wiring and fasteners are generated geometry. Screen pixels in flight belong to SpaceSim; the exhibit does not bake in an opponent, a fake pursuit warning or a fixed damage state. No reference images are included in the model.

The removable lower cassette carries an unlabelled service breaker row, inset power/tracking bars and guarded brake/fire indicators linked to active flight input. Small light pipes indicate standby; functional lamps animate only in response to game state. The left arm rail uses recessed cartridges; the right rail uses rotary detents, with independent fittings, washers and witness marks. Choose **Pilot: switch banks and grips** in Models to inspect them without altering the default in-flight sightline.

Reference: the [closer in-game cockpit view](https://strategywiki.org/wiki/Star_Wars%3A_Squadrons/A-wing) shows the stacked trio of colored segments and the row of fine indicators. Shapes and placement informed the new tapes and guarded controls; the source image is not part of the asset.
