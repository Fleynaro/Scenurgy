# Levels · joined architectural shells

[Asset packs](../README.md) · [Vector World design](../../docs/VECTOR_WORLD_GENERATION_PLAN.md) · [Spatial contracts](../../docs/SPATIAL_LAYOUT_PLAN.md) · [Pack rules](AGENTS.md)

A level is a single architectural assembly, not a set of rooms positioned by a browser preset. The [public entry](index.ts) accepts an aggregate room/deck demand, an exact directed graph, or a mixture. Its [planner](plan/README.md) chooses missing coordinates and returns a provisional witness. Its API does not depend on an example name, camera, player permissions or saved worlds. The planner builds geometric layouts, not events or commands.

Example: request two floors and a circular hall, leaving destinations unspecified. A room or passage finish overrides only the supplied scalar keys.

```json
{
  "count": [6, 9],
  "decks": 2,
  "storey": 5,
  "branching": 0.55,
  "curvature": 0.6,
  "finish": { "pipes": 3, "abandonment": 0.25 },
  "rooms": [{ "id": "hub", "shape": "round", "width": 16, "finish": { "pipes": 0 } }]
}
```

Explicit geometry: `{"rooms":[{"id":"a"},{"id":"b"}],"links":[{"id":"elbow","from":"a","to":"b","bearing":27,"turn":-65,"profile":"square","endProfile":"round","rise":3.8,"stairs":true}]}`. Director JSON must be admitted with [decodeLevel](plan/spec.ts). No arbitrary expression or external resource names are resolved. The [unit checks](../../tests/unit/assets/levels.test.ts) exercise both population expansion and constrained cuts. Follow the [test plan](../../docs/TESTING_PLAN.md); passing these analytic checks does not certify an emitted visual surface, a live actor or a device performance gate.

## Join a custom interior module

A custom room builder leaves the opening clear in both its visual shell and collision data. Expose its finished floor centre, outward yaw, aperture profile and clear dimensions in a `Socket`. [The shared connection interface](plan/connection.ts) publishes that opening as a version 1 `levels:Passage` attachment and matches it to an independently planned corridor endpoint. Use an ordinary Levels adapter when the two outer profiles or sizes differ; never move or scale an emitted corridor to conceal a gap. Preserve the same port through every LOD.

## Use in a generated world

[Vector World interiors](../generation/interiors/README.md) consume the same shell
and connection primitives for vector-drawn rooms, passages and floor transitions.
The Models entry remains useful for editing and evaluating a standalone module or graph.

## Explore real geometry

![Compiled interiors: research bend, radial hub, abandoned stair and engineering passage](interiors.jpg)

Local Babylon / Chromium captures of intact shell output; the two rows show a 58° square-to-round adapter, a circular two-mouth hall with one iris shut, a curved ascending flight with damaged services and vines, and a straight utility spine. These are intermediate survey views, not photographs or copied reference artwork. [Shell, optical ranges, cost and LOD comparisons](shell/README.md).

Open **Models → Levels**. [The pack](gallery.ts) registers six heavy cards: Passage, Section adapter, Bulkhead, Deck connector, Hall & junction, and Connected level. Choose a preset, edit its values and select Regenerate. The first five display a single occurrence with independent geometry controls; the sixth accepts a complete editable graph under Director intent → Apply JSON. The [starting graphs](examples.ts) are ordinary documents, not modes in the planner. Change the inspection cut to 1 to restore all walls and ceilings. A closed door has physical leaves and two control pads. The inspector edits the static open state, not an animation.

