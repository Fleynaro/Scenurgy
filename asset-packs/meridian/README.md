# Meridian setting pack

[First-party packs](../README.md) · [Tidemark courier](courier/README.md) · [Setting-content decision](../../docs/adr/0002-setting-content-and-first-generator.md)

The [manifest and public link](index.ts) define a second original setting. The unqualified word `courier` resolves to Meridian's own class here, even with the Atlas pack in the same lock. A fully qualified name does not override the host setting. This pack does not authorize guests or operate a World journal. The caller supplies a per-LOD byte reader; the registry verifies the manifest and the importer verifies actual artifact bytes.

## Model gallery

[Tidemark](courier/gallery.ts) offers postal and harbor lacquer at both shipped model levels. Each selection imports the hash-verified GLB through the pack provider. The [gallery entry point](gallery.ts) keeps these examples local to the viewer.

[Worker registrations](worker-assets.ts) pair the exact supported manifest editions with local executable providers for static verification and committed mesh reconstruction. See the [SDK installation contract](../../packages/asset-sdk/README.md).
