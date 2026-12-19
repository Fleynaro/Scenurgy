# Asset Browser

[Browser client](../README.md) · [Studio](../../studio/README.md) · [GUI plan](../../../docs/GUI_PLAN.md) · [Asset packs](../../../asset-packs/README.md) · [Rendering](rendering/README.md)

Choose **Asset Browser** from the main menu or open `/models.html`. The [catalog](GalleryScreen.tsx) and [viewer](ModelViewer.tsx) share a session. For example, `/models.html?model=buildings%2Fhouses` opens the house directly. Save settings separately to reproduce edited values.

**Deprecated** is a lifecycle label, not a disabled action. A `GalleryBuilder` can opt in with
`deprecated: true`; moving a pack under a `-deprecated` suffix marks both its gallery and its
wearable cards. Search for `deprecated` to see the archived models. The card, expanded preview
and live stage are faded in CSS only; controls, the captured PNG and real materials remain intact.
Current models lead Featured and the Animations shortcut. Opening a clothing card prefers a
wearer of the same generation. Changing wearer is explicit and still goes through normal fit checks.

Active Ara cards open with installed **Original Ara** wardrobe pieces, including the first
preview. This label identifies garments taken from Ara's source assets. The picker, settings loader
and preview worker reject unrelated clothing on these bodies; archived characters retain their
own editable outfits. Clearing an outfit does not re-add editable pieces on save or load. Use
**Restore starter outfit** to explicitly restore its pinned set.

After a pack move, an unclaimed old URL or favorite resolves to the archived card; e.g.
`characters/human-procedural` can still open `characters-deprecated/human-procedural`.
A live key like `characters/human` always wins for normal navigation. Open the archived Human
editor before loading a pre-move file to edit that exact old body. New saves contain the selected
editor's actual key. Provider IDs, versions and field validation are never rewritten.

Choose **Buildings → [Houses](../../../asset-packs/buildings/houses/README.md)** or open `/models.html?model=buildings%2Fhouses`. Old `houses/residential` bookmarks, favorites and settings still work. Combine independent style sliders and try **Near → Cutaway storey** with **Top** to see empty rooms and stair openings. The interior switch also applies to the detailed view.

Choose **Vehicles → Modular motorcycle** or open `/models.html?model=vehicles%2Fmotorcycle`. Browse [48 presets](../../../asset-packs/vehicles/motorcycles/thumbnails.jpg), change the engine and add a sidecar independently. The [motorcycle guide](../../../asset-packs/vehicles/motorcycles/README.md) covers clearance rules, optical parts and the three geometry levels.

Choose **Vehicles → Modern car** or open `/models.html?model=vehicles%2Fmodern-car`. Choose **Browse 28 presets** to select a vehicle by its thumbnail. Old `automobiles/modern-car` links, favorites and settings still open this car. Newly saved settings use `vehicles/modern-car`. The [showroom](../../../asset-packs/vehicles/automobiles/showroom.jpg) follows the preset order. Filter by **Group** to edit stance, glass, lighting or paint without losing the rest of a design. The [builder guide](../../../asset-packs/vehicles/automobiles/README.md) explains which dimensions adjust automatically when tyre clearance and cabin length compete.

The **Star Wars** pack filter contains four cruisers, a light freighter, a Republic troop transport, a battle station and a star frigate.