- For clear apertures, split lights and tapered glazing, see [exterior sightlines](shell/README.md#exterior-sightlines). Change entry and exit width, height and profile independently. Sweep horizontally by signed angle and vertically by rise; use stairs for steeper links. Chambers can be rectangular or round; change port count and angular spacing to experiment with a T, cross, oblique fork or hub. To specify each bearing separately, use a graph.
- Shared [parameter domains](plan/spec.ts) expose 76 channels including fitted services, independent lights, guidance, pipes, metallic response and roughness, seven paint swatches plus control colour, breakage, abandonment, glazing, vines and relief. Each row lists minimum, maximum, inspector step, default and label. Packed RGB values are decimal numbers in JSON. A room or passage can override a subset of the global finish. Architecture comes from the composition, not a hard-coded style name.
- The [preset finishes](finishes.ts) are sparse, ordinary data, not runtime styles. Combine eroded beds, dressed blocks, blind recesses, glazing, medical rails, stained plaster, paving, ceiling grids and surviving mechanisms in a single graph. The profile basis, placement limits and measurable refusals are described in [planning](plan/README.md). Unspecified options use deterministic defaults or addressed choices, never a replacement showcase.

## From an excavated seam to a hospital wing

![An eroded passage and chamber, ice fissure, catacomb, cloister, dungeon, hospital, overgrown ward, glazed office, mill, apartment and chapter hall](fabric.jpg)

Each frame shows the **same shell compiler**, sampled through a Models inspector card at near detail. The rows are:

1. Limestone bend · Karst chamber · Ice fissure
2. Catacombs · Gilded cloister · Dungeon gallery
3. Hospital ward · Reclaimed clinic · Office promenade
4. Mill service floor · Apartment corridor · Gothic chapter hall

These are intact standalone modules in the local Babylon viewer, not a World or an exterior backdrop. Dark openings at the end of a passage lead to its free socket. Glazing looks out onto the viewer's empty background; a blind niche has a physical back. See [the same modules across detail levels](shell/README.md#stone-and-architectural-finishes).

Choose **Models → Levels → Passage → Hospital ward**. To convert it into a deserted passage, turn up abandonment and broken fittings, remove some glazing, then increase growth, leaf density and vine length. To make the other wall rough, set rock relief near 0.6. Neither the card nor the planner switches to a different builder. A window replaces a patch of wall, never the floor, portal or opposite wall. To change structural starts and ends, edit each section separately.

A mix not shipped as a preset: the same left bank carries alternately tapered openings, some without glass, while the right bank is excavated. The centreline remains the planner's arc, not a drawing stamped on a flat corridor.

```json
{
  "seed": 931,
  "profile": "arch",
  "finish": { "pipes": 0, "overhead": 0, "panels": 0, "portalLight": 0, "deckJoints": 0 },
  "rooms": [
    { "id": "well", "shape": "round", "height": 6, "finish": { "erosion": 0.74, "drips": 0.7 } },
    { "id": "exit", "shape": "box", "finish": { "courses": 7, "stone": 0.51 } }
  ],
  "links": [
    {
      "id": "up",
      "from": "well",
      "to": "exit",
      "run": 16,
      "turn": -42,
      "rise": 3.4,
      "stairs": true,
      "endProfile": "square",
      "finish": {
        "passageWindows": 1,
        "windowBias": -1,
        "windowTaper": 0.44,
        "alternateTaper": 1,
        "unglazed": 0.38,
        "erosion": 0.81,
        "rockSoftness": 0.75
      }
    }
  ]
}
```

## Native Models review

A complete module (retained height 1) opens inside the built geometry, following the entrance, bend and signed grade. A closed leaf is viewed from the approach side. Dark openings on the isolated modules are unconnected sockets. The layout is an ungrounded cutaway so a stage floor cannot hide the shell floor. In both modes the same shell supplies surviving diffusers, not luminous wall paint. The day sky is visible through real openings; it is not a wall texture.

[10 capture recipes](context-review.json) · 6 cards. The frames use Chromium and Babylon at 1024 × 576, HD, live lighting and the selected geometry LOD. The largest subject in this set has 12,232 triangles. The maximum observed scene draw count was 41. These are still-frame observations on a software GPU, not a device frame-rate guarantee.

These finishes follow the [local construction controls](shell/README.md#local-metre-surface-finishes), not the preset name. Compare the broad painted panels and brushed floor in Engineering spine with the interrupted limestone beds in Limestone bend and the glazed tiles in Hospital ward. The 10 images use the shared stock sampler, with zero additional texture-map bytes reported; this excludes the environment probe, sky and shadows. The sampler adds fragment work, not triangles or individual draws.

At a fixed camera, Engineering spine used 8,142 / 3,686 / 1,426 triangles and 10 / 9 / 4 draws at near / middle / far geometry with HD materials. At near geometry, all four material tiers (Eco, Standard, HD, Ultra HD) kept 635,076 geometry bytes and 10 draws. The far view drops pipe racks and small panel joints, not the wall coating or brushed deck. These are observations of this particular 18 m passage, not global limits.

From the repository root, pass a **new** output directory:

```sh
SCENURGY_REVIEW_SCOPED=1 SCENURGY_REVIEW_WIDTH=1024 node tools/provider-fixtures/asset-review.mjs review-levels asset-packs/levels/context-review.json
```

Inspect each resulting image before replacing the corresponding documentation image. The generated report records the actual camera, geometry and renderer settings. HD controls sampling and material detail independently from geometry. Only the HD captures in this section and the corresponding builder reviews use this setup. Documentation images are never model textures.

![Passage · Engineering spine · native Babylon HD](context-corridor.jpg)

**Passage · Engineering spine** · 8,142 triangles · 2 live practicals.

![Section adapter · Dock converter · native Babylon HD](context-adapter.jpg)

**Section adapter · Dock converter** · 2,550 triangles · 2 live practicals.

![Bulkhead · split door · native Babylon HD](context-gate.jpg)

#### Runtime bulkheads in Models

Use **Models → Levels → Bulkhead** for one gate or **Connected level → Independent
bulkheads** for two reused split leaves in different passage frames. Use the
asset's interaction control rather than editing the generation-time `Open` field.
That boolean now determines the preview's **initial** state. The live fraction
can be reversed or stopped without generation, and operates from the same
accepted initial geometry.

The gate has one scalar `open` owned by the child occurrence, with 90 fixed
ticks of full travel. In a layout its address is `link / <link ID> / gate`;
moving one occurrence never moves another instance or the jamb, floors,
control pads, or indicator housings. The link's finished aperture determines
the allowed contour at all three LODs. The split variant uses true left/right
leaf solids; a swing rotates around its own jamb, a shutter rigidly lifts, and
iris wedges retract individually under one control. The leaf volume contributes
front/back faces and capped edges, while accessories are independent semantic
owners that inherit the same transform. Far shutters omit intermediate decorative
ribs. Shape and placement are stable across LOD. Cutaways intentionally retain
only outputs whose owners survived clipping.

![Actual Babylon Gallery capture: split gate closed, then open in the same instance](context-gate-runtime.jpg)

These are renderer mechanisms, not Havok or World commands. The leaves are
omitted from the Gallery's static contact envelope so it cannot expose a stale
closed panel. Persistent/signed World editions still build the original static
doors and are unchanged. The preview does not generate concealed storage
pockets, dynamic navigation or button-driven World events. A shutter is a
rigid lift (not a simulated roll-up curtain) and the iris is a radial slider.

**Bulkhead · split door** · 420 triangles · 2 live practicals.

![Deck connector · Bridge climb · native Babylon HD](context-stairs.jpg)

**Deck connector · Bridge climb** · 4,252 triangles · 2 live practicals.

![Hall & junction · Observation drum · native Babylon HD](context-chamber.jpg)

**Hall & junction · Observation drum** · 8,454 triangles · 2 live practicals.

![Connected level · Independent bulkheads · native Babylon HD](context-layout.jpg)

**Connected level · Independent bulkheads** · 12,232 triangles.

![Passage · Limestone bend · native Babylon HD](context-karst.jpg)

**Passage · Limestone bend** · 6,112 triangles.

![Passage · Hospital ward · native Babylon HD](context-ward.jpg)

**Passage · Hospital ward** · 5,060 triangles · 2 live practicals.

![Hall & junction · Gothic chapter hall · native Babylon HD](context-chapter-hall.jpg)

**Hall & junction · Gothic chapter hall** · 6,872 triangles.

![Hall & junction · Panoramic orbit · native Babylon HD](context-panorama.jpg)

**Hall & junction · Panoramic orbit** · 7,768 triangles · 2 live practicals.

## Bounded surface damage in Models

**Flight mode → Enable damage** is available on the six Levels cards, including
a connected layout. The [stock writer](shell/fracture.ts) uses each solved
module's own finish and the original contact ranges of the displayed LOD.
A recess consumes part of the virtual thickness of an enclosing wall, floor
or ceiling. Its lining remains closed even on repeated edits; an adjacent
passage is not replaced by a wall. Door leaves, glazing and small fittings
are distinct from the enclosing sheet. The assembly stays anchored.

This opt-in, local visual state does not edit traversal, physics or a signed
World recipe. The World worker requests the ordinary projection. Both paths
carry the same [exposed finish](shell/README.md#local-metre-surface-finishes)
per draw; stage lighting and the presentation tier are not saved geometry. See [structural probes](../../tests/integration/assets/structure-fracture.test.ts)
and [Vector interior integration checks](../../tests/integration/vector-interiors.test.ts).

### Live lighting

After building, drive the normalized `brightness` action for the selected
module's `overhead` or `guides` bank. A corridor can dim while adjacent rooms
stay lit. The two (at most) inspection lights follow their actual diffuser,
not a nearby mesh. Door buttons still operate the door. Clipped, broken or
unlit strips have no synthetic switch. Long runs split every 128 owners; in
exceptionally large layouts the 128-control budget reserves practical lights
first and leaves surplus strips at their authored output. This does not rewrite
the signed layout or add a point light for every luminous strip.
