# Scenurgy — visual reference gallery

[Documentation index](../README.md) · [Repository root](../../README.md)

The numbered references describe the visual direction. The separate P20 section contains actual engine captures. Read this before implementing or reviewing a generation provider. The aim is believable, explorable, visually coherent 3D environments with actual semantic structure, not disconnected colored cuboids. Procedural output need not be a pixel-perfect copy of any scene. Some references are artist-authored, offline-rendered or AI-generated; they establish visual vocabulary only, not proof of real-time generation, physics, or achievable frame rate.

The [Stage 1 plan](../STAGE_1_WORLD_GENERATOR_PLAN.md) defines the mandatory release fixtures, G01–G19 and browser gates. The [engine plan](../IMPLEMENTATION_PLAN.md) defines the wider roadmap. Reference pictures never supersede those contracts, and aspirational examples do not move later-stage content or mechanics into Stage 1.

## 1. Terrain, water, forests and biomes

![Alpine biome](terrain-alpine.png)

*Alpine biome — [original image](https://github.com/True2456/OpenWorldGen-SDK/blob/HEAD/docs/screenshots/alpine-seed1.png), Remi Sebastian Kits, MIT. Unmodified reference.*

![Jungle biome](terrain-jungle.png)

*Jungle biome — [original image](https://github.com/True2456/OpenWorldGen-SDK/blob/HEAD/docs/screenshots/jungle-seed1.png), Remi Sebastian Kits, MIT. Unmodified reference.*

![Procedural mountain valley with river](https://blenderartists.org/uploads/default/original/4X/8/1/f/81f6bbd2412bd4375e737307e97a79c56192abac.jpeg)

*Procedural mountain valley with river — [original publication](https://blenderartists.org/t/procedural-terrain-generator/1588023). External preview only.* Look for multiscale relief, ridges, natural vegetation distribution, terrain/material transitions, river banks and believable water. This is a visual ambition, not a requirement to reproduce offline rendering.

![Alpine forest and water](https://cdn1.epicgames.com/ue/product/Screenshot/12-1920x1080-3f7b73425c6c193b00046fce4b88250a.jpg)

*Alpine forest and water — [original publication](https://ue.game-constructor.com/Assets_List.php?asset=1155). External preview only.* Observe the actual shoreline, reflection, rock sizes, foliage variation and depth.

Additional procedural reference: [SideFX forest river environment](https://www.sidefx.com/gallery/procedural-forest-river-environment-houdini-solaris-karma/), [terrain and erosion tools](https://www.sidefx.com/products/houdini/world-building/terrain/).

**Expected output:** connected terrain, believable slopes/valleys, rivers with actual beds and downhill flow, lakes where appropriate, forests with coherent density and clearings, grass/rocks at the appropriate scale. Inspect both distant and ground-level views. No terrain cracks, trees in roads or water surfaces standing vertically at tile boundaries. See G07/G10/G18.

## 2. Woodland retreat, roads, paths and bridges

![Forest cabin with a bridge and approach path](https://thegdwc.com/images/games/13200/13298-8-1709808796.png)

*Forest cabin with a bridge and approach path — [original publication](https://thegdwc.com/games/2bd2ab04-0532-4e47-bf45-8a7b6cd24be8). External preview only.* House Flipper 2 by Frozen District; example of a composed scene, not an asset to copy.

**Expected output:** a house in a clearing, connected paths, a bridge with supported approaches that meet the trail, a realistic shoreline, foundations fitted to the terrain and coherent local vegetation. The route must work on generated geometry and colliders, not merely in a graph. Boats, carts and vehicles may be added as pack coverage grows. See G07/G08.

## 3. Settlements and cities

![River town plan](river-town-layout.jpg)

*River town plan — [original image](https://github.com/silveray/Town-Medieval-Generator/blob/HEAD/docs/images/river_town_map.jpg), silveray, MIT; see upstream asset notices. Unmodified reference.*

![Medieval house variation](medieval-houses.jpg)

*Medieval house variation — [original image](https://github.com/silveray/Town-Medieval-Generator/blob/HEAD/generator-1/docs/images/storybook_now.jpg), silveray, MIT; see upstream asset notices. Unmodified reference.*

![Medieval street with timber-framed buildings](https://public-files.gumroad.com/q8g5tupj2pr5o87rtm3tn0s07chr)

*Medieval street with timber-framed buildings — [original publication](https://photobash.gumroad.com/l/medieval-town-3d-kit). External preview only.* Photobash; street-scale target for actual roof shapes, masonry, beams, windows, entrances and believable variation.

![Modern urban street](https://mir-s3-cdn-cf.behance.net/project_modules/max_3840_webp/fd9325243658255.69ad66ff1d923.jpg)

*Modern urban street — [original publication](https://www.behance.net/gallery/243658255/Lennon-City-Unreal-Engine-5). External preview only.* Lennon City; an example of modern-style facades and street furniture, not mandatory Stage 1 content.

See also [Esri CityEngine](https://www.esri.com/en-us/arcgis/products/arcgis-cityengine/overview) and [Cellscape varied procedural city styles](https://blenderprocedural.github.io/cellscape/index.html).

**Expected output:** a legible street network, plots with access, buildings of varied shape/height/style, roofs and meaningful facades, real openings, appropriate public space. A 2D map is a planning reference only, not the final 3D output. Avoid arbitrary overlap, identical boxes, floating buildings, disconnected roads and blocked entrances. Larger modern districts, parks, transit stations, airports and other specialized providers are extension targets, not a change to the release scope. See G08/G17/G18.

## 4. Building shells, rooms, furniture and vertical circulation

![Multi-floor furnished house cutaway](https://mir-s3-cdn-cf.behance.net/project_modules/max_1200/57073830497971.56260371665a1.jpg)

*Multi-floor furnished house cutaway — [original publication](https://www.behance.net/gallery/30497971/Lloyds-House-Cutaway-Illustration/modules/195747505). External preview only.* Atelier York; reference for coherent exterior/interior proportions, floor slabs, windows, stairs, rooms and their furnishings.

![Medieval furnished tavern](https://media.fab.com/image_previews/gallery_images/e709edb7-0ea5-4495-9500-7a0b31ebfe24/9cfef645-b842-44c8-adcd-cf2f74831e18.jpg)

*Medieval furnished tavern — [original publication](https://www.fab.com/listings/32ba409c-4425-41c2-b8f1-0a582778969b). External preview only.* Reference for readable use of a room, furniture spacing, stone, timber, fireplace and props.

**Expected output:** actual shells and physically connected interiors, rooms divided by real walls, windows matching inside and outside, stairs with headroom and a real slab aperture, accessible furniture, room-specific objects and appropriate material scale. Furnish only demanded/required scopes; keep semantic identity, feasibility witnesses and openings stable. A cutaway is an inspection mode, not the normal world representation. See G08/G17–G19.

## 5. Natural caves and constructed underground levels

![Natural cave rock surface and opening](https://media.fab.com/image_previews/gallery_images/62a0b8c9-39aa-4b34-a045-f6d3c189dcc0/c6781e8f-1b24-4450-a1fc-3ddffb6f27b0.jpg)

*Natural cave rock surface and opening — [original publication](https://www.fab.com/listings/05960f37-fce3-4d1b-8a75-0260f7de5d77). External preview only.* Look for irregular volumes, rough surfaces, natural openings and continuous material mapping.

![Procedural cave mesh inspection](https://i0.wp.com/unitycoder.com/blog/wp-content/uploads/2012/09/marching_cubes_caves_unityscript3.jpg?ssl=1&w=680)

*Procedural cave mesh inspection — [original publication](https://unitycoder.com/blog/2012/09/25/marching-cubes-javascript/). External preview only.* Technical reference for extracted 3D topology and triangle inspection, not a visual quality baseline.

![Stone dungeon passage](https://download.pakutaso.com/shared/img/thumb/AI5178186_TP_V.jpg)

*Stone dungeon passage — [original publication](https://www.pakutaso.com/en/20231200337post-49279.html). External preview only.* AI-generated concept image; use for arches, masonry, floor and light vocabulary only.

**Expected output:** real three-dimensional tunnels and chambers at different depths, physical entrances cut into terrain, continuous walkable connections, realistic surface detail, and constructed dungeons with rooms, loops, stairs and corridors. Basement, cave and dungeon interfaces share real openings and colliders. No obligatory teleport, fake dark door decal or invisible terrain cap. Verify a continuous route across an exterior mouth and streaming boundary. See G09/G19.

## 6. Semantic parts and material attribution

![Window, door and wall boundary annotation](https://www.mdpi.com/remotesensing/remotesensing-14-03848/article_deploy/html/images/remotesensing-14-03848-g016.png)

*Window, door and wall boundary annotation — [original publication](https://www.mdpi.com/2072-4292/14/16/3848). External preview only.* Research figure, illustrative of meaningful facade regions only. Scenurgy labels parts at construction/import rather than requiring computer-vision reconstruction.

**Expected output:** click any meaningful visible part (window, frame, glass, door leaf, handle, roof, stair, chair seat, bridge deck) and resolve actual geometry to its stable logical owner/key, type and material. Display debug overlays separately from final visuals. Preserve mapping across instancing, batching, LOD and restore. See G17.

## 7. PBR materials and reusable object families

![Metallic/roughness material grid](pbr-metal-roughness.png)

*Metallic/roughness material grid — [original image](https://github.com/KhronosGroup/glTF-Sample-Assets/blob/HEAD/Models/MetalRoughSpheres/screenshot/screenshot.png), Analytical Graphics, Inc., 2017, CC BY 4.0. Unmodified reference.*

![PBR velvet furniture](furniture-pbr.jpg)

*PBR velvet furniture — [original image](https://github.com/KhronosGroup/glTF-Sample-Assets/blob/HEAD/Models/SheenChair/screenshot/screenshot-large.jpg), Wayfair, LLC, 2020, CC0-1.0. Unmodified reference.*

![Ornate upholstered chair](ornate-chair.jpg)

*Ornate upholstered chair — [original image](https://github.com/KhronosGroup/glTF-Sample-Assets/blob/HEAD/Models/ChairDamaskPurplegold/screenshot/screenshot_Large.jpg), Wayfair, 2021; Eric Chadwick (models/textures), CC BY 4.0. Unmodified reference.*

![Gothic wooden throne](https://img-new.cgtrader.com/items/730943/b7cfb0ae59/throne-wooden-gothic-3d-model-b7cfb0ae59.webp)

*Gothic wooden throne — [original publication](https://www.cgtrader.com/3d-models/furniture/chair/throne-4e97e21b-df16-4d5d-a5ff-39dce863187c). External preview only.* Reference for structural and ornamental variation rather than merely recoloring a chair.

![Fantasy/science-fiction hybrid throne](https://s3.envato.com/files/646382207/_03.jpg)

*Fantasy/science-fiction hybrid throne — [original publication](https://3docean.net/item/fantasy-throne-3-game-ready-3d-model/59395092). External preview only.* Example of blending ornament, materials, silhouette and futuristic accents.

More material examples: [Khronos PBR guide](https://www.khronos.org/gltf/pbr/) and [sample asset gallery](https://github.khronos.org/glTF-Assets/).

**Expected output:** physically based surfaces with plausible metallic/roughness response, texture scale, lighting, normals and material distinctions. Furniture and object families vary geometry, proportions, construction and style under compatible parameters; a chair should still have usable support/contact parts. The hybrid example is a visual direction, not a guarantee of arbitrary combinations. See G17/G18.

## 8. Setting-specific and authored assets

![Authored PBR asset](authored-helmet.jpg)

*Authored PBR asset — [original image](https://github.com/KhronosGroup/glTF-Sample-Assets/blob/HEAD/Models/FlightHelmet/screenshot/screenshot.jpg), Public, 2018, CC0-1.0. Unmodified reference.*

![Science-fiction hangar with a ship](https://media.fab.com/image_previews/gallery_images/693e1a68-1d32-4ab5-8e66-4a9d2334d32e/a425f93b-721b-4c71-b15d-691ff6dee743.jpg)

*Science-fiction hangar with a ship — [original publication](https://www.fab.com/listings/e56926ea-a37c-40b6-8312-4930a0fba4ac). External preview only.* An example of coherent setting-specific architecture, ship silhouette, ports and material palette.

**Expected output:** the same core contracts handle historical, fantasy, contemporary and science-fiction settings. Exact authored designs retain silhouette, dimensions, approved variants and part/port bindings; generic objects remain procedural. The first release proves this with original test setting packs, not licensed franchise models. Starships, cockpits, vehicles, character designs and franchise-scale worlds are later content targets. See G05/G15/G17.

## 9. Destruction and cinematic extensions (later stages)

![Real-time partial building destruction](https://i.vimeocdn.com/video/947134126-aa0d07b5c3a1419abcc34d56b9fe668d8bdbf836a5a5874204df15a9d96fcc9d-d?f=webp)

*Real-time partial building destruction — [original publication](https://www.sidefx.com/tutorials/destruction-fx-for-realtime/). External preview only.* Observe distinct fragments, exposed interior and surviving structure. This is a later-stage visual goal, not an additional Stage 1 release requirement.

Read the destruction design in the engine plan before implementing damage. Character actions, motion, cinematography, vehicle mechanics and dynamic destruction have separate gates. Stable parts, colliders and recipes in Stage 1 support later extensions, but a picture of an explosion does not demonstrate mechanics.

## 10. How to use the gallery for implementation and review

1. Select relevant examples and document their observable attributes before writing the provider. Use original procedural outputs or authorized assets, never the external image as a billboard, skybox substitute for geometry, or fixture output.
2. Submit the public director request, capture the actual Babylon scene at fixed seed/camera/light settings, and inspect at both overview and human scale. For buildings and underground areas capture exterior and interior in the same world. For streaming test approach, entry, departure, reload and seam crossing.
3. Keep visual and diagnostic screenshots separate. Check geometry/part IDs, collider sweeps, support, connectivity, actual material descriptors and residency/provider counters against the Stage 1 oracles.
4. Reject debug-only boxes, flat colors in place of required PBR, repeated placeholder assets, inaccessible shells, fake entrances and eager background interior generation. A technically correct map without usable 3D geometry is insufficient; a pretty render without semantic/physical correctness is also insufficient.
5. Record the relevant reference, generated screenshot, seed/lock, assertions and limitations with the acceptance evidence. Use the images as visual direction, not an exact pixel-comparison oracle; reviewed **Scenurgy-generated** screenshots become regression baselines. Do not claim AAA fidelity or device performance without measurement.

## Attribution and availability

See [SOURCES.md](SOURCES.md) for local file provenance and licenses. The other images above are remote previews linked to their original publications; they are not vendored or licensed for incorporation into Scenurgy's runtime assets. If a host blocks hotlinking, open the source publication. Do not redistribute third-party models/textures or commercial screenshots without appropriate permission. The local images are unmodified documentation references, not runtime dependencies.


## P20 engine captures

These review sheets were captured in local Chromium with Babylon and software WebGL. Use them alongside the [integration checks](../GOAL_DRIVEN_MIGRATION.md#integrated-recovery-audit). Hiding enclosure faces for inspection has no effect on the generated journal.

| Comparison | Review question |
| --- | --- |
| [Original hall, joined route and cutaway](p20-crossing.webp) | Does the second publication retain the shell and banks while supplying the interior service and the new approach? |
| [Furnished floor before and after](p20-floor.webp) | Does a new seat leave the existing table and other seat in place? |
| [Occupied survey before and after](p20-occupied.webp) | Can another customer use the same supply without a duplicate? |
| [Interior near detail](p20-interior.webp) and [far detail](p20-far.webp) | Does the nested object stand on the support and leave a clear aisle in the cutaway? |
| [Recovered circulation](../../asset-packs/settlement/specialists/circulation/recovered-circulation.webp) | Are the independently committed parts still visible after recovery? |
