# Passenger buses

[Vehicles](../README.md) · [Provider architecture](../../../docs/BUILDER_ARCHITECTURE_PLAN.md)

## Inspect or edit a bus

Run `npm run dev`, then open [Passenger bus](http://127.0.0.1:5173/models.html?model=vehicles%2Fpassenger-bus) or choose **Vehicles → Passenger bus**. Open **Browse 48 presets**. The [gallery entry](gallery.ts) supplies **215 bus controls in 22 groups**, plus registration seed and geometry detail. Changing equipment reveals its settings. A hidden setting survives while inactive. Choosing a different [preset](presets.ts) resets the whole assignment, including hidden controls.

![All 48 passenger vehicles, in selection order](thumbnails.jpg)

The thumbnails come from actual near geometry with daylight at intensity 0.85, no grid, a horizontal orbit of 0.69 radians and an elevation of 0.205 radians. Each 690 × 414 source was perspective-fitted to its own vertices, including the far ends of mirrors and poles, before reduction to a 300 × 180 cell. Compare lengths in the inspector rather than by counting pixels. Scales differ between cells.

| Start here                        | Try this edit                                                                  | What to inspect                                                                                                                                                      |
| --------------------------------- | ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Azure, Oak County, Alba           | Compare the first three cards at Near                                          | Low entrance stock, the projecting bonnet and the high luggage bays follow three supplied photographic references. Look for the actual seat backs through the glass. |
| Regent, Horizon, Grand Parade     | Move the staircase, change decks, select emergency windows                     | The lower deck reserves the stair footprint. The upper floor has an opening. At most one terminal window per selected deck carries a release and two readable faces. |
| Crossrail, Catenary, Spine        | Turn the two available hinges in opposite directions on a three-section design | Each yaw is relative to its predecessor. At ±38° the inner pleats need more space than in a straight vehicle. The collector is mounted on the last roof.             |
| Last Stop, Southgate, Ramp 4      | Switch between 1+1, 2+1, 2+2, 2+3 and standing only                            | Each bank has its own count and free intervals. The seating mode sets row direction. Inspect the doorways on both sides of the apron bus.                            |
| Seafoam, Volna, Brickworks, Pixel | Change transoms, paint the pillars and swap seat construction                  | Post and pane boundaries change with the window pitch. A seal, an upper opening light and a curtain remain distinct optical targets.                                 |
| Taiga, Campfire, Orion            | Swap the forebody, seating and roof equipment independently                    | A high wheel casing displaces rows. A sufficiently long camper bay receives a berth or galley. Disabling the driver removes the driver port.                         |

## Control map

The names below match the workbench. Input lengths are nominal metres before scaling. Counts use integer ticks. Percentages act inside the resolved host interval. The linked declarations include labels, bounds, increments, defaults and the accepted tokens for every choice.

| Declaration                            | Groups                                                              | Fields | Main interaction                                                                                                                                                                      |
| -------------------------------------- | ------------------------------------------------------------------- | -----: | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Platform](platform.ts)                | Body envelope, Entrances, Axles and ride, Articulation              |     38 | Select one to three sections, one or two decks, body dimensions, one to nine target entrances on each served side and axle constraints. Zero bonnet projection gives forward control. |
| [Ends](ends/controls.ts)               | End profiles, Service signs, Nose & cooling, Lights & bumpers       |     44 | Set rake, bow, screen division, panel details, route and destination, cooling pattern and paired light housings separately.                                                           |
| [Flanks](sides/controls.ts)            | Side glazing, Boarding, Side paint & trim, Service bays             |     40 | Set pitch, opacity-independent blinds, portal motion, release windows, livery and luggage covers. Fold two or four leaves or telescope one, two or four sliders.                      |
| [Signs](information-controls.ts)       | Passenger information, Advertising                                  |     10 | Override the side route, select the boarding pictogram and stop indicator, then place a poster within the free header.                                                                |
| [Interior](interior/controls.ts)       | Passenger layout, Passenger seats, Saloon equipment, Driver station |     42 | Allocate the aisle before placing rows. Fit poles and luggage racks in the resulting runs. Seat pitch limits recline.                                                                 |
| [Fittings and finishes](parameters.ts) | Road equipment, Roof modules, Paint and glass, Passenger colours    |     41 | Change wheel and roof hardware, surface roughness, top coat, dust, wear and independent upholstery, rail and glazing colours.                                                         |

## Layout and fabrication

[Platform controls](platform.ts) describe editor targets including units and ranges. [Layout](layout.ts) works in metres, with +Y up, +Z forward and the road below the nose at the origin. Length and height are minimum stock. A projecting bonnet houses the front axle and both wheel openings. Axle spacing, section lengths, floor and sills expand when necessary for tyre, driver or glazing clearance. The wheelbase percentage distributes free length between the minimum axle pitch and the rear overhang target.

