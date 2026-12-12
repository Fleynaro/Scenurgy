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
