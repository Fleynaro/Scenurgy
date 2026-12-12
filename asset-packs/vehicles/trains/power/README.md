# Locomotive and overhead equipment

[Train provider](../README.md) · [Vehicle requirements](../../AGENTS.md) · [Construction](../../../../packages/asset-sdk/README.md) · [Semantic vision](../../../../docs/SEMANTIC_VISION_PLAN.md#3-builder-output-and-semantic-surface-attribution)

This is the train provider's worker-local fabrication stage. [Controls](controls.ts) owns the editable domains, applicability and component vocabulary. Distances are right-handed car-local metres above rail level. Positive Z points towards the driving end, positive Y up. Only the train layout and mesh writer apply reversal, translation and scaling. No presets, rendering state, worker resources or scene-specific dispatch belong here.

## Design checks

In a narrow-gauge steam unit with the minimum coupled axle count on a long frame, wheel bottoms must still coincide with rail contacts. A short tram with a pair of diamond collectors must reserve the nose and preserve the roof mounting coordinates even with folded collectors. These independent checks exercise two shared constraints. Equipment partitions a resolved envelope and none of its mounting or contact coordinates depends on tessellation. Each subsystem declares actual parts before the draw pass. Geometry simplification can remove optional fittings but cannot reassign a contact to another part.

## Proportion studies

The owner's photograph of a passenger electric unit informed the deep red front, dark header, paired low light wells and central high projector. Additional reference views include the [Kolomna EP2K](https://commons.wikimedia.org/wiki/File:EP2K-500.jpg), [TEP70BS](https://railgallery.ru/photo/152355/), [TEM2](https://railgallery.ru/photo/114545/), [wide-cab ES44C4](https://www.railpictures.net/photo/735512/) and [Flying Scotsman](https://blog.railwaymuseum.org.uk/many-guises-of-flying-scotsman/). The meshes are original procedural designs. No photographic texture, logo or third-party model is embedded.
