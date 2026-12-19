# Alpha-3 Nimbus-class V-wing

An opt-in Models and Space flight drawing, not the V-19, a retargeted Delta-7 or a new World registry entry. Search **V-wing** under Vehicles. The first preset is the flying Republic airframe. **Fold wings and land** controls the four radiator hinges and all three shoes together. **Cockpit canopy** opens independently. **Panel lighting** and **Engine power** are separate light circuits. Launch Space flight and use **C** for the cockpit.

## Reference fit

The [Star Wars Databank](https://www.starwars.com/databank/v-wing-fighter) establishes 7.9 m length, a central cockpit and both affiliations. Five owner-supplied images (front quarter, side, aft and two parked views) guide the wedge, cut-back radiator tips, exposed bearings and spokes, two short roof vanes, two **vertically stacked** exhaust wells, folded profile and inclined front leg. The [user's secondary link](https://starwars.fandom.com/wiki/Alpha-3_Nimbus-class_V-wing_starfighter) is listed for context; its contents could not be retrieved for this design. No source textures or meshes are embedded.

The nominal side drawing puts the bearing 5.87 m aft of the tip (74% of flight length); the tall vanes span about 6.47 m vertically and angle inward by six degrees. The photographs are perspective views, not orthographic engineering drawings. The twin rear legs, canopy side hinge, interior controls and instrument artwork are interpretations; there is no separate astromech, live instrument telemetry or hand rig.

## Behaviour and controls

Coordinates use unscaled metres, +Y up, +Z forward, port at −X. All stations and ports scale by length / 7.9. A broad centreline keel carries two independently modelled cheeks, leaving an open physical well above the floor. Pilot pad, backrest, headrest, side consoles, grips, pedals, four recessed instruments and optional display ladders are geometry, not an image behind a window. The eye is 702 mm above and 25 mm behind the cushion datum before scaling.

The **park** stroke folds four rigid blades aft during 0–68%, extends three legs at 38–76%, then lowers the assembly to land at 100%. The fixed inner vanes do not rotate. Each shoe is a child of its own inclined leg. The canopy joint rides the keel, so independent hatch motion remains valid while settling. Intermediate inspection values and live initial fractions share one frame. Fully parked builds expose a deck attachment; optical owners follow live strokes, while construction proxies and Space flight contact bounds are surveyed at build time, not recooked on every preview tick.

All presets are editable. [parameters.ts](parameters.ts) defines the exact limits, defaults and tick sizes:

- **Airframe**: length, park fraction, stance and foot length, beam, nose width, dorsal extension, roundels and stripe width.
- **Hub and vanes**: height, chord, cant, bearing spokes, inset divisions and markings.
- **Flight deck**: canopy angle, rise, frame gauge, opacity, seat travel, grip spacing, seat rib count, instrument power, auxiliary displays.
- **Exhausts**: aperture radius, cooling rib count and initial power.
- **Livery**: plate, band, collector, marker, cushion, glass and exhaust colours, weathering, polish and the service-detail seed.
- **Geometry**: near / mid / far preserve the actual four hinges, shoes, pilot, cockpit seal and light outlets. Distant builds omit tiny markings and gauges. Near Eco / Standard / High / Ultra vary ring and canopy sampling separately from Eco / Standard / HD / Ultra HD finishes. The nominal triangle admission ceilings are 46,000 / 20,000 / 8,500 respectively, at most 78 geometry bytes per triangle. These are caps, not measured costs.

The drawing supplies one named part per distinct fixture, with unique parent, surface slot and substance. Render ranges share material buffers instead of allocating a mesh per control. Flight-only damage treats the prow, side shells, bearings and blades as continuous stock, while the chamber and outlet interiors are intentionally hollow. Glass and illuminated inserts are breakaway; upholstery is polymer. The World edition is unchanged.

## Native renders

![Republic flight, bow quarter](hd.jpg)
![Folded aft vanes and the three landing shoes](parked.jpg)
![View from the in-model pilot eye](pilot.jpg)

All three frames were captured with Babylon in Chromium at 1280 × 720, HD materials and Ultra geometry, directly from drawing revision `d5159ee6`. The Republic preset used 18,056 triangles and 13 geometry draws in both flight and Park. The cockpit frame shows the viewpoint, not a seated avatar. This is local visual evidence, not a frame-rate benchmark or an end-to-end Space flight input test.

## Reproduction

Run in a clean checkout with local dependencies:

```sh
npx vitest run tests/integration/assets/alpha3-vwing.test.ts --maxWorkers=1
SCENURGY_REVIEW_SCOPED=1 SCENURGY_REVIEW_WIDTH=1280 node tools/provider-fixtures/asset-review.mjs /tmp/nimbus-review asset-packs/star-wars/spacecraft/ships/alpha3-vwing/hd-review.json
```

Use a new output directory for each run. The review plan adds both affiliations, open well, intermediate states, aft and side signatures, Mid and Far for further visual review. The focused Vitest suite covers geometry budgets, parked contacts, swept blade and gear vertices, replay, and the pilot/lighting contracts.

## Optional pilot station

Turn on **Flight deck → Detailed cockpit**, then choose the **Pilot instruments**
camera. The V-wing's central cranked stick, gated port throttle and warning
buttons move or light independently of the cast dashboard. Auxiliary displays
add a hooded optical repeater, paired engine/system panel and narrow reserve
strip; disabling them removes the emitting faces, not the physical flight
controls. All participate in the as-built landing datum. Far excludes the
new installation. The existing glass, cushion and nose remain unchanged.

Reference: [Lucasfilm's V-wing entry](https://www.starwars.com/databank/v-wing-fighter)
for the airframe. The inside is an original interpretation for this single-seat
Republic interceptor, using the existing interior dimensions and diegetic
[Squadrons VR instrumentation approach](https://www.ea.com/ea-studios/motive/amp/news/the-making-of-vr-part-1);
it is not a cockpit claimed to appear in Squadrons.
