# Base pack

[First-party packs](../README.md) · [Asset SDK](../../packages/asset-sdk/README.md) · [Builder responsibilities](../../docs/BUILDER_ARCHITECTURE_PLAN.md#2-provider-responsibilities-and-granularity)

The base pack supplies pure construction helpers shared by independently delivered provider packs. It accepts explicit parameters and local frames and returns SDK buffers. It has no renderer, current scene or mutable state. The [geometry helpers](geometry/README.md) explain the implemented bevel and material mapping contract. This helper is not a registered object provider. Shared PBR materials and linked registry metadata are later base pack operations.

## Model gallery

[Beveled box](geometry/gallery.ts) exposes the three extents, relative corner radius and tessellation count. A zero radius gives sharp stock. The [gallery entry point](gallery.ts) keeps these examples local to the viewer.
