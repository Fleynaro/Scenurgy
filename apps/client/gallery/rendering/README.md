# Asset Browser rendering

The [gallery](../README.md) supplies isolated, right-handed metre geometry through the [asset SDK](../../../../packages/asset-sdk/gallery.ts). Catalog cards and the full model workbench share material colors and indexed model geometry. Only the full workbench applies the contextual stage. A renamed part or a new provider requires no projection-specific registration. The renderer owns presentation and never makes a World change. The [engine architecture](../../../../docs/IMPLEMENTATION_PLAN.md) defines that boundary.

## Workbench

[createViewer](index.ts) owns one Babylon engine, scene, orbit camera, lights and disposable model resources. The UI replaces geometry on this controller as inputs change. `setModel(model, true)` uses the resolved scene view. Neutral inspection fits the indexed bounds in perspective for static geometry or head-on along +Z for rigged models. A fitted scene reserves at least 12% of the stage height above and below the model, increasing to 18.5% on compact stages. Side, top and bottom presets frame the current visible selection orthographically. Left drag orbits. Ctrl + left drag zooms in when dragged up and out when dragged down; the wheel and pinch still zoom. Secondary drag or two-finger movement pans. Flight keeps its own camera navigation. Picking maps the native mesh-global face number to the [exact construction range](../semantic-parts.ts), not the draw group's name. [Selection](semantic-highlight.ts) borrows the existing GPU geometry and adds one tinted subdraw per coalesced selected index range. It does not repaint adjacent parts, cast a new shadow, duplicate buffers or participate in picks. The tint follows native rigid transforms, skeleton and shared morph buffers; clearing the selection releases the temporary overlay and its material without freeing source buffers. Isolation narrows the original submesh to the same ranges without changing index order. A named camera view frames the live selected geometry, not its coarse batch box. Picking uses visible model triangles rather than optical/physics queries: color maps and shader effects cannot create a new selectable part. Grid spacing adapts to scale, and the floor disappears when the camera passes below it.

The [lighting stage](stage.ts) supplies a directional shadow, a hemisphere fill and an edge light. The workbench uses the supplied roughness, metallic factor, opacity and linear vertex RGBA. Both the card and the workbench add the optional material emission times linear base color, so window and engine surfaces stay visible on the unlit side. The value is part of the workbench material cache key. It adds no per-window lights. A PNG capture waits for mesh and shadow shaders before reading the rendered canvas. Input and asynchronous shader setup wake the renderer; when camera inertia settles and playback and orbit are off it schedules no more animation frames. Closing the viewer detaches all input and resize observers and releases its WebGL context. Auto-orbit keeps producing frames until switched off or disposed.

The optional [panel patina](patina.ts) adds local wear to painted materials in the Babylon inspector. A dominant-axis projection follows the local mesh and a derivative fade softens detail at distance. Swatches opt in using a `weathering` factor from zero to one. Omitted factors do not load this shader into the material. The optional positive `weatheringScale` multiplies pattern frequency so a metre-wide equipment panel and capital ship plating can use the same shader. Its default of one preserves the original spacing. The material cache key includes strength and frequency. CPU cards retain base color, emission and geometry.

## Scene and sampling controls

Use **Scene** to compare the contextual presentation with the neutral inspection stage. **Views → Scene view** resets the contextual camera. The lighting rig, intensity, orbit, wireframe, selection and engineering elevations remain separate. Camera framing uses only indexed geometry, never the floor or sky. A manual camera overrides the measured framing. Orbit and room examples therefore do not need their own renderer classes.

The worker resolves each [optional GalleryStage](../../../../packages/asset-sdk/gallery.ts) with [stageFor](quality.ts). An admitted provider hint wins; otherwise the space projection, catalog category and tags select a reusable treatment. An ordinary unknown object stands on matte stock. A model supplying its own sky never receives a second one. The Models UI explicitly opts in with `setOptions({ …, context: true })` before the first `setModel`. Batch renderers must do likewise and apply the same resolver to the same model and card. Callers outside Models stay neutral by default; the Cosmos Player uses only its verified projection. No object ID or name selects a camera, material or lighting exception in this renderer.

| Treatment   | Default context                                      | Common adjustments                                                                                                   |
| ----------- | ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `deck`      | Panel receiver, broad studio reflections             | Use `floor: "matte"` for domestic objects, or `floor: "none"` and negative `elevation` to inspect overhead fixtures. |
| `landscape` | Day sky, earth receiver, elevated eye for flat plots | Use a separate floor stock for paved surfaces.                                                                       |
| `interior`  | Room illumination, no extra floor or sky             | Supply a measured eye/target, a sky behind windows and up to two finite practical lights.                            |
| `orbit`     | Dark fill, starfield, lit planetary limb             | Set `sky: "stars"` for stars alone or `sky: "none"` to retain the supplied background.                               |