Each entrance is reserved in the complement of the wheel and driving envelopes before any mesh work. The requested count is per boarding side over the whole vehicle. A short bay can reduce the module to 680 mm. If space runs out the solver omits excess entrances. The second and third sections share the walking levels and meet at a common pivot. The inner fold clearance can increase the nominal joint span. Independent [layout tests](../../../tests/unit/bus-layout.test.ts) exercise these invariants with nominal and extreme configurations.

The design separates the [sides and access modules](sides/README.md), [front and rear caps](ends/README.md) and [passenger decks](interior/README.md). The inspector and the recipe decoder share the same [field constructors](fields.ts). These controls and layout are independent of the World planner and of the final rendering adapter.

[Parameters](parameters.ts) merges the grouped control definitions. Each range has an initial value, inclusive endpoints, quantum and display units. The decoder rejects off-grid values, unknown properties and foreign pins. [Materials](materials.ts) maps each role to its substrate and gallery finish. Packed sRGB values tint gloss, satin, metallic or matte paint without changing the substrate. Glazing opacity is the complement of semantic transmission. [Assembly](mesh.ts) collects named fabrication callbacks, proxy boxes and ports for the shared [panel writer](../fabrication/README.md). Double decks leave the final 1.65 m on the left clear of tyres and doors for a staircase.

## Mounting and articulation

[Running gear](running.ts) positions the [shared wheel lathe](../fabrication/wheels.ts) in the arch coordinate frame. The 25 mm outer inset and 25 mm twin spacer leave a central underframe tunnel. A liner behind each tyre blocks light from the opposite opening. Low floors use a dropped cross tube. Wheel-end hardware, studs, mud flaps and exhaust tips simplify before the wheel silhouette. [Joints](joints.ts) interpolate corresponding corners of successive section rings after yaw. Keep the midpoints and pin ports coincident when changing the pitch algorithm. Both decks can cross a joint. Fold owners disappear behind a continuous sleeve at distance.

[Roof plant](roof.ts) fits the equipment into the straight roof after subtracting the leading aerial bay, 170 mm end clearances and any side screens. HVAC and hatch counts are targets per section, reduced for a short roof. The rack, battery cassettes, photovoltaic cells, radome and trolley shoes have distinct construction records. Twin collector poles sit on the final section only. Their transverse splay is subtracted from plan reach in quadrature. This is a posed vehicle with no overhead wire simulation.

[Passenger information](information.ts) uses the [sign and poster fields](information-controls.ts) to place removable graphics between the lower window lintel and the next slab or roof. Route zero follows the end display. Changing a legend cannot move the doors. Side signs, stop indicators, accessible entry symbols and advertising panels all have their own hit ranges.

## Provider boundary

The [unscoped catalog](catalog.ts) registers one type `buses:Bus`, one design `buses:passenger-v1` and one operation `buses:passengerBus`. The [public link](index.ts) is available from `@scenurgy/vehicles-pack/buses`. The default assignment builds from an empty parameter object. No preset, setting, asset name or road scene is required. A host must authorize the catalog pin. This provider makes an object and supplies no traffic rules or World writes.

The [stateless builder](builder.ts) hashes the seed with the feature path for cosmetic variation. It stores the entire checked control assignment. Preparation takes no Babylon dependency and allocates no vertex buffers. During build it verifies the package, digest and reconstructed [part and port inventory](construction.ts) before executing exactly one level. Abort signals are checked around asynchronous work and at part boundaries. The SDK enforces 8,192 construction records and bounded reference work. Overly dense combinations can return `BudgetExceeded`, as can a small caller lease. The per-call meshes are transferable. No singleton retains an assembly.

A vehicle root owns independently yawed sections. Each section contains local panel, wheel, door, deck and equipment hierarchies. Each rendered range identifies its part through a named slot. The material table preserves transmissive panes and opaque curtains. Optical hits do not imply that an observer can read a sign or see an occluded seat. Collision uses conservative boxes on solid panels, floor pieces, seating and individual tyres, with separate paired pivot points and road supports. Entry, passenger seat, driver and aisle attachments retain their anchors at every level. Collision approximates the fixed pose. It supplies no swept door, step-climbing, suspension simulation or destructible joints.

Run `npm run test:builder -- --provider passenger-bus` to exercise the [registry fixtures](../../../tests/integration/assets/bus.test.ts) and [independent opening probes](../../../tests/integration/assets/bus-openings.test.ts). The common [test setup](../../../tests/integration/assets/bus-fixture.ts) loads the real catalog alongside an unrelated street setting. Tests compare signed pivots, tread tangency, actual index ownership, deterministic rebuilds, ray hits through both doors, tint, curtain occlusion, cancellation and invalid pins.

