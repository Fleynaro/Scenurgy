# Aircraft

[Vehicles](../README.md) · [Builder requirements](../AGENTS.md) · [SDK](../../../packages/asset-sdk/README.md)

The worker builds one editable civil airframe in right-handed metres. The origin lies on the ground below mid-length. Positive X runs across the span, positive Y points up and positive Z points through the nose. Wing stations measure unsigned distance from the centreline. Body stations increase aft. No gallery name is part of either coordinate system.

## Patch fabrication

[Patch writer](patches.ts) · [Substrates](surface.ts) · [Field constructors](fields.ts)

A fabrication callback receives an absolute component frame and emits only the requested tessellation. The first pass counts indices and vertices by finish, with no smooth patch sampling. The second emits indexed shared grids for continuous surfaces and independent corners for flat sheets. At a material boundary the same positions can be sampled by both patches. Deliberate creases need separate patches. Every emitted index belongs to a range addressed by stable part and finish. Mirrored patches keep their outward normals. An invalid zero-area triangle aborts fabrication with its owner path.

The memory lease covers three position and three normal floats per vertex plus 16-bit or 32-bit indices per finish. Repeated windows and blades extend the range list without multiplying draws. Verify reflected winding, deterministic sizing, cancellation and allocation rejection with `npx vitest run tests/unit/aircraft-patches.test.ts`. This kernel alone installs no catalog or preview.

## Drawing and material contracts

[Parameter definitions](parameters.ts) and the [field reference](PARAMETERS.md) describe [body](fuselage/README.md), [lifting surface](foils/README.md), [power](power/README.md), gear and coating controls. Ratios are percentages unless marked otherwise. All angles use degrees. The schema carries the exact defaults, closed intervals, increments and conditional editor visibility. Hidden controls retain their last values. The codec fills missing fields, rejects unknown or off-step inputs and keeps explicit zero and false. Nominal equipment dimensions are fit requests. The [layout](layout.ts) reserves clearance for installed drives and the entire undercarriage before individual parts are drawn.

[Assembly](mesh.ts) converts the dimensions into persistent part addresses and local mechanical axes. [PBR finishes](materials.ts) distinguish physical substrates, tint and response. The editor interpolates three intermediate sRGB bands between the shell and accent. Dirt and wear reduce gloss independently, and fuselage metal, cloth and composite families keep the same stable detail identities. This is colour and local weathering data for the existing viewer. No external textures or downloaded aircraft meshes are needed.

## Installed bearings

[Models controls](bearings.ts) expose a full 0°–360° phase for each fitted civil fan, propeller set, helicopter main shaft and tail rotor. Paired contra drives turn in opposite directions. The already authored blade angle is zero; no nacelle, duct, mast or tail housing follows it. A host can also send accumulated ground travel through [compileVehicleDrive](../fabrication/drive.ts). The enabled nose or tail group and the main group use their own rolling radii, only on fully extended wheels with support ports. Spats, doors, skids and floats remain fixed. These are visual poses, not flight dynamics or undercarriage deployment. Pod-lift families and designs without a cockpit are outside this overlay. [Integration checks](../../../tests/integration/assets/civil-bearings.test.ts).

## Ground contact

[Landing equipment](gear.ts) fits paired or single steering wheels, staggered belly mounts, one to four axles per main truck, tubular skids or tapered pontoons. Tyre spin uses the axle frame. A fully retracted truck leaves only its selected bay covers. During partial travel the oleo and track shorten towards the mounting point. The interpolation is an authored pose, without a linkage or load simulation. Only extended hardware receives a ground port. A float support denotes a static display plane, with no buoyancy model.

The [contact test](../../../tests/unit/aircraft-gear.test.ts) reads indexed vertices independently at all levels, including a 26-wheel transport, a boat and a skid pair. The inspection uses a four-leg twin-axle main set with two steering tyres, a high-wing floatplane and a skid conversion. Review both sides, the front, back, underside and an axle close-up at each level. The close-up targets (−3, 1, −2) m at radius 11 m with azimuth 3.85, elevation 0.09 and FOV 0.45 radians. Multiple bays split the available keel width to prevent coincident doors. Run `npx vitest run tests/unit/aircraft-gear.test.ts`.

## Provider and review boundary

[Public entry](index.ts) · [Catalog](catalog.ts) · [Provider](builder.ts) · [Construction](construction.ts) · [Registry tests](../../../tests/integration/assets/aircraft.test.ts)

A worker links the installed digest of `aircraft:civilAircraft` and receives a sparse assignment for `aircraft:Aircraft`. The `aircraft:airframe-v1` recipe pins every field, the cosmetic draw, exact catalog and dependency fingerprint. No car or freight recipe changes. The provider prepares the section plan, declares components and seals the data. The build stage validates the signature and reconstructs the hierarchy before issuing one bounded render job. Abort signals fence hashing and individual drawing callbacks. Existing registry and SDK observation spans own request and measured geometry diagnostics.