A hint contains only data. The optional camera is `[eyeX, eyeY, eyeZ, targetX, targetY, targetZ, verticalFov]`, metres and radians. Without a camera, `elevation` in ±1.45 radians can override the first orbit pitch. Practical lamp coordinates are in the same local frame, range in metres, intensity in candela and colour packed as sRGB. Invalid coordinates, excess lights or an unsupported profile discard the hint, not the owner or its geometry. The worker and viewer both validate incoming data. The sky and receiver do not participate in selection, depth extents, collisions or ownership.

**Rendering quality** changes rasterization and material sampling in Models. Cards with an inspection map provider can also resample the source maps at the current geometry tier. This never changes the authored recipe or LOD. Cards with fixed maps keep their exact textures; scaling the framebuffer is not a replacement for sharper source data. The bounds below are maxima, not guaranteed framebuffer dimensions. Driver texture limits, physical pixel ratio and canvas size may reduce them.

| Preset             | DPR | Frame pixels | Texture anisotropy | Shadow edge | Incident-light probe |
| ------------------ | --: | -----------: | -----------------: | ----------: | -------------------- |
| Eco                |   1 |    1,048,576 |                 2× |         512 | Off                  |
| Standard (initial) | 1.7 |    2,359,296 |                 4× |       1,024 | If supported         |
| HD                 |   2 |    4,194,304 |                 8× |       2,048 | If supported         |
| Ultra HD           |   3 |    6,291,456 |                16× |       2,048 | If supported         |

Close Cosmos surface maps use 512 / 1024 / 2048 / 4096 pixels across respectively. A lower GPU texture limit selects the highest supported source tier; the toolbar reports the source edge actually loaded. Ultra's larger map limit is restricted to explicitly requested local inspection. World, composition, thumbnails and normal gallery packets retain their previous hard caps.

The [context host](context.ts) uses a maximum of one camera-relative sky box and one existing floor draw. At most four lights run simultaneously: a second practical replaces the edge light. Practicals use smooth range-limited inverse-square attenuation, not a shadow cubemap per lamp. Grounded subjects reuse a single shadow target, refreshed when illumination, geometry or pose changes. Ungrounded space projections retain only a 1 × 1 placeholder. The linear incident-radiance cube costs 32,760 uncompressed RGBA8 bytes with mips and the [optional orbital moisture field](stars.ts) costs 21,844. Neither is a coloured shadow on the subject. ACES applies to contextual PBR draws. This is an inspection stage, not full light transport or a baked World lightmap.

[Orbital material](stars.ts): the optional fourth argument to `stage.environment` is a read-only `OrbitLook` recipe. [The context lease](context.ts) consumes it only for the implicit orbit limb. Switching looks releases the old shell; using the same object retains it. Explicit stars-only, disabled skies, orthographic views and the inspection default do not acquire new effects. The custom shader uses two additional samples of the same 64² tile for relief, cloud drift and city, lava or shoreline accents. Optional rings are an analytic, depth-ordered annulus. There is no second mesh, map, redraw loop, baked key light or pack import. [Lifecycle tests](../../../../tests/integration/assets/star-wars-battle-catalog.test.ts) cover reuse, replacement and teardown.

Surface pigment comes from the provider, not a screen-space sharpening pass. Use seamless `repeatV: true` maps with meaningful physical UV pitch for broad surfaces. For example a 512² tile covering 6.4 m has 80 texels per metre in each axis, versus about 6.56 on the long axis if stretched over 78 m. Authored textures keep trilinear mips in every tier; legacy globe and label maps still clamp V. HD enables specular AA when supported, an additional filtered yarn band for weave, and optional [metric grain](microstructure.ts) for opaque non-emissive static tiled stock. The latter adds pigment and tangent-plane slope, not incident light. A low-density sign, face or bespoke motif still needs a better source; no sampling tier can reconstruct missing data.

For visual review, hold the model, pose, lens, resolution and light fixed. Compare near-normal and grazing views, then move the camera to catch shimmer. Call `viewer.reviewStats()` **after** a completed `draw()` to inspect actual profile, frame size, shadow edge, practicals, stage draws, model maps, mip bytes and the latest Babylon draw count. Byte totals exclude CPU buffers, driver alignment, render/depth targets, Babylon's shared BRDF table and multisampling. Draws are not frame time. A software Chromium screenshot is not a mobile GPU benchmark.

