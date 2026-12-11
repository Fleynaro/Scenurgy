# Model gallery rendering

The [gallery](../README.md) supplies isolated, right-handed metre geometry through the [asset SDK](../../../../packages/asset-sdk/gallery.ts). Catalog cards and the full model workbench share the initial azimuth, elevation, material colors and indexed model geometry. A renamed part or a new provider requires no projection-specific registration. The renderer owns presentation and never makes a World change. The [engine architecture](../../../../docs/IMPLEMENTATION_PLAN.md) defines that boundary.

## Workbench

[createViewer](index.ts) owns one Babylon engine, scene, orbit camera, lights and disposable model resources. The UI replaces geometry on this controller as inputs change. `setModel(model, true)` fits the indexed bounds in perspective. The initial fit reserves 17% of the stage height above and below the model for controls, increasing to 20.5% for compact stages. Side, top and bottom presets frame the current visible selection orthographically. Drag orbits, the wheel and pinch zoom, and secondary drag or two-finger movement pans. Picking resolves a native mesh intersection to its original draw index. Selection and isolation use the part ID across material splits. Grid spacing adapts to scale, and the floor disappears when the camera passes below it.

The [lighting stage](stage.ts) supplies a directional shadow, a hemisphere fill and an edge light. The workbench uses the supplied roughness, metallic factor, opacity and linear vertex RGBA. Both the card and the workbench add the optional material emission times linear base color, so window and engine surfaces stay visible on the unlit side. The value is part of the workbench material cache key. It adds no per-window lights. A PNG capture waits for mesh and shadow shaders before reading the rendered canvas. Input and asynchronous shader setup wake the renderer; when camera inertia settles it schedules no more animation frames. Closing the viewer detaches all input and resize observers and releases its WebGL context. Auto-orbit keeps producing frames until switched off or disposed.

The optional [panel patina](patina.ts) adds local wear to painted materials in the Babylon inspector. A dominant-axis projection follows the local mesh and a derivative fade softens detail at distance. Swatches opt in using a `weathering` factor from zero to one. Omitted factors do not load this shader into the material. The optional positive `weatheringScale` multiplies pattern frequency so a metre-wide equipment panel and capital ship plating can use the same shader. Its default of one preserves the original spacing. The material cache key includes strength and frequency. CPU cards retain base color, emission and geometry.

## Catalog turntables

The [thumbnail projector](thumbnail.ts) runs in the gallery compute worker and needs no DOM, canvas or WebGL context. `createThumbnail(model)` prepares diffuse shading once and returns a frame function taking a rotation offset in radians and output width and height in pixels. Each result is an owned, unpremultiplied RGBA byte array. The worker handles sprite sheet encoding and cache policy.

The orthographic Y-axis orbit uses the swept bounds of referenced vertices so tall, offset and asymmetric models stay in frame. A depth buffer resolves opaque faces; translucent triangles blend far-to-near by centroid. The soft contact ellipse is a stage aid. The card presents the original colors and silhouettes, with approximate light and transparency. The native viewer adds specular materials and a full shadow pass. Intersecting translucent surfaces may show order artifacts in card images.

## Verification

Run `npx vitest run tests/unit/gallery-render.test.ts` to exercise [bounds, translation, wrapping, framing and vertex alpha/color](../../../../tests/unit/gallery-render.test.ts). The viewer exposes `canvas[data-ready="true"]` after current material and shadow variants have painted, for deterministic browser captures. Use the Gallery screen for native interaction, picking, lighting and underside inspection.

The [camera contact sheet](camera-review.jpg) shows the first interior table preset in all seven orientations and the first evergreen preset in perspective. Reproduce with Studio lighting at intensity 1 and the grid enabled. Each source frame was captured at 630 × 460 CSS pixels after the ready paint.

[Clear finish](clear-finish.ts) adds an optional pair of analytic strip lights in reflected view space for polished materials. The shader adds linear radiance before tone mapping. It has no texture, geometry or extra draw pass. The cache key includes the finish strength. Cards and material slots keep the underlying finish and optical behaviour.
