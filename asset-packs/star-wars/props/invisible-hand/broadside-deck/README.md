# Broadside set dressing

These three **static** providers can be inspected or installed independently. “Broadside” identifies their parent interior, not the name of a specific piece of equipment. The director's supplied film reference informed the dark shrouds, curved red accents and cylinders; the generated set includes no actors. See [the assembled deck](../../../levels/invisible-hand/broadside-gun-deck/README.md) for the arrangement and walking access.

| Builder                                  | Mount                          | Preset evidence                            |
| ---------------------------------------- | ------------------------------ | ------------------------------------------ |
| [Armoured display](station/README.md)    | Floor; optional ornament datum | ![Display presets](station/examples.jpg)   |
| [Illuminated festoon](festoon/README.md) | Side datum and ceiling         | ![Light presets](festoon/examples.jpg)     |
| [Banded canisters](canisters/README.md)  | Floor                          | ![Storage presets](canisters/examples.jpg) |

```ts
import {
  buildBroadsideProp,
  planBroadsideProp,
} from "@scenurgy/star-wars-pack/props/invisible-hand/broadside-deck";

const edits = { rows: 1, columns: 3, horizontal: true, radius: 0.26 };
const planned = planBroadsideProp("canisters", edits);
const preview = buildBroadsideProp("canisters", 1, edits);
```

The local APIs return metre-space bounds, a part hierarchy, mount and installation frames, finish slots, independent conservative collision and support records. The build also returns indexed Models draws and a contact triangle stream. `linkBroadsideProps` publishes three separate SDK providers. The assembled level consumes the same geometry and adds its own brushed-metal map. It resolves local-to-parent attachments, checks support contacts, verifies both ends of the illuminated curve and prefixes every repeated occurrence.

**Coordinates and LOD.** Y up, +Z toward the inspection camera for a front view. A floor `deck` aligns +Y and +Z with the host `star-wars:hand.deckMount`; wall and ceiling faces oppose. Detail 0/1/2 means near/mid/far. Indexed draws are grouped by finish, not by the number of repeated pieces. A range points back to a unique surface slot and part. Rounded profiles and curved strips reduce their sampling by powers of two where possible; trim and internal decorative layers disappear first. Undrawn details remain logical records but lose their visible range. Collision uses the authored box compounds, not the camera silhouette or one enclosing box. There is no animation or dynamic light simulation.

From the repository root, run `npx vitest run tests/integration/assets/broadside-deck.test.ts`. The test compares the local and SDK geometry for every displayed preset, checks semantic and physical identities and exercises the attached instances in a changed shell. The image sheets come from the actual Models renderer in headless Chromium, not an estimate of mobile GPU performance.