Run `npx vitest run tests/unit/gallery-quality.test.ts tests/unit/gallery-stars.test.ts` for [sampling, supported hints, measured framing and UV repeats](../../../../tests/unit/gallery-quality.test.ts) and [sky ownership](../../../../tests/unit/gallery-stars.test.ts). Run `npm run test:browser -- gallery-quality.spec.ts` for the [real Models controls and retained canvas](../../../../tests/browser/gallery-quality.spec.ts).

### Opt-in floor reflection

A static gallery model can flag up to eight opaque, horizontal, upward draws
with `planarReflection: { y, strength }`, all on one root-local plane and
with one strength. Keep each receiver skin in a separate draw; the validator
rejects walls, undersides, multiple elevations and conflicting reflectance.
A mounted room must transform its plane into the ship frame just as it
transforms its vertices. The [reflection lease](floor-reflection.ts) renders
actual resident geometry through one Babylon mirror camera, excluding all
receivers and presentation effects (selection, background, grid). Shared or
distinct PBR receiver finishes use the same target. Range, rig and space
projections keep their ordinary materials; there is no gameplay effect.

Standard uses one 256-pixel target; HD and Ultra use at most one 512-pixel target.
Eco, unsupported devices and non-perspective/underside/wireframe views do not
draw a reflection pass. Unlabelled models use none. The target is released
when its projection is replaced. Reflection is appearance only and doesn't
make a material or its construction interactive.

## Physical stock for built surfaces

Providers can put a small `stock` hint on a finish. It describes the exposed substance,
not a model ID or architectural style. Use `brick`, `ashlar`, `cast`, `panel` or `paving`
for sheets where the shader should synthesize courses and joints. On geometry with
modelled joints use continuous `clay`, `stone`, `concrete`, `enamel` or `ceramic` instead.
Other continuous options are `plaster`, `metal`, `glass`, `rubber`, `timber` (horizontal
grain), `upright` (vertical grain), `polymer` (moulded dielectric), `foam` (open-cell),
`asphalt`, `rolled-asphalt` (muted binder with small graded aggregate),
`gravel` and `marking`. Optional `stockStrength` (0..1, default 1)
scales pigment, roughness and relief amplitudes, not joint layout or grain pitch.
Zero skips the stock field; it never removes independent weathering or clear finish.
Give the stripe,
kerb and pavement their own finish; don't assign one material to the whole assembly.
An explicit map or detail wins over stock, and the field is disabled on unlit, skinned,
background and optical-shell geometry.

Asset Browser and Vector World use the same Babylon PBR material plugin. Stock
samples model-space metres, not stretched per-face 0..1 UVs. Neighbouring coplanar
patches sharing a local frame stay registered when instanced. Dominant-axis projection
is intended for architecture and fixtures, not seamless wrapping around curved assets.
No baked light, extra geometry buffers, model-specific GPU textures or extra passes.
Eco skips the field. Standard adds filtered pigment and roughness; HD adds fine relief
to the shading normal, and Ultra adds a finer close-range band. Small features fade
with projected footprint. These tiers alter sampling, not physical dimensions, collision,
part identity or LOD. Set `weathering` on the projected finish to modulate weathering.

### Window interiors on shells

When a facade omits its real rooms, an eligible glass range can identify its
outward final quad with `windowOpening`. All panes of a divided sash share a stable,
non-zero 24-bit key. The browser derives one four-float channel per vertex of the
affected glass batch: opening-relative UV, aspect and key. No texture or furniture
mesh is transported, placed in the scene, added to collisions or made pickable.
The original ranges and real alpha of adjoining untagged doors and guards survive.
Buildings opt out for detailed Near interiors, section views of those interiors,
destructible inspections and transparency below 0.5. With no derivative support
the original glass is used.

