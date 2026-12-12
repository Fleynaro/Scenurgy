# Modular Character, Wearable and Equipment Architecture

Status: approved implementation direction; implementation pending.
Target branch: `feature/modular-character-equipment`, based on `stage-1/world-generator`.

## Product goal

A character is an independently generated, persistent actor appearance with a stable humanoid/non-humanoid rig contract. Clothing, armor, accessories, backpacks, tools and cosmetic attachments are independently authored asset-pack providers. A composition layer equips any compatible item on any compatible character without importing or knowing the implementation of either provider.

The system must support arbitrary combinations rather than a finite list of character presets. "Any character" means the architecture admits new rigs, species, body morphs, item categories, slots, materials and pack providers without editing existing pack-specific code. Physical fit still depends on declared compatibility, geometry and authored fitting data; unsupported combinations must produce actionable diagnostics, not silently intersecting meshes.

## Non-negotiable boundaries

- `characters` owns body generation, face, species morphology, skeleton/rig definitions, skin materials, and its existing basic wardrobe/accessory providers during migration.
- A new shared runtime/SDK contract owns wearable definitions, slot metadata, rig binding, fit/morph adaptation, layering, coverage, attachment graphs, conflict resolution, composition and preview state. It must not import concrete asset packs.
- New independent packs own themed catalogs and geometry: `wardrobe` (general clothing), `star-wars` (franchise-specific armor/costumes), and future packs such as `medieval`, `military`, `cyberpunk`, `scifi`, etc. Packs depend only on shared contracts and generic SDK primitives.
- The existing character wardrobe remains available and is migrated into the same wearable contract as the built-in/basic catalog. Preserve public APIs, recipes, historical manifests/digests and saved-world compatibility.
- No pack-to-pack dependency. Catalog discovery is manifest/registry driven; cross-pack composition occurs only through shared contracts.
- Keep gameplay inventory/equipment ownership and authoritative World state outside visual builders. The wearable composer consumes an admitted appearance/equipment recipe and produces deterministic visual construction.

## Runtime concepts and contracts

### Character appearance target

Expose a versioned `CharacterAppearanceTarget` containing:
- stable character instance ID and body recipe identity;
- rig family/version and named bone map (including aliases and retarget metadata);
- normalized body morph channels and their supported ranges;
- species morphology profile, appendage map and exclusion/clearance volumes;
- body surface/material regions and semantic part identities;
- body dimensions/measurements, coordinate frame, scale and bind pose;
- declared attachment sockets and supported wearable capabilities.

Do not make every item depend on the HumanBuilder. Rig adapters translate supported rigs into canonical semantic landmarks and bone/socket names. A non-humanoid character may expose a different rig family and compatibility profile.

### Wearable definition

Each wearable provider declares:
- stable provider/item IDs, version, category, tags, rarity/theme metadata and parameter schema;
- occupied slots, sub-slots, layer, priority and exclusivity groups;
- required capabilities, compatible rig families/species profiles, explicit exclusions and optional adapters;
- body coverage map, hide/replace body regions and clipping/clearance requirements;
- bind mode: skinned-to-rig, rigid socket attachment, simulated accessory, or composed hybrid;
- anchor/socket definitions, bone weights or transforms, rest offsets, scale rules and orientation;
- body morph response, fitting profile, size/ease controls and per-region adaptation;
- material slots, PBR controls, decals, colorways, wear/damage/dirt/wetness controls;
- semantic hierarchy and stable part IDs, optical/substance metadata and interaction tags;
- LOD0/1/2+ geometry recipes and truthful budgets;
- optional physics/collision, cloth/hair secondary-motion descriptors and cleanup ownership.

### Slot and layering model

Use extensible, data-defined slot IDs rather than a closed enum. Ship a useful canonical vocabulary:
- head: scalp, face, eyes, ears, neck, headwear, helmet, eyewear, face-covering;
- torso: undershirt, shirt, chest, torso-armor, outerwear, cloak, shoulder-left/right, chest-rig;
- arms: upper-arm-left/right, forearm-left/right, elbow-left/right, wrist-left/right, gloves, hand-left/right;
- waist: belt, pelvis, hip-left/right, holster-left/right, utility;
- legs: underwear, trousers, thigh-left/right, knee-left/right, shin-left/right, leg-armor;
- feet: socks, footwear-left/right, boots, spurs;
- back: backpack, jetpack, cape, back-mounted-tool, weapon-holster;
- accessory: earrings, necklace, bracelet-left/right, rings, watch, badge, visor, communicator;
- carried/held: hand-left/right, two-handed, slung, tool mount.

