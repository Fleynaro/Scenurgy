# Browser asset preparation

[Parent overview](../README.md)

Routes build and reconstruction work through the compute layer without importing concrete pack internals. Preview requests and committed-world requests have different authority.

**Entry point:** [preview/asset-preview-protocol.ts](preview/asset-preview-protocol.ts). See the Studio and static-probe cases for the worker-to-Babylon boundary.

Submodules: [preview](preview/README.md), [committed](committed/README.md).