- **Arclight cruiser** opens at `/models.html?model=star-wars%2Farclight-cruiser`. Its ten controls include hull length in metres, drive count, bay opening, paint scheme and level of detail. [Arclight builder](../../../asset-packs/star-wars/spacecraft/ships/cruiser/README.md)
- **Venator-class Star Destroyer** opens at `/models.html?model=star-wars%2Fvenator`. The **Republic fleet** preset shows the 1,137 m carrier with its hangar closed. Choose **Scarlet hull** for sparse plating and a bright red flight deck, or **Open hangar** to see the deck beneath the retracted cobalt doors. The controls also adjust the twin bridges, roundels and engine glow. [Venator builder](../../../asset-packs/star-wars/spacecraft/ships/venator/README.md)
- **Invisible Hand** opens at `/models.html?model=star-wars%2Finvisible-hand`. The standard 1,088 m Providence-class ship has blue teardrop markings and a hangar open to both flanks. Choose **Blockade stripes** for the blue and yellow scheme or **Graphite patrol** to see the ship with its side shutters closed and navigation lights off. [Invisible Hand builder](../../../asset-packs/star-wars/spacecraft/ships/invisible-hand/README.md)
- **Millennium Falcon** opens at `/models.html?model=star-wars%2Fmillennium-falcon`. Use **Blue refit** to see the rectangular dish or **Silent runner** for graphite markings and a dim drive. Adjust the tilt from the side, then switch to the top view to compare panel density and weathering. [YT-1300 builder](../../../asset-packs/star-wars/spacecraft/ships/millennium-falcon/README.md)
- **Republic Gunship LAAT/i** opens at `/models.html?model=star-wars%2Flaat-gunship`. **Republic transport** shows the crimson, open-bay airframe at 17.69 m. Choose **Cobalt patrol** to inspect the closed doors, or **Field medevac** for an ochre airframe with the side pods removed. Adjust wingspan, door travel, wear and lights independently. [LAAT/i builder](../../../asset-packs/star-wars/spacecraft/ships/laat/README.md)
- **Death Star** opens at `/models.html?model=star-wars%2Fdeath-star`. Select **Death Star II** for the incomplete sphere, then raise **Dish height** to expose the moving carriage. [Station controls and views](../../../asset-packs/star-wars/spacecraft/stations/death-star/README.md)
- **Munificent-class star frigate** opens at `/models.html?model=star-wars%2Fmunificent`. Start with the 825 m Separatist hull, select **Banking Clan** to see the broader ochre variant or choose **Silent picket** for clipped wings and a dark bridge. Compare **Wing span** from above and **Fin height** from the side. [Frigate builder](../../../asset-packs/star-wars/spacecraft/ships/munificent/README.md)
- **Imperial Star Destroyer** opens at `/models.html?model=star-wars%2Fstar-destroyer`. Compare **Imperial fleet** and **Sealed hangar** from the underside to see both door leaves on the same 1,600 m hull. Choose **Silent running** for dark drive outlets and unlit windows. Switch the two light circuits independently or edit the hull length and panel density. [Imperial builder](../../../asset-packs/star-wars/spacecraft/ships/star-destroyer/README.md)

## Representation controls

Use **LOD** to choose the distance representation, **Geometry** to select Eco,
Standard, High or Ultra for supported models, and **Rendering quality** to
choose the material and shading budget. Geometry is an inspection preference,
not a saved construction parameter. It rebuilds the same checked model,
leaves draft settings unapplied, and hands off live controls and selection
where the matching parts survive. Unsupported models omit the Geometry control.

## Live controls

Use [**Interact**](interactions/README.md) on a capable model to move a part after generation. Set a target, stop mid-stroke or return to the generated position. Repeated children are selected by their own paths. The same controls are available in **Flight mode** before loading a damage snapshot. **Parameters** and saved settings remain the construction recipe.

Click a visible part in the 3D view or choose it in **Inspect**. The tint and **Isolate** affect the selected part's exact triangles, even if other parts share its paint batch. The inspector shows the builder's visible part identity, clicked finish and physical substance when declared. A controlled part also offers a quick command both beside those details and in the 3D view. For example, click the front right door of **Modern car**, use **Open · Front right door**, then reverse the same live stroke with **Close**. Click the tyre instead to see its name with no action. Neither selecting nor operating the door generates new geometry.

[Face attribution](semantic-parts.ts) uses the displayed LOD's indexed surfaces, not mesh names or generic parent shapes. A missing fine feature cannot be picked at lower LOD; a geometry or material-quality rebuild of the same instance retains a part only if it still has attributed triangles. A new recipe clears the selection. Only explicit rigid outputs or wired emitter owners expose the [quick command](interactions/SelectedAction.tsx), not an inference from a part name. The full Interact tab remains available for exact positions, destinations and stop commands.

## Browse and inspect

