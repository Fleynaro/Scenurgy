# Aircraft

[Vehicles](../README.md) · [Builder requirements](../AGENTS.md) · [SDK](../../../packages/asset-sdk/README.md)

The worker builds one editable civil airframe in right-handed metres. The origin lies on the ground below mid-length. Positive X runs across the span, positive Y points up and positive Z points through the nose. Wing stations measure unsigned distance from the centreline. Body stations increase aft. No gallery name is part of either coordinate system.

## Patch fabrication

[Patch writer](patches.ts) · [Substrates](surface.ts) · [Field constructors](fields.ts)

A fabrication callback receives an absolute component frame and emits only the requested tessellation. The first pass counts indices and vertices by finish, with no smooth patch sampling. The second emits indexed shared grids for continuous surfaces and independent corners for flat sheets. At a material boundary the same positions can be sampled by both patches. Deliberate creases need separate patches. Every emitted index belongs to a range addressed by stable part and finish. Mirrored patches keep their outward normals. An invalid zero-area triangle aborts fabrication with its owner path.

The memory lease covers three position and three normal floats per vertex plus 16-bit or 32-bit indices per finish. Repeated windows and blades extend the range list without multiplying draws. Verify reflected winding, deterministic sizing, cancellation and allocation rejection with `npx vitest run tests/unit/aircraft-patches.test.ts`. This kernel alone installs no catalog or preview.

## Drawing and material contracts

[Parameters](parameters.ts) assemble [body](fuselage/README.md), [lifting surface](foils/README.md), [power](power/README.md), gear and coating controls. Ratios are percentages unless marked otherwise. All angles use degrees. The schema carries the exact defaults, closed intervals, increments and conditional editor visibility. Hidden controls retain their last values. The codec fills missing fields, rejects unknown or off-step inputs and keeps explicit zero and false. Nominal equipment dimensions are fit requests. The [layout](layout.ts) reserves clearance for installed drives and the entire undercarriage before individual parts are drawn.

[Assembly](mesh.ts) converts the dimensions into persistent part addresses and local mechanical axes. [PBR finishes](materials.ts) distinguish physical substrates, tint and response. The editor interpolates three intermediate sRGB bands between the shell and accent. Dirt and wear reduce gloss independently, and fuselage metal, cloth and composite families keep the same stable detail identities. This is colour and local weathering data for the existing viewer. No external textures or downloaded aircraft meshes are needed.

## Ground contact

[Landing equipment](gear.ts) fits paired or single steering wheels, staggered belly mounts, one to four axles per main truck, tubular skids or tapered pontoons. Tyre spin uses the axle frame. A fully retracted truck leaves only its selected bay covers. During partial travel the oleo and track shorten towards the mounting point. The interpolation is an authored pose, without a linkage or load simulation. Only extended hardware receives a ground port. A float support denotes a static display plane, with no buoyancy model.

The [contact test](../../../tests/unit/aircraft-gear.test.ts) reads indexed vertices independently at all levels, including a 26-wheel transport, a boat and a skid pair. The inspection uses a four-leg twin-axle main set with two steering tyres, a high-wing floatplane and a skid conversion. Review both sides, the front, back, underside and an axle close-up at each level. The close-up targets (−3, 1, −2) m at radius 11 m with azimuth 3.85, elevation 0.09 and FOV 0.45 radians. Multiple bays split the available keel width to prevent coincident doors. Run `npx vitest run tests/unit/aircraft-gear.test.ts`.

## Provider and review boundary

[Public entry](index.ts) · [Catalog](catalog.ts) · [Provider](builder.ts) · [Construction](construction.ts) · [Registry tests](../../../tests/integration/assets/aircraft.test.ts)

A worker links the installed digest of `aircraft:civilAircraft` and receives a sparse assignment for `aircraft:Aircraft`. The `aircraft:airframe-v1` recipe pins every field, the cosmetic draw, exact catalog and dependency fingerprint. No car or freight recipe changes. The provider prepares the section plan, declares components and seals the data. The build stage validates the signature and reconstructs the hierarchy before issuing one bounded render job. Abort signals fence hashing and individual drawing callbacks. Existing registry and SDK observation spans own request and measured geometry diagnostics.

Part frames are parallel to the body, translated relative to their semantic parent. A mechanical port's local +Z follows its shaft, slide, outward entry or support axis. All LODs share collider proxies, floor and ground support semantics, entry points and mechanical ports. The boxes approximate solid hardware for a kinematic exhibit. They cannot replace optical triangles or certify cabin traversal. No fracture, aerodynamic model, live aircraft controller or applied light beam is promised.

