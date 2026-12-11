# Model library

[Browser client](../README.md) · [Studio](../../studio/README.md) · [GUI plan](../../../docs/GUI_PLAN.md) · [Asset packs](../../../asset-packs/README.md) · [Rendering](rendering/README.md)

Choose **Model library** from the main menu or open `/models.html`. The [catalog](GalleryScreen.tsx) and [viewer](ModelViewer.tsx) share a session. For example, `/models.html?model=settlement%2Fsite-house` opens the house directly. A link identifies the builder. Save settings separately to reproduce edited values.

The **Star Wars** pack filter contains three procedural capital ships, a light freighter, a Republic troop transport and a battle station.

- **Arclight cruiser** opens at `/models.html?model=star-wars%2Farclight-cruiser`. Its ten controls include hull length in metres, drive count, bay opening, paint scheme and level of detail. [Arclight builder](../../../asset-packs/star-wars/cruiser/README.md)
- **Venator-class Star Destroyer** opens at `/models.html?model=star-wars%2Fvenator`. The **Republic fleet** preset shows the 1,137 m carrier with its hangar closed. Choose **Scarlet hull** for sparse plating and a bright red flight deck, or **Open hangar** to see the deck beneath the retracted cobalt doors. The controls also adjust the twin bridges, roundels and engine glow. [Venator builder](../../../asset-packs/star-wars/venator/README.md)
- **Invisible Hand** opens at `/models.html?model=star-wars%2Finvisible-hand`. The standard 1,088 m Providence-class ship has blue teardrop markings and a hangar open to both flanks. Choose **Blockade stripes** for the blue and yellow scheme or **Graphite patrol** to see the ship with its side shutters closed and navigation lights off. [Invisible Hand builder](../../../asset-packs/star-wars/invisible-hand/README.md)
- **Millennium Falcon** opens at `/models.html?model=star-wars%2Fmillennium-falcon`. Use **Blue refit** to see the rectangular dish or **Silent runner** for graphite markings and a dim drive. Adjust the tilt from the side, then switch to the top view to compare panel density and weathering. [YT-1300 builder](../../../asset-packs/star-wars/millennium-falcon/README.md)
- **Republic Gunship LAAT/i** opens at `/models.html?model=star-wars%2Flaat-gunship`. **Republic transport** shows the crimson, open-bay airframe at 17.69 m. Choose **Cobalt patrol** to inspect the closed doors, or **Field medevac** for an ochre airframe with the side pods removed. Adjust wingspan, door travel, wear and lights independently. [LAAT/i builder](../../../asset-packs/star-wars/laat/README.md)
- **Death Star** opens at `/models.html?model=star-wars%2Fdeath-star`. Select **Death Star II** for the incomplete sphere, then raise **Dish height** to expose the moving carriage. [Station controls and views](../../../asset-packs/star-wars/death-star/README.md)

## Browse and inspect