- Press **/** to search names, descriptions, tags, identifiers, presets and controls. Every word must match somewhere. Combine category, pack, preview mode and favorites. Favorites use browser storage when available.
- [Cards](Thumbnail.tsx) open the model editor through their main link. The separate **Enlarge preview** control opens a dialog without editing or building the model. Manual cards show an existing packaged render when available, or say that the preview is on demand. The small **Generate** action is independent and remains available on touch or keyboard focus.
- On a cheap card whose still is loaded, move the mouse left to right over the cover to see the model turn around its vertical axis. The card stays put, and returning the pointer outside restores the still. Touch, reduced motion and manual preview cards keep their still.
- In the [preview dialog](PreviewDialog.tsx), a cheap model with a generated still can explicitly enable its turntable. Move the mouse horizontally across the image or use the angle slider. Reduced motion disables pointer-following; the slider also works with touch and the keyboard. Nothing rotates automatically, and manual models keep their still image.
- Use **Scene** to switch between the shared contextual presentation and neutral inspection. **Views → Scene view** restores the suggested camera. [Eco, Standard and HD](rendering/README.md#scene-and-sampling-controls) change local sampling and material quality without rebuilding the model, altering mesh detail or saving new settings. Standard is the default.
- Use **LOD** on the viewport toolbar to rebuild the installed model at a different geometry level, even with Live update off. It uses the provider's named or numeric levels; **Single detail** means the card offers no alternate mesh levels here. The matching Parameters field updates without applying unrelated manual drafts. Compatible live controls keep their pose across a detail change. Exit Flight mode before changing geometry. See the [toolbar and native Parameters tests](../../../tests/browser/gallery-native-lod.spec.ts).
- Drag to orbit, scroll or pinch to zoom and right-drag to pan. Use the view menu to check the top, underside and four sides. **F** fits the model, **R** toggles rotation, **W** toggles wireframe and **G** toggles the grid. Try the four lights at different intensities and save a PNG from the camera button.
- Choose an example under [Parameters](Parameters.tsx). Adjust a slider or enter an exact value. Undo, redo, reset and randomize operate on the draft. Use **Regenerate** for manual builds. Expensive builders start with live updates off. Settings files contain a version, builder key and complete values. Loading validates those values against the current schema. When a builder declares `previousSettings`, a complete earlier file can also load. The [importer](catalog.ts) checks every earlier field, drops only explicitly retired controls, fills newly added controls and validates the complete current draft. Partial files and mixed schemas fail. See the [import tests](../../../tests/unit/gallery-settings.test.ts).
- Builders with six or more named groups show **Group**. Choose a section to narrow the list, then **All groups** to see every field again. The filter leaves the full draft, saved settings and current preset unchanged.
- For a colour, click the swatch or type six hexadecimal digits such as `#00A7FF`. Press **Enter** or leave the field to apply a complete value. **Esc** discards an edit. Incomplete or invalid entries revert to the previous colour when you leave the field.
- Click a part or search for it under [Inspect](Details.tsx). Isolate its geometry, inspect material data and compare overall dimensions and triangle counts. The [provider adapter](../../../packages/asset-sdk/README.md) retains the actual surface owners even when several parts share a material batch. The inspector moves below the viewport on phones.
- Use **Models** to return to the same filters and scroll position. **Esc** first exits fullscreen. Outside form controls it also returns to the grid from a windowed view.

[House workbench](workbench.png) · [Camera views](rendering/README.md#workbench)

## Fitting room

Choose **Wearables** in the Asset Browser, or open an equipment-enabled character and select **Outfit**. A wearable card opens directly on a real character. For example, open `/models.html?model=wardrobe%2Fwear-wardrobe-jacket`, choose a character, then use **Parameters** to edit its body, ancestry and detail level. Selecting a different character starts its first preset and keeps the outfit. Changing the body preset refits the same pieces. **Animate**, **Motion**, **Inspect** and the camera act on the same assembled rig, not on an overlay.

- Search by pack, item or field. Filter by slot and layer or clear filters for complete sets. **Equip** applies the entire pending draft; **Replace & equip** names conflicting pieces first. Other layers and a shared piece's edited values survive. The first equip can include the body's optional starter pieces. They are ordinary entries and can be edited or removed; subsequent edits do not silently reinstate them.
- Select an equipped row for its own presets, colours and controls. **Reset** and **Randomize** in this tab immediately rebuild the selected piece on the character, even with Live update off. Ordinary field edits still honor manual mode. **Clear outfit** restores the standalone character with its original clothing controls. Built-in wardrobe controls remain saved but are hidden while the independent outfit is active.
- Undo and redo cover whole outfit edits. Save settings from either tab. Version 1 remains the standalone format; version 2 stores the body key and its complete values plus every worn item's ID, version, parameter schema and values. Loading requires an installed matching provider and validates all items together. It never fetches a plugin. A worker refusal leaves the last successful model visible and the new draft unapplied.
- In Vite development only, a pack whose native module fan-out exceeds the browser's request queue can declare a sibling `gallery.preload.ts`. The worker admits one native pack graph at a time. The sidecar imports a first wave of the same dependencies, never a second card list. The [Star Wars example](../../../asset-packs/star-wars/gallery.preload.ts) groups existing family roots. A failed preload still produces a visible pack warning. Production reads only the normal bundled entry.
- [Discovery](wardrobe-registry.ts) joins the existing worker-only `gallery.ts` loading with trusted pack-local `wearables.ts` modules. The latter export a default list of SDK providers and optional `outfits` (provider ID lists). New bodies opt in through `GalleryBuilder.equipmentBody`, optionally naming starter providers and inactive controls. The [panel](OutfitPanel.tsx) only edits [recipes](wardrobe.ts). The runtime owns actual slot admission, geometry fitting and masking; the gallery still measures geometry and transfers buffers on the existing cancellable session. It is not a persistent inventory or a general cloth simulator.
- Run `npm exec vitest run tests/unit/gallery-wardrobe.test.ts` and `npm run test:browser -- outfit.spec.ts`. [Recipe checks](../../../tests/unit/gallery-wardrobe.test.ts) substitute unrelated pins and reject lost inputs. [Browser checks](../../../tests/browser/outfit.spec.ts) cover real pack discovery, body switching, garment dye, refitting, pose and file restoration.

### Retained Outfit body

The first equipped look prepares a neutral actor. **Equip**, **Remove** and garment edits still send an ordinary `build` job. The worker refits the selected providers, checks slots and clearances, recomputes hidden anatomy, and returns fresh geometry for the existing viewer. It reuses the underlying body and rig, not the fitted draws. **Clear outfit** (or removing the last item) returns to the standalone preset.

The [worker cache](retained-wardrobe.ts) admits one opt-in immutable body, keyed by the installed builder and its factory, card key and **all checked body values** including LOD, ancestry and any rig, seed or quality controls the provider exposes. Renderer-only quality is not a body parameter. A body change, clearing the outfit or opening a damage session evicts it. Thumbnail and source requests do not borrow it.

Admission stops at 8 MiB of distinct backing allocations, 32,768 descriptor visits, depth 32 or 262,144 UTF-16 units of keys and values. Oversized or unsupported bodies still use the ordinary one-shot path. Shared allocations must remain attached in the worker: structured clone copies those streams; independent garment arrays transfer normally. The receipt reports retained backing bytes and the bytes excluded from transfer, not total JS heap or GPU cost.

[Installed slot and ownership checks](../../../tests/integration/assets/retained-wardrobe.test.ts) cover both actor cards and three detail levels. [Native helmet removal and refitting](../../../tests/browser/classic-stormtrooper.spec.ts) checks the same actor and live canvas through the **Outfit** UI.

## Procedural movement

Open [**Animations**](motion/README.md) or select **Motion** on a rigged model. Choose a character and motion preset, edit the requirements, scrub or step through the result and export a timestamped storyboard. The gallery shortcut discovers the first builder advertising `rigged: true`. Any built rig can expose the tab even without this hint. The [clip inspector](RigInspector.tsx) remains available independently.

## Animate a built model

Open a rigged model, let the first build finish and select [**Animate**](RigInspector.tsx). The initial view uses the model’s presentation. **Full body** returns to a front view of the whole model. **Face close-up** and the **Portrait** camera frame the provider's detail target. A narrow phone keeps the stage visible while you scroll through the channels.

- Select a motion to play it in a loop, or press **Play** at rest for the first clip. Change the rate from 0.25× through 2×. **Pause** holds the current frame. Drag the timeline to seek and pause. **Reset pose** returns the joints to their bind positions and the speed to 1×.
- Choose an expression to replace the current mix, then adjust individual channels from zero to one. The channel names come from the model. For an ARKit rig, try searching for `blink left` or `jawOpen`. **Active** shows only nonzero controls. Click a percentage to zero that channel or **Neutral** to clear the entire expression. Pose and expression resets work independently.
- Changing either layer acts on the installed [Babylon rig](rendering/README.md#rigged-draws) immediately. It leaves the parameter draft and undo history intact. Regenerating with a different detail level preserves motion, normalized time and expression coefficients by ID where available. A saved PNG includes the pose. Settings JSON and gallery thumbnails use construction inputs only. Leaving the workbench disposes all playback state.

## Generate from a model prompt

Open a builder, describe the change under **Model prompt**, then choose **Generate from prompt** or press Ctrl+Enter (⌘+Enter on macOS). For example, ask for a 63 cm wide spindle chair with a walnut-coloured frame in the joinery viewer, or closer tree spacing in the vegetation viewer. A successful reply updates the controls together and immediately sends those values to the normal gallery worker, including for a heavy builder with **Live update** off. **View parameter changes** shows previous and new values with their units or option labels. **Undo** restores the preceding draft in one step. In manual mode, **Regenerate** renders an undone or manually edited draft.

The [prompt form](ModelPrompt.tsx) checks the [configured translation service](../../world-host/model-prompt/README.md) only after submission. A static or disabled host receives a body-free availability probe. The [model wire contract](../../world-host/model-prompt/model.ts) sends the exact prompt, the opened builder's key and description, and each control's current value and domain. Numeric domains include minimum, maximum, step and unit. Choice IDs retain their display labels. Prompt size is limited to 4 KiB of UTF-8. The current values include pending manual settings even if the canvas still shows an older build.

The translator returns a partial parameter patch or a brief clarification or unsupported-result message. The form merges a patch into that request's draft and checks the complete result with the same [catalog validator](catalog.ts) as saved settings and worker builds. Incorrect ranges, choices, steps and unexpected fields reject the entire patch. Editing the text or controls, cancelling, or leaving the form retires an outstanding request. A failed translation leaves the current preview and history available. The local builder can independently reject an otherwise valid combination or fail to render it, in which case the existing build status reports the failure.

## Add a builder

1. Place a [GalleryBuilder](../../../packages/asset-sdk/gallery.ts) beside the builder, including its field schema, complete named examples with descriptions and a local geometry function. The first example supplies the card. See the [joinery chair](../../../asset-packs/furniture/seating/spindle-chair/index.ts).
2. Export the descriptors as the default array in `asset-packs/<pack>/gallery.ts`, following the [Furniture entry](../../../asset-packs/furniture/gallery.ts). Mark expensive entries `heavy`. Set `previewImage` to a representative local render of that builder (or its exact tile in a source atlas). Declare a matching `presetSheet` to show the builder’s first preset. Never use concept art or a render from a different builder. Use fresh typed arrays for every build because the worker transfers their buffers. Include stable part and material identities.
3. Rebuild for deployment. Vite discovers installed modules at build time. The [worker](gallery.worker.ts) imports them on opening the library and keeps executable code on its side of the [message boundary](jobs.ts). The [catalog](catalog.ts) checks identities and examples and reports rejected entries. Only trusted local code participates. Imported JSON cannot install a pack or invoke arbitrary modules.

Examples belong solely to this tool. They supply no semantic defaults, provider registrations, World commands or save-game data. Geometry comes from the pack. Layout-only algorithms without a renderable projection need a pack adapter before the library can display them.

For packed sRGB colours, set `display: "color"` on a [numeric range](../../../packages/asset-sdk/gallery.ts) with `min: 0`, `max: 0xffffff` and `step: 1`. Presets, prompts and saved values use the same integer, with red in the high byte and blue in the low byte. Other numeric domains retain the slider to respect their bounds and step.

## Runtime and checks

[GallerySession](session.ts) schedules one job at a time. Visible cheap cards request 384 × 240 posters. Packaged images and enlarging either kind of card never enqueue a build. A cheap turntable request from a hovered card or the dialog encodes 24 views at 288 × 180 each. Choosing an angle only shifts the existing sheet. Card lighting is approximate. A compressed least-recently-used cache holds up to 64 entries and 12 MiB per visit. Offscreen slots release object URLs. Only the open workbench owns a Babylon scene. Returning to the grid releases it. Leaving the library retires the worker. Diagnostic spans cover catalog discovery, images and builds.

Run `node node_modules/vite-node/vite-node.mjs tools/gallery-preview-census.ts` to count static coverage and list manual cards needing a render; it never builds an asset.

Builder-supplied artwork takes precedence. [Offline default covers](default-previews/README.md)
fill the remaining manual cards from their exact first preset without scheduling
a gallery job. Wearable previews use the ordinary default fitting body. The
gallery checks the current input values before displaying a cover, so a change
to the preset can make the old image disappear until regenerated. Refresh or
verify these fallback images with `npm run gallery:previews -- --write` or
`npm run gallery:previews -- --check`. The command does not open a browser.

Run `npx vitest run tests/unit/*gallery*.test.ts tests/unit/model-library.test.ts tests/unit/model-prompt.test.ts` for the pack matrix, [prompt contract](../../../tests/unit/model-prompt.test.ts), cache and projection checks. Run `npm run test:browser -- model-library.spec.ts model-prompt.spec.ts shell.spec.ts` for the [workbench interactions](../../../tests/browser/model-library.spec.ts), [scripted translation and real preview builds](../../../tests/browser/model-prompt.spec.ts) and [menu lifecycle](../../../tests/browser/shell.spec.ts). Inspect captures after the viewer reports a painted frame. Desktop Chromium with a touch viewport covers layout and input only. Physical phone performance remains unverified.

### Dependent controls

A field can carry structured-clone-safe `visibleWhen` clauses. For example, `[{ panels: [2, 3], trim: [true] }, { finish: ["polished"] }]` shows a control for trimmed two- or three-panel objects or for any polished object. [Discovery](catalog.ts) checks references. The [editor](Parameters.tsx) filters empty groups and falls back to all applicable fields when a selected group disappears. Hidden settings stay in the validated draft, including during undo, prompt edits and export.

An optional [surface map](../../../packages/asset-sdk/gallery-surface-map.ts) adds detail without increasing mesh tessellation. Each normalized UV stream uses north-first sRGB RGBA8 pixels, mipmapped periodic U and clamped V. Alpha is opt-in raster coverage, not a collision or semantic transmission claim. The worker validates dimensions, UVs and full backing bytes, transfers the arrays once, and uses the same map for software cards. Babylon releases the shared textures with their current preview. Providers must still bound their own allocation and choose smaller maps or no map in distant representations.

## Star Wars architectural modules

Choose **Models → Star Wars** or open a card directly:

- `/models.html?model=star-wars%2Ftheed-power-core`: [Theed Palace Power Core](../../../asset-packs/star-wars/levels/naboo/theed-palace/power-core/README.md), an editable architectural assembly with a Levels corridor interface.
- `/models.html?model=star-wars%2Fwalkway`: [walkway builder](../../../asset-packs/star-wars/levels/walkway/README.md), also used by the hall.
- `/models.html?model=star-wars%2Fconsole`: [standalone console](../../../asset-packs/star-wars/props/console/README.md), separate from the hall and its corridor.

- `/models.html?model=star-wars%2Ftheed-palace-hangar`: [Theed Palace hangar](../../../asset-packs/star-wars/levels/naboo/theed-palace/hangar/README.md), with an editable empty or occupied flight deck and compatible corridor.
- `/models.html?model=star-wars%2Fnaboo-royal-starship` and `/models.html?model=star-wars%2Fnaboo-n1-starfighter`: the [Royal Starship](../../../asset-packs/star-wars/spacecraft/ships/naboo-royal-starship/README.md) and [N-1](../../../asset-packs/star-wars/spacecraft/ships/naboo-n1-starfighter/README.md) each have their own geometry and preset controls.

- `/models.html?model=star-wars%2Ftheed-palace-interiors`: [four palace interior references](../../../asset-packs/star-wars/levels/naboo/theed-palace/interiors/README.md) modeled through one editable architectural kit.
- `/models.html?model=star-wars%2Ftheed-palace`: [Theed Royal Palace](../../../asset-packs/star-wars/levels/naboo/theed-palace/README.md) joins all six rooms and seals unused exterior openings. Use the room and prop cards to inspect any one module separately.

These workbench previews use the real builders without opening or writing a World.

**Camera locations** appears beside **Views** only when the resident model has authored locations with actual geometry in the current LOD. Pick a location to move the existing camera without regenerating the model or changing a recipe. The caption explains the destination. Orbit normally or choose a regular View to leave; choosing the same location again resets its camera. These are inspection viewpoints, not teleport or player spawn markers.

To author them, return a bounded array of [GalleryCameraLocation](../../../packages/asset-sdk/gallery-camera.ts) in the generated model. Give each a stable ID, concise label and description, non-coincident metre-space eye and target, vertical FOV in radians, and exact emitted semantic owners with triangles. Transform both points and owner IDs when mounting into a larger scene. Omit locations for an absent room or representation rather than retaining a stock camera from the source asset. The viewer filters against the currently built owners and never dispatches on builder names.
