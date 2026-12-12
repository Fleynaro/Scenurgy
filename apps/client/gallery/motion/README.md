# Motion editor

[Asset Browser](../README.md) · [Presentation contract](../../../../packages/asset-sdk/motion.ts) · [Rendering](../rendering/README.md) · [Motion providers](../../../../asset-packs/animations/README.md)

Choose **Animations** on the catalog or **Motion** on a rigged model. Gallery metadata only advertises a shortcut. The built model must supply a validated rig. Use **Character** to replace the appearance with another model preset or **Appearance** to edit body proportions, clothes and detail level. Regenerate manually if Live update is off. Returning to Motion retargets the retained requirements and cursor to the new geometry. **Animate** keeps its original clips and expression controls. Returning to the catalog releases all playback objects.

## Editing and input

[Editor](Editor.tsx) resolves trusted movement providers through the [installed pack manifests](../../composition/installed-packs.ts). Search descriptions as well as names and choose a study to inspect its expected results. **Requirements JSON** edits a separate text draft. **Apply JSON** validates it against the selected builder before installing a replacement. Import and export exchange a plain [MotionRequest](../../../../packages/asset-sdk/motion.ts) up to 1 MiB on input. The exported request includes the timebase, seed, props and full tracks. Save character construction settings separately. Replay also depends on the same compatible rig, builder ID and provider version. An input file cannot install code.

[Transport](Transport.tsx) advances from elapsed visible time. The loop wraps at the end, stop returns to zero and manual seeks pause at an absolute time including the last sample. The two chevrons step by 1/30 s. The one-second controls clamp at both ends. [Playback](playback.ts) samples the worker cache at 30 Hz only for continuous playback. Paused seeks and exports retain arbitrary precision. A bounded survey establishes the camera aperture. Every seek replaces all local transforms, facial coefficients and object poses, including any partner. A marker is only a timeline annotation. There is no simulation clock, semantic layer, World write or event replay.

## Capture and verification

Use the camera in the title bar for a single painted PNG or **Save storyboard** for 20 frames evenly including both endpoints. The [contact sheet](storyboard.ts) uses a single preserved WebGL canvas, limits each tile to 520 × 400 pixels, adds timestamps, checks for cancellation between tiles and restores the original cursor. Orbit to a new angle or choose the portrait view before capturing. Avoid interacting with the camera during export.

For scripted review, open `/models.html?model=characters%2Fhuman&motion=1&capture=1` and wait for `window.motionPreview`. Only this opt-in route fills the viewport and exposes the capture API. Call `await window.motionPreview.load(presetId, providerId)` to replace the score without rebuilding the character. Omitting the provider selects the first installed one. Call `await window.motionPreview.frame(seconds, "front")` for a shader-ready canvas and solved sample, or `await window.motionPreview.sheet("perspective")` for a PNG data URL. Camera names follow the [viewer](../rendering/index.ts). Await each call before the next one. Switching builders invalidates this handle.

Run `npx vitest run tests/unit/gallery-rig.test.ts tests/unit/model-library.test.ts` for independent Babylon vertex, partner, framing, discovery and lifetime probes. Run `npm run test:browser -- character.spec.ts model-library.spec.ts` to check compatibility with ordinary clips and static models. Software Chromium and touch emulation do not validate physical-phone throughput.
