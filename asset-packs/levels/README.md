# Levels · joined architectural shells

[Asset packs](../README.md) · [Director freedom](../../docs/GOAL_DRIVEN_GENERATION_PLAN.md) · [Spatial contracts](../../docs/SPATIAL_LAYOUT_PLAN.md) · [Pack rules](AGENTS.md)

A level is a single architectural assembly, not a set of rooms positioned by a browser preset. The [public entry](index.ts) accepts an aggregate room/deck demand, an exact directed graph, or a mixture. Its [planner](plan/README.md) chooses missing coordinates and returns a provisional witness. Its API knows nothing about individual example names, camera poses, player permissions or saved worlds. The solver does not publish events or infer permission to replace existing assets.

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

## Generate a complete World

Choose **World → Ready-made examples → Meridian observatory → Generate world**, or choose **World type → Levels** and edit the graph directly. [Actual restored interiors, controls and a custom design](../../apps/client/player/capabilities/levels/README.md) · [Publication, limits and read-only recovery](world/README.md). Models and World share their compiler but only World publishes and saves an assembly.

## Explore real geometry

![Compiled interiors: research bend, radial hub, abandoned stair and engineering passage](interiors.jpg)

Local Babylon / Chromium captures of intact shell output; the two rows show a 58° square-to-round adapter, a circular two-mouth hall with one iris shut, a curved ascending flight with damaged services and vines, and a straight utility spine. These are intermediate survey views, not photographs or copied reference artwork. [Shell, optical ranges, cost and LOD comparisons](shell/README.md).

Open **Models → Levels**. [The pack](gallery.ts) registers six heavy cards: Passage, Section adapter, Bulkhead, Deck connector, Hall & junction, and Connected level. Choose a preset, edit its values and select Regenerate. The first five display a single occurrence with independent geometry controls; the sixth accepts a complete editable graph under Director intent → Apply JSON. The [starting graphs](examples.ts) are ordinary documents, not modes in the solver. Change the inspection cut to 1 to restore all walls and ceilings. A closed door has physical leaves and two control pads. The inspector edits the static open state, not an animation.

- For clear apertures, split lights and tapered glazing, see [exterior sightlines](shell/README.md#exterior-sightlines). Change entry and exit width, height and profile independently. Sweep horizontally by signed angle and vertically by rise; use stairs for steeper links. Chambers can be rectangular or round; change port count and angular spacing to experiment with a T, cross, oblique fork or hub. To specify each bearing separately, use a graph.
- Shared [parameter domains](plan/spec.ts) expose shared channels including fitted services, independent lights, guidance, pipes, metallic response and roughness, seven paint swatches plus control colour, breakage, abandonment, glazing, vines and relief. Each row lists minimum, maximum, inspector step, default and label. Packed RGB values are decimal numbers in JSON. A room or passage can override a subset of the global finish. Architecture comes from the composition, not a hard-coded style name.
- The primary artwork is technical. Masonry is a second vocabulary study, not a finished historical collection or natural cave generator. The profile basis, placement limits and measurable refusals are described in [planning](plan/README.md). Unspecified options use deterministic defaults or addressed choices, never a replacement showcase.