Slots are metadata with parent/child relationships, side, anatomical region, allowed layer ranges, default transform/anchors, stacking policy, capacity, visibility and compatibility tags. Packs can register new slots or aliases. Aliases must resolve to canonical IDs without duplicate semantics.

Layers are independent from slots: skin/underlayer/base/mid/outer/protective/armor/accessory/attachment. Multiple items may occupy a slot only when slot capacity and stacking rules allow it. Conflict resolution must be deterministic and explain why an item was rejected, hidden, replaced or layered.

### Outfit composition

A versioned `OutfitRecipe` references character appearance plus a list of wearable provider pins, item IDs, parameters, color/material overrides, target slots and stable instance IDs. It supports:
- equipping, unequipping, replacing, moving, duplicating and layering items;
- presets/sets as convenience recipes, never as hard-coded character variants;
- per-item and per-material overrides;
- deterministic admission/validation and serialization;
- compatibility reports with warnings/errors and actionable alternatives;
- save/load and migration without changing character body identity.

Composition stages: resolve provider pins -> decode parameters -> validate capabilities/slots -> resolve conflicts -> calculate body morph/fitting -> bind/retarget -> compute coverage/body visibility -> build requested LOD -> emit semantic/optical metadata -> return composed preview/render payload. Build only requested LOD and avoid unnecessary high-detail intermediates.

## Fit and visual quality

The system must not promise physically perfect fitting from only a generic scale transform. Provide layered fitting strategies:
1. rig skinning for deforming garments;
2. landmark-driven body fitting and per-region ease for structured garments;
3. authored morph deltas / corrective shapes for known body morph channels;
4. generic procedural offsets for compatible body profiles;
5. explicit compatibility constraints and adapter providers for exceptional anatomy.

Support body shape, height, fat, muscle, limb proportions, breast/chest shape, shoulder/hip width, head size, tail/horns/wings and other species morphology through declared channels. Clothing declares which channels it follows, compensates or excludes. Use clearance volumes and deterministic clipping diagnostics. Do not hide arbitrary body geometry unless coverage metadata explicitly identifies the covered region. Preserve semantic identity across LODs and rebuilds.

Provide cloth secondary motion as an optional runtime capability with bounded mobile-friendly simulation and deterministic fallback. Do not make visual garment generation depend on a specific animation pack; consume canonical rig/pose interfaces.

## Parameter design

All providers expose typed, grouped parameter schemas with units, ranges, defaults, constraints, dependencies and documentation. Common groups:
- silhouette/fit: size, ease, looseness, length, width, taper, oversize, compression, fit profile;
- construction: panel count, seams, stitching, piping, hems, folds, pleats, padding, reinforcement, fasteners;
- style: era, culture/style family, cut, collar, neckline, sleeves, cuffs, closures, pockets, vents, lining;
- materials: fabric/substance, roughness, metallic, sheen, weave/normal scale, thickness, opacity/transmission, layered materials;
- appearance: primary/secondary/tertiary colors, pattern, trim, insignia, decals, emissive accents;
- condition: wear, dirt, dust, mud, scratches, tears, fading, wetness, burn/damage;
- function: armor coverage, protection class metadata, storage/pocket configuration, attachment points, utility modules;
- accessories: attachment count, placement, orientation, size, material, variants.

Specialized builders add many meaningful domain parameters. Example stormtrooper armor: armor completeness, helmet variant, visor/lens tint, respirator details, chest control layout, shoulder/bicep/forearm/thigh/shin plate profiles, undersuit visibility, belt/pouch configuration, pauldron, weathering, battle damage, unit markings, colorway and accessory loadout. Keep geometry parameters distinct from cosmetic/material controls.

## Asset Browser / Character Studio

