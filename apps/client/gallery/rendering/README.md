# Asset Browser rendering

The [gallery](../README.md) supplies isolated, right-handed metre geometry through the [asset SDK](../../../../packages/asset-sdk/gallery.ts). Catalog cards and the full model workbench share the initial azimuth, elevation, material colors and indexed model geometry. A renamed part or a new provider requires no projection-specific registration. The renderer owns presentation and never makes a World change. The [engine architecture](../../../../docs/IMPLEMENTATION_PLAN.md) defines that boundary.

## Workbench

[createViewer](index.ts) owns one Babylon engine, scene, orbit camera, lights and disposable model resources. The UI replaces geometry on this controller as inputs change. `setModel(model, true)` fits the indexed bounds in perspective for static geometry or head-on along +Z for rigged models. The initial fit reserves 17% of the stage height above and below the model for controls, increasing to 20.5% for compact stages. Side, top and bottom presets frame the current visible selection orthographically. Drag orbits, the wheel and pinch zoom, and secondary drag or two-finger movement pans. Picking resolves a native mesh intersection to its original draw index. Selection and isolation use the part ID across material splits. Grid spacing adapts to scale, and the floor disappears when the camera passes below it.

The [lighting stage](stage.ts) supplies a directional shadow, a hemisphere fill and an edge light. The workbench uses the supplied roughness, metallic factor, opacity and linear vertex RGBA. Both the card and the workbench add the optional material emission times linear base color, so window and engine surfaces stay visible on the unlit side. The value is part of the workbench material cache key. It adds no per-window lights. A PNG capture waits for mesh and shadow shaders before reading the rendered canvas. Input and asynchronous shader setup wake the renderer; when camera inertia settles and playback and orbit are off it schedules no more animation frames. Closing the viewer detaches all input and resize observers and releases its WebGL context. Auto-orbit keeps producing frames until switched off or disposed.

The optional [panel patina](patina.ts) adds local wear to painted materials in the Babylon inspector. A dominant-axis projection follows the local mesh and a derivative fade softens detail at distance. Swatches opt in using a `weathering` factor from zero to one. Omitted factors do not load this shader into the material. The optional positive `weatheringScale` multiplies pattern frequency so a metre-wide equipment panel and capital ship plating can use the same shader. Its default of one preserves the original spacing. The material cache key includes strength and frequency. CPU cards retain base color, emission and geometry.

## Rigged draws

The optional [SDK rig](../../../../packages/asset-sdk/rig.ts) is realized by [RigPlayer](rig.ts) inside this scene. Each absolute bind centre becomes a parent-local translation. The resulting Babylon skeleton is shared by all weighted material splits. Unweighted draws stay static. The controller keeps one native animation group for the selected clip, releases it before selecting another and resets untracked joints to bind. It samples Babylon quaternion and translation tracks with a normalized playhead. A scene-owned animation clock would continue while the preview sleeps, so the viewer explicitly advances the group from visible frame intervals capped at 80 ms. A seek can inspect the exact last sample. Playing wraps to the beginning. Shadows refresh with pose changes. Clicking refreshes posed triangle positions and bounds only for picking, while GPU skinning handles ordinary draws. Bind bounds remain the sizing reference for overview cameras. Portrait uses the rig's declared detail sphere. When a focus joint is supplied, the camera follows the animated centre through its actual ancestor matrices. It keeps manual orbit, zoom and pan relative to that centre, including on a paused seek or an LOD change.

Expression edits sum the active sparse displacements from the original positions, multiply any paired corrective by its second coefficient, recompute right-handed normals and update only affected draws. This uses two reusable XYZ streams per morphable draw and imposes no vertex-attribute limit on simultaneous expression channels. Neutral restores any authored normals. The work scales with the affected draws and their active offsets only when coefficients change. Rebuilding captures clip ID, normalized phase, speed, play state and weights. A new scene-local skeleton receives the intersecting capabilities by ID, even across topology changes. New or missing channels default to zero. A missing clip returns to rest. No live World or worker object is retained.

The same skin accepts [motion program](../../../../packages/asset-sdk/motion.ts) samples. `RigPlayer.solve(frame)` validates a dense palette in joint order, suspends the clip and uploads local offsets from immutable rest matrices. Sparse facial weights replace the preceding expression. A caller must invalidate the stage after updating all participants. Calling `set({})` resumes Animate at its saved phase and expression. A frame never appends a World event.

Run `npx vitest run tests/unit/gallery-rig.test.ts` for the [Babylon NullEngine tests](../../../../tests/unit/gallery-rig.test.ts). An offset hinged plate checks 101 independent positions against trigonometry. A second mixed-weight split checks blending and a shared corrective. Further tests cover disjoint clips, reset, changed capabilities, malformed input and disposal. These CPU probes do not measure the device's WebGL throughput.

## Catalog turntables

The [thumbnail projector](thumbnail.ts) runs in the gallery compute worker and needs no DOM, canvas or WebGL context. `createThumbnail(model)` prepares diffuse shading once and returns a frame function taking a rotation offset in radians and output width and height in pixels. Each result is an owned, unpremultiplied RGBA byte array. The worker handles sprite sheet encoding and cache policy.

The orthographic Y-axis orbit uses the swept bounds of referenced vertices so tall, offset and asymmetric models stay in frame. A depth buffer resolves opaque faces; translucent triangles blend far-to-near by centroid. The soft contact ellipse is a stage aid. The card presents the original colors and silhouettes, with approximate light and transparency. The native viewer adds specular materials and a full shadow pass. Intersecting translucent surfaces may show order artifacts in card images.

## Verification

Run `npx vitest run tests/unit/gallery-render.test.ts` to exercise [bounds, translation, wrapping, framing and vertex alpha/color](../../../../tests/unit/gallery-render.test.ts). The viewer exposes `canvas[data-ready="true"]` after current material and shadow variants have painted, for deterministic browser captures. Use the Gallery screen for native interaction, picking, lighting and underside inspection.

The [camera contact sheet](camera-review.jpg) shows the first interior table preset in all seven orientations and the first evergreen preset in perspective. Reproduce with Studio lighting at intensity 1 and the grid enabled. Each source frame was captured at 630 × 460 CSS pixels after the ready paint.

[Clear finish](clear-finish.ts) adds an optional pair of analytic strip lights in reflected view space for polished materials. The shader adds linear radiance before tone mapping. It has no texture, geometry or extra draw pass. The cache key includes the finish strength. Cards and material slots keep the underlying finish and optical behaviour.

[Microstructure](microstructure.ts) is an optional GLSL extension on the existing
PBR draw. It adds filtered pigment and tangent-plane relief for three
[SDK finish choices](../../../../packages/asset-sdk/README.md#close-range-finishes).
The plugin class key separates programs even if a garment and its wearer have
identical swatches. A dedicated immutable attribute follows skinning and sparse
morphs and costs 12 GPU bytes per affected vertex for rest XYZ or 8 for fibre UV.
Mesh disposal releases it. The CPU thumbnail retains the base pigment. Lower
character LODs omit this effect. The shader is an approximation of fine surface
variation and does not simulate subsurface transport or translucent fibres.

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
