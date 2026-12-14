# Browser client

[Applications](../README.md) · [World generation architecture](../../docs/VECTOR_WORLD_GENERATION_PLAN.md)

Open **New world** from the main menu. The [map editor](generation/README.md)
is the client entry for world generation. It accepts a geometric requirements
map or a seed alone, submits bounded page requests to dedicated workers and
displays the admitted result in Babylon. Export a map to resume editing it
later; it is not an archive of runtime World state.

| Entry                        | Purpose                                                                    |
| ---------------------------- | -------------------------------------------------------------------------- |
| [Home](index.html)           | Renderer-free menu and device appearance settings.                         |
| [New world](generation.html) | Draw, generate, inspect and fly through a generated world.                 |
| [Asset Browser](models.html) | Inspect independent native builders, their presets, outfits and movements. |
| [Games](games/README.md)     | Start an isolated game with a vehicle or an exterior vector map.           |
| [Engine preview](probe.html) | Reference physics, material and worker diagnostics.                        |
| [Studio](studio.html)        | Isolated native assets and reference probes.                               |

The [shell](ui/README.md) keeps native browser links and loads the editor as a
separate document. [Generation](generation/README.md) owns its draft,
request gateway, worker protocol and view lease. It delegates construction to
the [generation pack](../../asset-packs/generation/README.md), rather than
installing layouts or builders in the shell.

[Shared compute](compute/README.md), [asset projection](assets/README.md),
[rendering](rendering/README.md), [optics](perception/README.md),
[physics](physics/README.md) and [player controls](player/README.md)
provide bounded, domain-independent infrastructure. A renderer may observe
only what its resource lease supplies and cannot mutate World facts.
[IndexedDB checkpoint storage](world/README.md) remains a separate API for
authorized runtime journals, not a form of map import or export.

[Runtime notes](runtime-notes.md) describe the deployed client entries.