Extend the existing asset browser rather than creating a disconnected editor:
- character workspace creates/selects a character, chooses species/body/face/morphs and displays a persistent live preview;
- wearable catalog filters by pack, category, slot, layer, tags, compatibility, style and search;
- selecting a clothing/armor/accessory builder opens its parameter inspector while the selected item is shown on the active character, not as an isolated floating model;
- slot panel shows occupied/available slots, layer order, conflicts, hidden body regions and attachment hierarchy;
- drag/drop or click-to-equip, remove, replace, reorder layers, duplicate accessories and save outfit presets;
- per-item parameter editing and global material/color overrides;
- multiple camera views (front/back/left/right/three-quarter), orbit, zoom, close-up, neutral pose and animation preview;
- diagnostics overlay for clipping, penetration, gaps, bad weights, unsupported rig/morph, slot conflict and missing semantic mappings;
- deterministic seed/recipe controls, reset/undo/redo and export/save;
- render LOD selector and debug overlays for rig, bones, sockets, skin weights, body regions and semantic parts.
- selecting an item in the generic asset browser should open it on a compatible default character/last selected character in the Character Studio context. Never preview wearable geometry floating alone when a character target is available.

The preview must use the same public composition API as runtime; do not create a separate gallery-only fitting implementation.

## Testing and evidence gates

- contract/schema tests: invalid slots, aliases, versions, provider pins, unsupported capabilities and migration;
- composition tests: layering, slot capacity, conflict priority, deterministic recipes and save/load;
- compatibility matrix across human and representative alien morphs/body extremes, plus at least one non-human rig adapter fixture;
- fitting tests for tight/loose garments, armor, helmets, footwear, gloves, backpacks, capes and multi-item combinations;
- semantic/optical picking tests for item subparts, coverage and LOD identity;
- geometry tests for clipping/penetration/gaps and stable bounds;
- worker/transfer/resource cleanup and bounded performance tests;
- browser integration tests for selecting a character, equipping items from multiple packs, editing parameters and saving/reopening an outfit;
- visual snapshots from front/back/side/three-quarter and close-up at LOD0/1/2. Inspect actual rendered output; screenshots alone do not prove fit if camera coverage is insufficient.

Acceptance scenes must include: human + stormtrooper armor; alien with horns + helmet compatibility rejection or adapter; tail-bearing species + back/leg garments; oversized/muscular/fat body extremes; glasses + headwear + helmet slot conflicts; backpack + cape stacking; layered shirt/jacket/armor; mixed wardrobe and Star Wars pack outfit. Record known unsupported combinations honestly.

## Implementation sequence

1. Inspect SDK contracts, current human builder/wardrobe, species morphs, asset manifest pinning, asset browser routes/state and rendering/worker architecture. Write an ADR and update PROJECT_ISSUES.md with stable issue IDs.
2. Design and implement versioned wearable/slot/rig/fit/composition contracts in the correct shared package; add migration adapters and compatibility tests.
3. Extract existing basic clothing/accessories into wearable providers while retaining them in the characters pack and preserving old recipe behavior.
4. Implement generic composition runtime, fitting pipeline, coverage, diagnostics, deterministic serialization and worker ownership.
5. Implement Character Studio in the existing asset browser with live on-character wearable previews and parameter inspectors.
6. Add independent `wardrobe` pack with a broad, parameterized baseline catalog.
7. Add Star Wars stormtrooper armor as a separate wearable provider in `star-wars`, including helmet, modular plates, undersuit, belt, boots, gloves and configurable accessories.
8. Add representative cross-pack visual fixtures, inspect renders, fix fit/clipping, document limitations and update issue register.
9. Run focused unit/integration/browser checks locally, then broader checks; commit and push logical milestones promptly.

## Definition of done

A user can create a character of a supported species, select independent wearable items from at least two asset packs, equip and layer them through the Asset Browser, change extensive item parameters, inspect the composed character from multiple views, receive useful compatibility/fit diagnostics, save and reload the outfit, and obtain the same result through the runtime composition API. The stormtrooper example must be a modular wearable set, not a monolithic character model. All code follows repository and asset-pack AGENTS.md requirements, including English mathematical comments, detailed semantic annotation, genuine LODs and visual verification.