Eco and Standard use a closed, tinted pane with view-dependent sky reflection.
HD intersects rays with a virtual room in the pane's tangent frame, clipping the
furnishings to the first floor, ceiling, rear or side wall. Ultra adds a second
detail layer. A provider can place a shared `windowRoom` use hint on the same
surface range as `windowOpening`. Homes, offices, shops, service areas, hotels,
civic buildings, temples, stair landings, dining rooms and shop counters draw
from different room choices. Dining (9) and a street counter (10) are distinct
from a guest room (5) and a department-store display (3); an unspecified use
stays generic. The opening seed varies furniture, coverings
and occupancy consistently across a divided sash. Blinds are common in offices
and fabric is more common in homes. Curtains can be open, partly pulled across
or closed; no per-window textures or separate geometry are loaded. The stage
or Vector hour changes light. The reflection term uses stage sky colour, not a
screen-space image or traced reflection of surrounding buildings. This is a
street-facing illusion, not a navigable room or a general glass treatment.
Painted or emissive bands without glazing geometry cannot receive a window chart.
Run `npx playwright test tests/browser/window-rooms.spec.ts` to check the
shared Babylon material across all ten room uses, seeds and quality tiers.
The two isolated HD checks hold camera, lighting, seed and geometry fixed:
change only dining to a guest room or only a counter to a clothing display.