Part frames are parallel to the body, translated relative to their semantic parent. A mechanical port's local +Z follows its shaft, slide, outward entry or support axis. All LODs share collider proxies, floor and ground support semantics, entry points and mechanical ports. The boxes approximate solid hardware for a kinematic exhibit. They cannot replace optical triangles or certify cabin traversal. No fracture, aerodynamic model, live aircraft controller or applied light beam is promised.

**What if?** A two-fin rear-engine corporate jet and a float-equipped electric biplane use the same occurrence addressing, fitted surfaces and sealed renderer. The typed inputs also admit a rotor-only aircraft with no forward engine. A twin-boom anchor without its wing is rejected. A compatible new aircraft implementation installs another pin through the existing pack family list. There are no preset recognizers, global solver rules or player scene shortcuts here. Coverage concerns a worker-local asset operation. It does not establish mobile readiness.

Run `npx vitest run tests/unit/aircraft-*.test.ts tests/integration/assets/aircraft.test.ts`. The registry cases recover a detached build, reject an inconsistent re-seal, inspect bounds and attachments, and cast rays at actual parts through each level. Worker leases admit up to 250,000 / 125,000 / 55,000 triangles respectively with at most 16 MiB per build and the SDK's independent recipe/record caps. Combining several maximal arrays can exhaust a lease. The provider reports that condition without changing the requested count.

## Model browser

Open **Vehicles → Civil aircraft** at `/models.html?model=vehicles%2Fcivil-aircraft`. The [editor](gallery.ts) exposes 260 fabrication controls under 19 headings, followed by registration seed and geometry detail. Each of the [48 editable starting points](presets.ts) stores a complete assignment. Switching from a drone to a passenger jet restores even the controls hidden by the drone. Family selects the rotor topology where applicable. A change of family leaves independent shell, wing, cabin and power pins in the user's hands. Choose a preset to change the entire arrangement.

[Preview sheet](thumbnails.jpg) · [Gallery matrix](../../../tests/integration/assets/aircraft-gallery.test.ts) · [Fixture catalog](../../../tools/provider-fixtures/README.md)

The near-level atlas was captured with the production gallery adapter, Scenurgy viewer, studio intensity 0.86, no grid and fixed oblique camera at azimuth 2.57, elevation 0.34 and FOV 0.40 radians. Fit each model to 90% of the frame using its projected vertices. Reduce the 600 × 360 captures and the 750 × 430 detail reshoots to 300 × 180 and arrange six across in preset order. Review the first and last cards after changing their order. In addition to the rendered cards, the gallery test rejects duplicate 192 × 112 opaque silhouettes after excluding the shadow. This catches recolours even when their PBR materials differ. It also exercises a float-equipped electric triplane and an independently configured tilt freighter at all three levels.

Run `npm run test:builder -- --provider civil-aircraft` and `npx vitest run tests/integration/assets/aircraft-gallery.test.ts`. Setting `SCENURGY_GALLERY_METRICS=1` prints the observed buffer, triangle, vertex and ownership ranges.

## Reproducing the inspection

The [desktop workbench test](../../../tests/browser/aircraft.spec.ts) exercises both browser delivery profiles. Run `npm run test:browser -- aircraft.spec.ts`. Select the last preview and return to Meridian. Enable manual regeneration, set the V-tail angle to 51°, hide and restore it, choose a T-tail, add canards with 6° incidence and lower the flaps by 30°. The [inspection sheet](levels.jpg) shows near, medium and far geometry in rows. Columns show perspective, left, right, front, back, top and bottom. The actual worker updates the mesh before each export. Inspect the profile of the forward canards, rear hinge, underwing pods, inlet silhouette, cover doors and glazing belt. On the validation host, Chromium ran with software graphics and an empty gamepad interface because native device discovery was unavailable. The 21 corresponding development and production PNG pairs matched byte for byte.

The [detail studies](details.jpg) show the flight deck glazing, inlet, spar joint and passenger aisle on Meridian, then the rear mount and stairs on Vela, a high-wing Skerry turboprop and Larch rotor head, a combi loading door and a mid-wing conversion of Meridian. The [cabin guide](fuselage/README.md) describes the door and pressure-shell corrections. The [wing guide](foils/README.md) describes the root seating grid. A nacelle close-up on Meridian looks at (−6.12, 1.55, 4.9) m from 10 m with azimuth 1.99, elevation 0.09 and FOV 0.43 radians. For the last view select a rectangular wing at zero root height, incidence, twist, sweep and dihedral, with 20 rows, 22 windows and one partition. Target (−2.2, 3.98, 1.9) m at 17 m, azimuth 3.05, elevation 0.35, FOV 0.53. The independent optical tests verify visibility and clearances at the actual rendered surfaces.

## Measurements and review set

[Field reference](PARAMETERS.md) · [Preview gallery](thumbnails.jpg) · [Close views](details.jpg) · [Three levels](levels.jpg)

