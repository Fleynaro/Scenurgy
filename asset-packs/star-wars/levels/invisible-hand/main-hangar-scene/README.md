# Invisible Hand · Main Hangar

[Ship interiors](../README.md) · [Structural hangar](../main-hangar/README.md) · [Flight deck kit](../main-hangar-deck/README.md)

Open **Models → Star Wars → Levels → Invisible Hand · Main Hangar**, or `/models.html?model=star-wars%2Finvisible-hand-main-hangar-scene`.

This editable assembly uses independent providers rather than one preassembled mesh. The structural room owns the pressure shell, its blue flight aperture and real crew entrances. The flight deck owns flush runway markings and actual aircraft, ground-tool and utility support sites. The [service equipment](../../../props/invisible-hand/hangar-equipment/README.md) owns individually mountable cranes, manipulators, cylinders, tanks, fans and cable harnesses.

## Babylon HD inspection

![Main hangar with individually mounted craft](../../review/hand-main-hangar-scene.jpg)

1536 × 864 · [Camera and preset](../../review.json) · [Lighting, materials and measured costs](../../review/README.md)

## Babylon.js previews

![Flight deck with a view through the open flight aperture](flight-bay.jpg)

[Parked craft and service equipment](parked-craft.jpg) · [Cutaway survey](survey.jpg) · [MTT fore close-up](mtt-close-up.jpg) · [Revised MTT rear](mtt-rear.jpg)

These images render the procedural geometry; the survey uses a cutaway, and the inspection lighting intentionally favors visibility over film lighting.

## References and presets

- **Episode III · Parked craft** uses the two [Eta-2 fighters](../../../spacecraft/ships/eta-2-jedi-starfighter/README.md), one builder with separate yellow and red liveries, and the brown [MTT](../../../vehicles/ground/mtt/README.md) recognized in the hangar background. See [Lucasfilm’s episode story gallery](https://www.starwars.com/films/star-wars-episode-3-revenge-of-the-sith-story-gallery), [behind-the-scenes prop gallery](https://www.starwars.com/revenge-of-the-sith-behind-the-scenes) and the [licensed Invisible Hand model’s instructions](https://www.lego.com/en-us/service/buildinginstructions/75377).
- **Battle Over Coruscant · Hangar** adds the bronze [Vulture Droid](../../../spacecraft/ships/vulture-droid/README.md), based on the supplied close-up and [Databank](https://www.starwars.com/databank/vulture-droid). The [map artist’s notes](https://macemadunusus.artstation.com/projects/OoD8Ry) distinguish additional cover objects from the film. Positions, dimensions and paint wear are editable interpretations, not a canonical as-built survey.
- **Shut-down survey** removes parked craft, physically shuts the flight opening, exposes two sides of the assembly and fits a genuine corridor from the existing transfer kit.
- The optional [R2-series astromech and B1](../../../props/droids/README.md) are independent static models.

## Composition

Use `buildMainHangarScene(lod, { hangar, deck, parking, eta, openCanopies, equipment, equipmentMotion, droids, approach })`. A parking order has `id`, `craft`, `berth` and `heading`, with optional `scale` and `livery`. For example:

```json
[
  {
    "id": "parked-jedi",
    "craft": "eta-2",
    "berth": { "bank": "port", "index": 1 },
    "heading": 190,
    "livery": "obi-wan"
  }
]
```

The bank order is aft to fore. You can use a named berth for an exact attachment. The full-size MTT remains selectable independently; the small parked instance uses an explicitly admitted scale. Adjusting the hangar or its deck does not silently move a vessel to another incompatible berth. Unknown or occupied berths, conflicting envelopes and mismatched mounts fail before publication.

The composer resolves a producer’s part-local port through its own hierarchy before matching the mounted position and orientation. It samples the actual flight deck contact geometry under each support. Native corridor profiles are fitted at real cut-throughs; a station behind the far end requires another declared mount. The survey hides only render ranges while physical outputs remain intact. The blue field and optional star background are visual, not solid. The closed shutter has solid contact. PBR finish channels and procedural wash are not dynamic per-fixture Babylon lights.

Run the focused `invisible-hand-hangar-placement`, `invisible-hand-hangar-approach` and `invisible-hand-main-hangar-scene` tests for edited placements, actual clearance, published slot and collider ownership, both independent Levels entrance seams and cross-LOD invariance. Rendering, pathfinding and World publication are separate concerns.

## Fitted service motion

**Animate service equipment** (`equipmentMotion`) is off by default.
When enabled, each installed arm keeps its own joints and each visible
impeller its own angular phase. A rig is absent when `equipment` is off.
See the [joint and contact contract](../../../props/invisible-hand/hangar-equipment/README.md#live-rig).
The reference Near preset with service lighting bound used 395 worker
draws with static fittings and 551 with motion, at the same triangle count.
The physical survey still describes the initial installation, not a live
navigation mesh.