## What the camera sees

The [close views](details.jpg) show generated surfaces in the Scenurgy Babylon viewer. The first row compares the city, school and tour fronts. The second follows the view through tinted glass into the city aisle and the coach. The third shows the stair opening, upper deck and camper. The final row shows a turn, the stack of four sliding leaves and the twin roof pickups.

![Fronts, windows, passenger accommodation and equipment in the model viewer](details.jpg)

The review covered each of the 48 silhouettes from the front, rear, both sides, top and underside, with additional perspective and close-up passes. Early renders exposed daylight through opposing wheel arches and a shallow front panel. Inset dark liners, shaped front trim, projector pockets and bonnet details were checked again after the changes. The same views show that a camper can use a berth in place of passenger rows, and that deep tint and closed curtains hide actual seat geometry.

## Representation costs

Every level has its own extrusion, curve and omission rules. LOD0 retains individual fasteners, lenses, text strokes, pole hardware, straps, seat accessories, fan rotors and trim. LOD1 reduces tessellation and small hardware, retaining window apertures, pleats and a furnished cabin. LOD2 keeps the seat pans and backs, landings, stair treads, wheel silhouettes and the continuous connecting sleeve. Surviving physical contacts and ports keep their poses. Only surfaces emitted at the requested level can be picked. Material batches span section boundaries, with part ownership recovered from contiguous index ranges.

The following ranges use the [gallery assignments](presets.ts) at their own seeds. The table counts typed XYZ, normal and index buffers before GPU upload. Batches count the material streams submitted by this provider. Shadows, transparent passes, GPU allocation and renderer state can change the number and cost of actual draws.

| Detail |       Vertices |     Triangles |      Geometry bytes | Material batches | Named ranges |
| ------ | -------------: | ------------: | ------------------: | ---------------: | -----------: |
| LOD0   | 42,900–126,918 | 19,748–60,056 | 1,148,088–3,406,368 |            23–28 |    345–1,835 |
| LOD1   |  19,284–57,050 |  8,868–27,036 |   516,024–1,531,416 |            23–28 |    290–1,273 |
| LOD2   |   6,992–20,960 |   3,244–9,986 |     187,272–562,956 |            20–25 |      174–688 |

The gallery builds carry 265–1,530 logical parts, 349–1,855 surface slots and 23–270 collider boxes. One complete construction serializes to 137,710–802,059 UTF-8 bytes with compact JSON. Serializing the ordered array of per-batch surface lists separately costs 27,955–154,388 bytes at LOD0, 23,283–104,160 at LOD1 and 13,733–56,010 at LOD2. This is wire-size evidence only. Walking every triangle to recover its semantic owner would cost much more than retaining the runs.

For **Azure**, seed 2701, 24 passenger anchors, three entry points and 97 collision proxies survive every level. The three drawings contain 31,928, 14,416 and 5,162 triangles respectively. **Grand Parade** carries 92 passenger anchors over two connected decks. **Ramp 4** has eight doorways and a standing area with no seat anchors. Across the fleet the reduction from near to far ranges from 77.9% to 88.3% by triangle count.

The hard triangle ceilings are 240,000, 124,000 and 62,000 respectively. Index width changes at 65,536 vertices per finish. The two-pass writer first counts, then allocates only what fits the smaller of the caller's lease and the provider's limit. It refuses the assembly if the measured byte charge overflows. Each section is placed once per pass, and the cost grows with generated panels and triangle count. Most seat and stair planning time comes from sorting and testing intervals. See [interior allocation](interior/README.md) for the worst case.

[Camera comparison](levels.jpg) shows the same edited Crossrail from the real workbench worker. Read columns from left to right for near, medium and far geometry. Rows are perspective, front, back, right, left, roof and underside. The second hinge is at −24°. A local headless run used SwiftShader with gamepad polling disabled because the test host could not initialize a device monitor. The client, worker and rendering code were unchanged.

![Crossrail at all three levels in seven camera positions](levels.jpg)

## Reference studies and inspection

The initial city, school and touring vehicles use the three supplied reference photographs as proportional guides. These additional studies informed silhouette, equipment placement and cabin layout. All artwork on the vehicles is generated locally, including the 5 × 7 lettering. No external photograph, logo or downloaded vehicle model ships with the pack.