The six orthographic columns run left, right, front, back, top and bottom. Row numbers follow the preview sheet, starting at one. Open [01–12](views-01.jpg), [13–24](views-13.jpg), [25–36](views-25.jpg) or [37–48](views-37.jpg). The final pass uses the registered gallery adapter and the Babylon viewer at 324 × 200, near detail, studio intensity 0.86, grid and shadow maps disabled. All 288 views were captured independently. Large wings can make the body look small in the end views. Use the close studies for joints and inlet work.

| Representation | Triangles | Vertices | Transferable bytes | Material draws | Visible part owners |
| --- | ---: | ---: | ---: | ---: | ---: |
| LOD0 near | 12,168–154,470 | 19,884–275,086 | 550,224–7,932,084 | 9–23 | 38–1,276 |
| LOD1 medium | 4,584–42,320 | 8,780–70,086 | 238,224–1,935,984 | 8–23 | 34–1,145 |
| LOD2 far | 2,036–13,492 | 3,532–25,578 | 96,984–694,824 | 8–18 | 34–553 |

These are extrema over the 48 shipped assignments. Each row counts the requested geometry only. A draw denotes one indexed finish batch before any additional renderer passes. The byte count includes each distinct transferred geometry buffer once. It excludes the recipe, worker heap, uploaded GPU copies, shading, shadow passes and frame time. Construction spans 39 to 1,311 parts in this set. The inventory and ports survive changes of representation even where an omitted triangle no longer has a visible hit. Every individual model reduced its vertex count, triangle count and buffer footprint on both transitions.

A separate near test enabled 900 seats and 320 panes on the standard transport. It produced 166,474 triangles and 8,046,156 buffer bytes. A deliberately crowded combination added three wing tiers, twin booms, eight engines with 36 fan blades, twelve ducted lift units with ten blades each and three pairs of four-axle main trucks. The 2,793-part construction measured 249,716 / 94,384 / 33,368 triangles at the three levels. This leaves very little headroom at near distance. Use the measured budget outcome for arbitrary mixes. Passing this sample says nothing about the physical plausibility of packing its passenger load into its cabin.

## Reference studies

The supplied narrow-body underside, high-wing twin and business jet with stairs guided the underside profile, nacelle stance, flight deck and entrance proportions. The following additional photographs informed separate shape studies. The generator ships original parametric geometry, numbers, paint schemes and fictional names. No reference photograph is bundled into the materials.

| Study | Features compared |
| --- | --- |
| [Airbus family](https://airbus-h.assetsadobe2.com/is/image/content/dam/channel-specific/website-/homepage/web-homepage-Airbus-Family-formation-flight.jpg?fit=fit%2C1&wid=1196) | Relative fuselage lengths, window cadence and double-deck proportions |
| [Regional turboprop](https://www.spsshownews.com/wings-india-2026/story/?id=4) | High spar, undercarriage height and T-tail |
| [G700](https://aib-el.com.br/gulfstream-g700-e-certificado-pela-faa-em-30-03-24/) | Long windscreen transition and rear nacelle positioning |
| [Beluga XL](https://www.planespotters.net/photo/1414900/f-gxlj-airbus-transport-international-airbus-a330-743l-beluga-xl) | Deep freight shoulder above the crew station |
| [747 freighter](https://x.com/SAFRAN/status/2020905921631633661) | Relative cargo floor height and forward handling clearance |
| [Bush aircraft](https://hangar.flights/airplanes/best-bush-planes-of-all-times/) | Tyre scale, braces and float lengths |
| [Catalina](https://aeroxplorer.com/viewphoto.php?id=46758) | High-wing clearance over the boat hull |
| [WACO biplane](https://avgeekery.com/the-waco-ymf-5-biplane-a-unique-flying-experience-in-florida/) | Interplane stagger, open cockpit and wheel stance |
| [DG-1001](https://seven-alpha.com/2011/06/usafa.html) | Canopy length and long, thin outer panels |
| [H160](https://50skyshades.com/news/manufacturer/second-h160-helicopter-to-fly-shortly) | Fenestron housing, raised tail and cabin shoulders |
| [AW609](https://www.leonardo.com/it/press-release-detail/-/detail/19-10-2022-aw609-tiltrotor-programme-sets-major-milestone-with-first-production-aircraft-s-maiden-flight) | Wing-end power units and rotor axes |
| [Joby](https://www.sfchronicle.com/sf/article/flying-car-joby-22073138.php) | Distributed propulsion, arm spacing and cabin proportions |
| [Zeppelin](https://www.tripadvisor.co.uk/Attraction_Review-g198398-d2296101-Reviews-Deutsche_Zeppelin_Reederei-Friedrichshafen_Baden_Wurttemberg.html) | Gondola proportions and the long envelope axis |

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Civil aircraft · Meridian · 180**

![Civil aircraft, Meridian · 180, rendered in the asset inspector](../previews/hd/civil-aircraft.jpg)
