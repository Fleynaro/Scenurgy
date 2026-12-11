# First-party asset packs

[Engine root](../README.md) · [Asset SDK](../packages/asset-sdk/README.md) · [Stage 1 starter catalog](../docs/STAGE_1_WORLD_GENERATOR_PLAN.md#starter-builder-catalog-mandatory)

The [model library](../apps/client/gallery/README.md) discovers a separate trusted `gallery.ts` entry in each installed pack. Each builder owns its parameter examples. [Base](base/gallery.ts), [interior](interior/gallery.ts), [nature](nature/gallery.ts), [settlement](settlement/gallery.ts), [Atlas](atlas/gallery.ts), [Meridian](meridian/gallery.ts) and [Star Wars](star-wars/gallery.ts) currently export renderable previews. Keep these optional imports outside the generation registry.

These workspaces own reusable procedural content and authored resources. Engine code consumes the public SDK and registers only explicitly authorized pack exports. Packs do not depend on a live World, client view or renderer. The [base pack](base/README.md) supplies reusable geometry and will hold shared surface recipes. The [interior pack](interior/README.md) supplies local furniture construction. The [Atlas pack](atlas/README.md) supplies a setting-scoped original courier with immutable model pins. Further packs will expose focused layout and regional providers through the same contracts.

The [Meridian pack](meridian/README.md) supplies a second, independently pinned civilian courier with its own setting-scoped alias.

The Star Wars pack supplies three configurable capital ships. Arclight has a split prow, Venator has twin bridges, and the Providence-class Invisible Hand has a tall command spire above a hull pierced by a lateral hangar. Each provider produces the setting’s `star-wars:Cruiser` type and serves both the model library and the runtime registry. [Star Wars pack](star-wars/README.md) · [Arclight builder](star-wars/cruiser/README.md) · [Venator builder](star-wars/venator/README.md) · [Invisible Hand builder](star-wars/invisible-hand/README.md)

The [nature pack](nature/README.md) owns deterministic environment construction. Its first terrain kernel samples frame-space relief independently of chunk completion order.

The [settlement pack](settlement/README.md) owns bounded single-frame ground-route alignment, including full-width protected areas and fixed approach headings.