See [Interior Mapping, J. van Dongen (CGI 2008)](https://www.proun-game.com/Oogst3D/CODING/InteriorMapping/InteriorMapping.pdf)
for the ray/plane construction. The procedural stock and silhouettes here are
generated directly, not captured or baked from a model.

## Rigged draws

The optional [SDK rig](../../../../packages/asset-sdk/rig.ts) is realized by [RigPlayer](rig.ts) inside this scene. Each absolute bind centre becomes a parent-local translation. The resulting Babylon skeleton is shared by all weighted material splits. Unweighted draws stay static. The controller keeps one native animation group for the selected clip, releases it before selecting another and resets untracked joints to bind. It samples Babylon quaternion and translation tracks with a normalized playhead. A scene-owned animation clock would continue while the preview sleeps, so the viewer explicitly advances the group from visible frame intervals capped at 80 ms. A seek can inspect the exact last sample. Playing wraps to the beginning. Shadows refresh with pose changes. Clicking refreshes posed triangle positions and bounds only for picking, while GPU skinning handles ordinary draws. Bind bounds remain the sizing reference for overview cameras. Portrait uses the rig's declared detail sphere. When a focus joint is supplied, the camera follows the animated centre through its actual ancestor matrices. It keeps manual orbit, zoom and pan relative to that centre, including on a paused seek or an LOD change.

Expression edits sum the active sparse displacements from the original positions, multiply any paired corrective by its second coefficient, recompute right-handed normals and update only affected draws. This uses two reusable XYZ streams per morphable draw and imposes no vertex-attribute limit on simultaneous expression channels. Neutral restores any authored normals. The work scales with the affected draws and their active offsets only when coefficients change. Rebuilding captures clip ID, normalized phase, speed, play state and weights. A new scene-local skeleton receives the intersecting capabilities by ID, even across topology changes. New or missing channels default to zero. A missing clip returns to rest. No live World or worker object is retained.

The same skin accepts [motion program](../../../../packages/asset-sdk/motion.ts) samples. `RigPlayer.solve(frame)` validates a dense palette in joint order, suspends the clip and uploads local offsets from immutable rest matrices. Sparse facial weights replace the preceding expression. A caller must invalidate the stage after updating all participants. Calling `set({})` resumes Animate at its saved phase and expression. A frame never appends a World event.

Run `npx vitest run tests/unit/gallery-rig.test.ts` for the [Babylon NullEngine tests](../../../../tests/unit/gallery-rig.test.ts). An offset hinged plate checks 101 independent positions against trigonometry. A second mixed-weight split checks blending and a shared corrective. Further tests cover disjoint clips, reset, changed capabilities, malformed input and disposal. These CPU probes do not measure the device's WebGL throughput.

**Animate → Head direction** is shown only for rigs declaring a bounded
`attention` joint. Turn and pitch are local offsets over the current clip
sample or rest, independent of playback speed and expressions. Click either
degree reading to clear only that axis; **Reset pose** clears both and the
clip. An editor supplying a dense Motion pose takes absolute ownership until
Animate resumes. No mesh, worker rebuild or extra animation track is required.
See [scripted steering](../../../../packages/asset-runtime/README.md)
and [native tests](../../../../tests/unit/gallery-rig.test.ts).

## Catalog turntables

The [thumbnail projector](thumbnail.ts) runs in the gallery compute worker and needs no DOM, canvas or WebGL context. `createThumbnail(model)` prepares diffuse shading once and returns a frame function taking a rotation offset in radians and output width and height in pixels. Each result is an owned, unpremultiplied RGBA byte array. The worker handles sprite sheet encoding and cache policy.

The orthographic Y-axis orbit uses the swept bounds of referenced vertices so tall, offset and asymmetric models stay in frame. A depth buffer resolves opaque faces; translucent triangles blend far-to-near by centroid. The soft contact ellipse is a stage aid. The card presents the original colors and silhouettes, with approximate light and transparency. The native viewer adds specular materials and a full shadow pass. Intersecting translucent surfaces may show order artifacts in card images.

## Verification

Run `npx vitest run tests/unit/gallery-render.test.ts` to exercise [bounds, translation, wrapping, framing and vertex alpha/color](../../../../tests/unit/gallery-render.test.ts). The viewer exposes `canvas[data-ready="true"]` after current material and shadow variants have painted, for deterministic browser captures. Use the Gallery screen for native interaction, picking, lighting and underside inspection.

For current camera evidence, see the [Spindle dining chair](../../../../asset-packs/furniture/seating/spindle-chair/README.md) and [Branching tree](../../../../asset-packs/nature/builders/tree/growth/README.md) inspection guides.

[Clear finish](clear-finish.ts) adds an optional pair of analytic strip lights in reflected view space for polished materials. The shader adds linear radiance before tone mapping. It has no texture, geometry or extra draw pass. The cache key includes the finish strength. Cards and material slots keep the underlying finish and optical behaviour.

[Microstructure](microstructure.ts) is an optional GLSL extension on the existing
PBR draw. It adds filtered pigment and tangent-plane relief for four
[SDK finish choices](../../../../packages/asset-sdk/README.md#close-range-finishes).
The plugin class key separates programs even if a garment and its wearer have
identical swatches. A dedicated immutable attribute follows skinning and sparse
morphs and costs 12 GPU bytes per affected vertex for rest XYZ or 8 for fibre UV.
An optional fibre nap uses those same eight bytes for a metric chart.
The HD variant adds independently filtered guard and tip bands and tapered
strands. A derivative of the unfiltered height perturbs the PBR normal
before lighting; the shader never writes scene highlights into the pigment.
[Program tests](../../../../tests/unit/gallery-microstructure.test.ts) cover
the return to Standard and separate these effects from ordinary hair.
Mesh disposal releases the attribute. The CPU thumbnail retains the base pigment. Lower
character LODs omit this effect. The shader is an approximation of fine surface
variation and does not simulate subsurface transport or translucent fibres.

### Exposed laminate

Only a mesh requesting `detail.kind: "laminate"` uses the
[folded-stock shader](laminate.ts). The damage projection supplies a
three-component chart in original material pitches. A buckled matrix,
bounded strips in three independently oriented fields and broken strands
share that chart. There is no per-component atlas or projected lighting.
The material owner chooses pigment; the shader modulates it by a scalar.

The fragment program differentiates each height band **before** applying
its pixel-footprint filter. A reciprocal surface basis converts those
slopes to a world normal even under oblique lighting. HD adds small filings
to the same material pass; the tier never alters geometry or section
topology. This costs fragment arithmetic only on exposed stock. It is not
parallax, self-occlusion or silhouette displacement. See the
[lighting comparison](../../../../asset-packs/star-wars/spacecraft/ships/venator/README.md#solid-sections-in-models)
and [material program tests](../../../../tests/unit/gallery-microstructure.test.ts).

## Procedural preview layer

The [viewer](index.ts) accepts a complete score plus a small survey of absolute poses. [Framing](motion-bounds.ts) fits a single box around the joint centres relative to horizontal root travel. The aperture stays fixed while the camera and [shadow frustum](stage.ts) follow the actor over a stationary metric grid. For two or more actors the perspective azimuth maximizes horizontal separation over the survey, and the shadow frustum covers the whole group. A portrait tracks the provider's focus joint. During strong body tilts or turns away from the front, the camera also transports its up and forward axes through the focus joint’s ancestor matrices. The camera keeps manual orbit offsets relative to that frame. A survey chooses this mode once for the whole take so that passing an angle threshold during a seek cannot flip the view. Nearby object centres and partner stature contribute to the fit. The survey approximates clothing and nearby object clearance, so long scenery can extend past the edges. Orbit and zoom remain available.

[Props](props.ts) are scene-local kinematic proxies. Box and sphere sizes denote full XYZ extents. The cylinder axis and cup opening point along +Y. The cup handle extends toward −X. Torus normals point along +Z. Actors reuse the built character at its native scale with private morph streams and skeletons. The optional `participantTint` swatch substitutes the actor’s supplied color on partner materials only. Each actor frame specifies its local pose under a world transform. An absent prop frame hides that proxy immediately. Disposing the layer releases partner rigs, meshes, proxy materials and shadow casters and restores the prior clip. No contacts, support hints or partner poses are authoritative changes.

Run `npx vitest run tests/unit/gallery-rig.test.ts` to reproduce the independent skin, partner pose and framing probes.

[Joint isolation](isolation.ts) keeps triangles touched by a positive weight in the selected subtree. It changes the primary mesh index buffers at inspection time. The original worker arrays, morph normals, secondary meshes and rig palette remain complete. Clearing the mask or releasing the projection restores every original index. [Overlay controls](../motion/README.md#body-and-targets) use a separate CSS-pixel plane with the rendered view-projection matrix. The NullEngine suite covers isolated weighted seams, transported focus axes and 128 perspective and orthographic drag round trips.

[Motion bounds](motion-bounds.ts) measure nearby objects against the hip of their own performer, then transform them into the shared aperture. A brief light can be unlit throughout the fixed eleven-sample camera survey. Its frame still contributes within 1.1 body heights. Static scenery uses a shorter cutoff. [Camera regressions](../../../../tests/unit/gallery-rig.test.ts) include two dark accents with identical IDs under distinct actor transforms and a distant light. This is a bounded preview fit, not a swept visibility proof.

## Optical shells

A convex preview layer may opt into `GalleryMesh.scatteringShell`. It supplies a
relative thickness `(outer - inner) / outer` and a normalized optical density, not
an emitting material or a physical volume. The [PBR plugin](scattering-shell.ts)
uses the actual key source direction and intensity and either the perspective
eye ray or the parallel camera direction. It shades only the front intersection,
keeps depth testing but disables depth writes, and blends after concentric
transparent layers. There is no extra render pass, ray march or screen-space blur.
`frontFacesOnly` separately opts coverage sheets out of reverse-face lighting.
Ordinary open geometry remains two-sided, including thin rings.

The [profile](scattering-profile.ts) uses the spherical impact parameter to
join a bounded grazing secant to a 2.55-scale-height exponential envelope.
The final 35% tapers smoothly to zero at the mesh boundary. A softened day/night
transition avoids a uniform luminous outline. This approximates single scattering
and local curvature, not wavelength-resolved transfer, eclipse shadows or
multiple scattering. Cards evaluate the same opacity against their own fixed
key and use simpler diffuse colours. Neither modifier asserts optical coverage
to World simulation or changes physical collision, persistence or lighting.

Run `node_modules/.bin/vitest run tests/unit/gallery-scattering.test.ts` for
the optical law, admission, front/back comparison, rendered card sectors, all
three Earth levels and Babylon NullEngine program and live light checks. A
NullEngine check verifies generated code and render states, not a real GPU.

### Optional landscape cycle and aperture mask

A landscape can set `atmosphere: {phase, visibility}`: phase 0 is day, 0.5 sunset, 1 night.
Visibility is the distance in metres at which exponential-squared fog transmits 1/e of the subject.
The [cycle](sky-cycle.ts) changes live illumination and the shared analytic sky; no time passes
automatically. Disable context for the neutral workbench. Other profiles retain the original rig.
On opaque `surfaceMap` stock, `emissionMask: true` interprets A8 as a linear multiplier of
self-light (not opacity). The [PBR plug-in](clear-finish.ts) uses the existing filtered albedo
sample. No extra texture or blended sheet is required. Surrounding stock still responds to light.

## Moving water

Providers opt into [GalleryWater](../../../../packages/asset-sdk/gallery-water.ts) with exact local surface IDs. Still pools use ambient waves, currents advect the waves, and a radial spray additionally provides nozzle addresses, radius, receiving height and a travel time from its solved arc. Never infer flow from a tint, glass, water-related prop name or unused plumbing. Only an installed, controllable feed gets a timed live control. Its state belongs to the instance player; phase and spray transit are transient display state.

[WaterBank](water.ts) samples the player only on command revisions. A fixed-size history delays changes from outlet to impact, including the tail after shutoff. [WaterSurface](water-surface.ts) modulates existing PBR normals and opacity before lighting. Ring splash work is constant per pixel, not per jet. No per-frame mesh rebuild, texture upload, timer per outlet, hydraulic simulation or changes to World. The Models viewer throttles water-only draws to 30 Hz (15 in Eco), suspends hidden tabs and stops when the last pumped stream drains. HD and Ultra add short waves. Camera and controller input bypass the water-only throttle. See [binding and timing regressions](../../../../tests/integration/assets/moving-water.test.ts).