**What if?** A two-fin rear-engine corporate jet and a float-equipped electric biplane use the same occurrence addressing, fitted surfaces and sealed renderer. The typed inputs also admit a rotor-only aircraft with no forward engine. A twin-boom anchor without its wing is rejected. A compatible new aircraft implementation installs another pin through the existing pack family list. There are no preset recognizers, global solver rules or player scene shortcuts here. Coverage concerns a worker-local asset operation. It does not close the separate P20 scene planning or mobile release gates.

Run `npx vitest run tests/unit/aircraft-*.test.ts tests/integration/assets/aircraft.test.ts`. The registry cases recover a detached build, reject an inconsistent re-seal, inspect bounds and attachments, and cast rays at actual parts through each level. Worker leases admit up to 250,000 / 125,000 / 55,000 triangles respectively with at most 16 MiB per build and the SDK's independent recipe/record caps. Combining several maximal arrays can exhaust a lease. The provider reports that condition without changing the requested count.

## Model browser

Open **Vehicles → Civil aircraft** at `/models.html?model=vehicles%2Fcivil-aircraft`. The [editor](gallery.ts) exposes 260 fabrication controls under 19 headings, followed by registration seed and geometry detail. Each of the [48 editable starting points](presets.ts) stores a complete assignment. Switching from a drone to a passenger jet restores even the controls hidden by the drone. Family selects the rotor topology where applicable. A change of family leaves independent shell, wing, cabin and power pins in the user's hands. Choose a preset to change the entire arrangement.

[Preview sheet](thumbnails.jpg) · [Gallery matrix](../../../tests/integration/assets/aircraft-gallery.test.ts) · [Fixture catalog](../../../tools/provider-fixtures/README.md)

The near-level atlas was captured with the production gallery adapter, Scenurgy viewer, studio intensity 0.86, no grid and fixed oblique camera at azimuth 2.57, elevation 0.34 and FOV 0.40 radians. Fit each model to 90% of the frame using its projected vertices. Reduce the 600 × 360 captures and the 750 × 430 detail reshoots to 300 × 180 and arrange six across in preset order. Review the first and last cards after changing their order. In addition to the rendered cards, the gallery test rejects duplicate 192 × 112 opaque silhouettes after excluding the shadow. This catches recolours even when their PBR materials differ. It also exercises a float-equipped electric triplane and an independently configured tilt freighter at all three levels.

Run `npm run test:builder -- --provider civil-aircraft` and `npx vitest run tests/integration/assets/aircraft-gallery.test.ts`. Setting `SCENURGY_GALLERY_METRICS=1` prints the observed buffer, triangle, vertex and ownership ranges.

## Reproducing the inspection

The [desktop workbench test](../../../tests/browser/aircraft.spec.ts) exercises both browser delivery profiles. Run `npm run test:browser -- aircraft.spec.ts`. Select the last preview and return to Meridian. Enable manual regeneration, set the V-tail angle to 51°, hide and restore it, choose a T-tail, add canards with 6° incidence and lower the flaps by 30°. The [inspection sheet](levels.jpg) shows near, medium and far geometry in rows. Columns show perspective, left, right, front, back, top and bottom. The actual worker updates the mesh before each export. Inspect the profile of the forward canards, rear hinge, underwing pods, inlet silhouette, cover doors and glazing belt. On the validation host, Chromium ran with software graphics and an empty gamepad interface because native device discovery was unavailable. The 21 corresponding development and production PNG pairs matched byte for byte.

The [detail studies](details.jpg) show the flight deck glazing, inlet, spar joint and passenger aisle on Meridian, then the rear mount and stairs on Vela, a high-wing Skerry turboprop and Larch rotor head, a combi loading door and a mid-wing conversion of Meridian. The [cabin guide](fuselage/README.md) describes the door and pressure-shell corrections. The [wing guide](foils/README.md) describes the root seating grid. A nacelle close-up on Meridian looks at (−6.12, 1.55, 4.9) m from 10 m with azimuth 1.99, elevation 0.09 and FOV 0.43 radians. For the last view select a rectangular wing at zero root height, incidence, twist, sweep and dihedral, with 20 rows, 22 windows and one partition. Target (−2.2, 3.98, 1.9) m at 17 m, azimuth 3.05, elevation 0.35, FOV 0.53. The independent optical tests verify visibility and clearances at the actual rendered surfaces.