| Photographic study                                                                                                                                  | Feature checked in the renderer                                                                 |
| --------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| [Białystok municipal fleet](https://www.bialystok.pl/pl/wiadomosci/aktualnosci/nowe-autobusy-wyjada-na-ulice-bi.html)                               | Visible seating, contrasting rails, standing bays and the clearance around the flexible passage |
| [LAZ-695, 1956](https://commons.wikimedia.org/wiki/File:LAZ695_1956.jpg)                                                                            | Rounded side apertures, short divided panes and bright waist trim                               |
| [Skyliner coach](https://www.truck1-eg.com/buses/coaches/neoplan-skyliner-p06-euro-6e-v-i-p-exclusive-class-graddfargad-skinnkladsel-a6987210.html) | Vertical separation between glazing bands and seats set back from the outer skin                |
| [COBUS 3000 at Warsaw Chopin Airport](https://www.rynek-lotniczy.pl/wiadomosci/welcome-nowe-autobusy-cobus-3000-na-lotnisku-chopina-25039.html)     | Wide, shallow, low-floor body with large boarding openings                                      |
| [Chomutov and Jirkov trolleybuses](https://www.dpchj.cz/o-nas/aktuality-a-upozorneni/trolejbusy-slavi-30-let-provozu-281cs.html)                    | Paired bases, rearward pole reach, shoe spacing and room for roof hatches                       |

## Reproduction and boundaries

From the repository root after `npm ci`, use these checks.

- `npx vitest run tests/unit/bus-layout.test.ts tests/unit/bus-interior.test.ts` checks 160 platform and 128 interior assignments, seat contacts, landing cutouts and aisle geometry.
- `npm run test:builder -- --provider passenger-bus` selects eight public registry cases. The capacity case restores a three-section double deck at +38° and −38° into a fresh registry, checks its four gangways, twelve doors and two release windows, then rejects an intentionally overfull assignment. The [exit probes](../../../tests/integration/assets/bus-egress.test.ts) include opposing open doors, separation between stacked leaves and the difference between a pane hit and a release handle hit.
- `npx vitest run tests/integration/assets/bus-gallery.test.ts` runs [all 144 preset builds](../../../tests/integration/assets/bus-gallery.test.ts) and checks the near silhouettes without colour or transparency, range coverage, stable logical counts and shrinking buffers.
- `npm run test:browser -- bus.spec.ts` runs the [browser fixture](../../../tests/browser/bus.spec.ts). It selects Crossrail, removes and restores its trailing section, edits its second yaw from −25° to −24° and exports seven views at each detail level from the actual worker and viewer. Inspect the PNGs in the Playwright report.
- `npm run build`, `npm run lint` and `npm run test:docs` check the application, package boundaries and maintained links.

**What if the assignment changes?** A third section with two passenger decks reuses the same pivots, bridge plates and seating constraints. A driverless standing shuttle has neither a driver nor passenger seat ports. An upper exit on a single deck creates no fictitious glass or release. A nominal fourth section, a fractional door count or an unsupported key fails input validation. Very dense legal assignments may exceed the SDK budget, for example three long double decks with six fully equipped seats per row. An additional vehicle family can link under its own catalog pin without changing the bus solver.

The base assembly uses authored articulation angles. Models can move the installed boarding doors and roll the road wheels of each section without rebuilding. This is not articulated driving simulation, rear-view video, live overhead contact or an actor traversal test. Exit indicators, stop names and campaigns use finite choices. The emergency window is shown closed. The accessibility symbol never certifies a route. The visual review covers the inspected assignments and does not prove clearance for every possible combination or establish a mobile frame rate.

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Passenger bus · Azure · Low-floor city bus**

![Passenger bus, Azure · Low-floor city bus, rendered in the asset inspector](../previews/hd/passenger-bus.jpg)

### Rolling axles

Each `sectionN/drive/roll` mechanism spans one turn (0–360°) about the section’s installed transverse axle lines. Paired tyres, hubs, drums and brake discs move, not the liners, calipers or doors. [Vehicle drive](../fabrication/drive.ts) maps signed cumulative road travel in metres to all installed rolling channels after model scaling. [Assembly checks](../../../tests/integration/assets/heavy-wheelsets.test.ts) cover three non-collinear sections at all three LODs. The body and its joint angles are still authored, not simulated.

### Test drive

[Bus installation](drive.ts) uses the installed driver control wheel and
forward-facing seats from the actual section. Fill the lower deck first, then
the upper deck; a rear-facing or inward-facing seat is not a forward-facing
socket. Cabless and articulated versions retain Gallery controls but do not
pretend to be a single drivable rigid body. For driving, begin with doors shut.
A damaged swing or folding door yields about its jamb; a pocket slider can
dent without a fictional hinge. Wheel carriers, passenger seats and steering
equipment remain separate from exterior deformation. Empty-service handling
is estimated from floor area and deck count.
