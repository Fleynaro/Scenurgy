# Atlas setting pack

[First-party packs](../README.md) · [Setting-content decision](../../docs/adr/0002-setting-content-and-first-generator.md) · [Authored asset contract](../../docs/BUILDER_ARCHITECTURE_PLAN.md#43-authored-designs-and-permitted-variation)

Atlas is an original setting for the first generator's authored-content fixtures. The setting owns the Kestrel courier design, its named Kestrel One subject and the allowed appearance variants. A repeated design can instantiate distinct ships. A named subject must bind once within the authorized continuity.

[Kestrel courier](courier/README.md) documents the fixed geometry, artifact source and static interfaces. The [manifest](index.ts) authorizes the Kestrel design and Kestrel One in the Atlas setting. The asset registry resolves the pack before it opens the provider. The pack's authorship and resource pins remain independent of the renderer and World timeline authority. Cross-setting guests, named-instance commitment and the complete B15 matrix remain separate verification work.

## Model gallery

[Kestrel](courier/gallery.ts) offers survey and rescue liveries at both shipped model levels. Each selection imports the hash-verified GLB through the pack provider. The [gallery entry point](gallery.ts) keeps these examples local to the viewer.

[Worker registrations](worker-assets.ts) pair the exact supported manifest editions with local executable providers for static verification and committed mesh reconstruction. See the [SDK installation contract](../../packages/asset-sdk/README.md).
