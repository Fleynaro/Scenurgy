# Jedi Temple Hangar · cargo case

## Original HD inspection (before close-up tooling)

![Metal case with a recessed pull and paired brass latches](../../hd/jedi-temple-cargo-case.jpg)

**Jedi Temple · Hangar cargo case** · LOD 0 · 168 triangles · 6 draw calls in this view.

[Capture settings](../../hd-review.json) · [HD rendering notes](../../README.md#hd-inspection)

<!-- End of HD inspection -->

[Room](../README.md) · [Builder](index.ts) · [Fields](../controls.ts)

![Slate transit case and shallow ochre case, actual Babylon captures](presets.jpg)

Use `jedi-temple-cargo-case` or `buildTempleCargoCase(lod, edits)`. This is a descriptive name for a supply case in the reference, not a canonical vehicle model. Its independent top and sole use opposed `cargoSeat` normals at finished height and Y=0. In a room the same emitter stamps tiers at multiples of the checked height in the common material writer. One box per case supplies its conservative physical contact; grip hardware is visual, not an opening mechanism.

- `caseWidth`, `caseDepth`, `caseHeight`: X, Z, Y box dimensions in metres. `cap`: fraction reserved for the lid. `inset`: front and back grip panel width fraction. `clasps`: number of catches on each face.
- `panels`, `ribTint`, `brass` edit lid, body and clasps. `trim`, `wear` edit metal polish and near aging. At `lod` 1 pins disappear; at 2 the shell, lid and panels remain, but no grasp or latch hit is invented for omitted features.

[Capture setup](../README.md#reproduce): eye (2.4, 2.1, −3.5), target (0, .61, 0) and FOV .52 rad for slate, (0, .38, 0) and .43 rad for ochre.

**Models interactions.** Standalone inspection constructs a real five-panel
liner, paired hinge barrels and an operable lid. Only the lid moves, revealing
the cargo volume; latches and the case remain fixed. The original stacked room
fixture and its conservative solid contact are unchanged.

## Inspection geometry

Choose **Geometry** independently of material resolution and distance.
Standard (the default) replaces the old flat cover and box grips with a folded
shoulder, a sealing strip, a raised stack seat, clipped guard panels, paired
latch plates and a real pull with clearance underneath. High adds a lid liner,
stiffeners, collars, recessed channels and armoured corner shoes. Ultra adds
retainers, fasteners, grip texture and individual placard marks. These are
modelled parts, not lighting baked into the paint. The hinge owns the entire
moving lid; the catches and side grips remain on the liner.

Slate transit case, inspection mesh triangles (before runtime partitioning):

| Geometry | Near | Mid | Far |
| --- | ---: | ---: | ---: |
| Eco | 240 | 192 | 120 |
| Standard | 1,628 | 192 | 120 |
| High | 2,612 | 1,628 | 120 |
| Ultra | 3,428 | 2,612 | 120 |

The six-clasp Ultra case at minimum dimensions uses 4,804 triangles,
six coating batches and 279,768 bytes for positions, normals and indices.
The LOD 2 case retains its working lid without paying for the latches.

![Identical Babylon lighting: Eco, Ultra and open lid on Ultra](geometry-quality.jpg)
