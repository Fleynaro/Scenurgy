# Atlas Kestrel courier

[Atlas pack](../README.md) · [Vector World design](../../../docs/VECTOR_WORLD_GENERATION_PLAN.md) · [Visual reference gallery](../../../docs/images/README.md#8-setting-specific-and-authored-assets)

The original Kestrel is an asymmetric civilian courier. The local asset is 10 m long along Z, 4 m wide along X and 3 m tall along Y. Positive Z is the nose. Landing feet meet the Y=0 plane. The raised offset canopy, the long port freight sponson, the short starboard pod and the two aft drive housings keep the class identifiable from multiple directions.

The [native-authorship tool](../../../tools/write-courier-glb.ts) encodes manually laid out sections into fixed embedded GLB geometry. The tool owns the original section coordinates. The runtime consumes the pinned bytes, keeps actual part transforms and applies only the approved appearance choices. A coarse source representation retains the extremal stations and all durable parts.

[AtlasCourierProvider](provider.ts) accepts the exact `atlas:kestrel-v1` design. The optional `livery` is `survey` by default or `rescue`. The livery changes enamel and cargo appearance only. Seed and feature changes preserve authored geometry, collider policy, ports and part identities. The host constructs the stateless provider with the exact pack digest and a per-level artifact reader. The browser uses a [bounded bundle reader](bundled-source.ts). The runtime verifies the resource digest and the [approved part hierarchy](design.ts) before installing any resulting geometry.

The GLB hull is the asset root. Thirteen rigid parts are read from the artifact and matched against authored translations and construction material slots. The three landing feet expose underside point contacts on the preserved Y=0 patches. A static docking port on the collar uses an outward +X frame. The dark canopy is an opaque exterior surface in this static edition. The GLB supplies visual geometry. The sidecar owns distinct solid box collision approximations, declared nominal landing loads and a pinned whole-body fracture recipe. Runtime collision, load distribution, fracture, flight controls, interiors and moving mechanisms remain separate capabilities.

| Representation                | Original model bytes | Geometry bytes | Triangles |
| ----------------------------- | -------------------: | -------------: | --------: |
| [Reference](kestrel-near.glb) |              116,624 |        105,768 |     1,356 |
| [Coarse](kestrel-far.glb)     |               53,132 |         42,120 |       540 |

The near file resolves curved section corners. The far file uses the corresponding chords and omits selected intermediate longitudinal stations while preserving the exact outer envelope, every durable part and every interface. The coarse recipe declares 0.42 m as its local deviation bound. The integration test samples the actual near vertices against their matching coarse triangles. The worker reserves the source bytes, hash verification copy and decoded geometry together. A mismatched artifact, incompatible design or invalid livery fails before it can become visual evidence.

Run `npm exec vitest run tests/integration/assets/kestrel.test.ts` for scoped metadata, measured extent and docking position, three landing contacts, slot and silhouette checks across LOD, approved variants and a wrong-source negative control. Run `npm run test:browser -- --grep "reviews the pinned original Atlas courier"` for the Studio camera fixture and hull attribution. The [Vector World design](../../../docs/VECTOR_WORLD_GENERATION_PLAN.md) records the actual review.

## Models interaction

In Models → Interactions, **Canopy inspection** raises the separate opaque glazing by up to 52° about the aft cross-section. The sealed hull remains visible below it. This is a retained inspection pose, not a boarding opening, an interior, or a change to the installed World body.

[Retained geometry checks](../../../tests/integration/assets/courier-interactions.test.ts) use the shipped binaries at both detail levels and in both finishes, including return to the exact starting pose.

## Gallery reference

![Kestrel courier: actual Models capture](gallery-reference.jpg)

Default editable preview rendered in Chromium/SwiftShader (`/models.html?model=atlas%2Fkestrel`): 1,356 display triangles. This is reference imagery, not a mobile measurement.

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Kestrel courier · Survey flight**

![Kestrel courier, Survey flight, rendered in the asset inspector](../previews/hd/kestrel.jpg)