- Press **/** to search names, descriptions, tags, identifiers, presets and controls. Every word must match somewhere. Combine category, pack, preview mode and favorites. Favorites use browser storage when available.
- Move horizontally over a [card](Thumbnail.tsx), swipe, or focus the link and use the arrow keys. The model turns around its vertical axis. Heavy previews wait for an explicit request. Opening the model directly also works.
- Drag to orbit, scroll or pinch to zoom and right-drag to pan. Use the view menu to check the top, underside and four sides. **F** fits the model, **R** toggles rotation, **W** toggles wireframe and **G** toggles the grid. Try the four lights at different intensities and save a PNG from the camera button.
- Choose an example under [Parameters](Parameters.tsx). Adjust a slider or enter an exact value. Undo, redo, reset and randomize operate on the draft. Use **Regenerate** for manual builds. Expensive builders start with live updates off. Settings files contain a version, builder key and complete values. Loading validates those values against the current schema.
- Click a part or search for it under [Inspect](Details.tsx). Isolate its geometry, inspect material data and compare overall dimensions and triangle counts. Fixed assemblies expose their authored components and inspection surfaces. The inspector moves below the viewport on phones.
- Use **Models** to return to the same filters and scroll position. **Esc** first exits fullscreen. Outside form controls it also returns to the grid from a windowed view.

[Catalog capture](library.png) · [House workbench](workbench.png) · [Camera views](rendering/camera-review.jpg)

## Generate from a model prompt

Open a builder, describe the change under [**Model prompt**](model-prompt.png), then choose **Generate from prompt** or press Ctrl+Enter (⌘+Enter on macOS). For example, ask for a 63 cm wide upholstered walnut chair in the joinery viewer, or closer tree spacing in the vegetation viewer. A successful reply updates the controls together and immediately sends those values to the normal gallery worker, including for a heavy builder with **Live update** off. **View parameter changes** shows previous and new values with their units or option labels. **Undo** restores the preceding draft in one step. In manual mode, **Regenerate** renders an undone or manually edited draft.

The [prompt form](ModelPrompt.tsx) checks the [configured translation service](../../world-host/director-translation/README.md) only after submission. A static or disabled host receives a body-free availability probe. The [model wire contract](../../world-host/director-translation/model.ts) sends the exact prompt, the opened builder's key and description, and each control's current value and domain. Numeric domains include minimum, maximum, step and unit. Choice IDs retain their display labels. Prompt size is limited to 4 KiB of UTF-8. The current values include pending manual settings even if the canvas still shows an older build.

The translator returns a partial parameter patch or a brief clarification or unsupported-result message. The form merges a patch into that request's draft and checks the complete result with the same [catalog validator](catalog.ts) as saved settings and worker builds. Incorrect ranges, choices, steps and unexpected fields reject the entire patch. Editing the text or controls, cancelling, or leaving the form retires an outstanding request. A failed translation leaves the current preview and history available. The local builder can independently reject an otherwise valid combination or fail to render it, in which case the existing build status reports the failure.

## Add a builder

1. Place a [GalleryBuilder](../../../packages/asset-sdk/gallery.ts) beside the builder, including its field schema, complete named examples with descriptions and a local geometry function. The first example supplies the card. See the [joinery chair](../../../asset-packs/interior/builders/chair/gallery.ts).
2. Export the descriptors as the default array in `asset-packs/<pack>/gallery.ts`, following the [interior entry](../../../asset-packs/interior/gallery.ts). Mark expensive entries `heavy`. Use fresh typed arrays for every build because the worker transfers their buffers. Include stable part and material identities.
3. Rebuild for deployment. Vite discovers installed modules at build time. The [worker](gallery.worker.ts) imports them on opening the library and keeps executable code on its side of the [message boundary](jobs.ts). The [catalog](catalog.ts) checks identities and examples and reports rejected entries. Only trusted local code participates. Imported JSON cannot install a pack or invoke arbitrary modules.

Examples belong solely to this tool. They supply no semantic defaults, provider registrations, World commands or save-game data. Geometry comes from the pack. Layout-only algorithms without a renderable projection need a pack adapter before the library can display them.

## Runtime and checks

[GallerySession](session.ts) schedules one job at a time. Visible cards request 384 × 240 posters. Interaction requests a sheet of 24 views at 288 × 180 each. Moving across an existing sheet only shifts its background. Card lighting is approximate. A compressed least-recently-used cache holds up to 64 entries and 12 MiB per visit. Offscreen slots release object URLs. Only the open workbench owns a Babylon scene. Returning to the grid releases it. Leaving the library retires the worker. Diagnostic spans cover catalog discovery, images and builds.

Run `npx vitest run tests/unit/*gallery*.test.ts tests/unit/model-library.test.ts tests/unit/model-prompt.test.ts` for the pack matrix, [prompt contract](../../../tests/unit/model-prompt.test.ts), cache and projection checks. Run `npm run test:browser -- model-library.spec.ts model-prompt.spec.ts shell.spec.ts` for the [workbench interactions](../../../tests/browser/model-library.spec.ts), [scripted translation and real preview builds](../../../tests/browser/model-prompt.spec.ts) and [menu lifecycle](../../../tests/browser/shell.spec.ts). Inspect captures after the viewer reports a painted frame. Desktop Chromium with a touch viewport covers layout and input only. Physical phone performance remains unverified.
