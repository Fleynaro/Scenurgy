# Ara migration: preserve every legacy humanoid profile and mix

**Status: plan, not an implementation.** Work in `feature/ara-native-characters`; do not change `main`. The branch at `7b85a8932c9418a15cb53fe9cf209dc297f354b1` publishes the standalone Ara launcher, not the native character cutover. Its character tree is still the legacy implementation. Source of truth: [profile data](../asset-packs/characters/species/profiles.ts), [mixer / domains](../asset-packs/characters/species/parameters.ts), [traits](../asset-packs/characters/species/traits.ts), [Species presets](../asset-packs/characters/species/gallery.ts), [Studio portraits and hybrids](../asset-packs/characters/human/native/examples.ts), [Studio forms](../asset-packs/characters/human/native/specializations.ts) and [Studio gallery](../asset-packs/characters/human/native/gallery.ts) from that revision. Those source links move to `characters-deprecated` at cutover.

## Inventory and required compatibility

The separate **Alien & fantasy species** card has 36 presets: 30 pure endpoints, five blends, and **Human base**. The legacy 53-preset **Human** (Studio) card shares the exact same 60 mix sliders and has its own styling, including the three additional named blends below. Its 30 pure-profile studies are six portrait entries plus 24 forms, not additional species. **Human · Procedural** is the independent legacy comparison, not another humanoid mix roster. Keep the 30 IDs and names below, not just examples or renamed lookalikes:

| Profile key → gallery name | Profile key → gallery name | Profile key → gallery name |
| --- | --- | --- |
| `saurian` → Saurian | `emberkin` → Emberkin | `drake` → Basalt drake |
| `lynx` → Lynxkin | `reef` → Reef walker | `viper` → Viper |
| `highElf` → High elf | `abyssal` → Abyssal | `orchid` → Orchid |
| `ashElf` → Ash elf | `grey` → Glass grey | `copperfin` → Copperfin |
| `woodElf` → Wood elf | `mantid` → Mantid | `pearl` → Pearl seer |
| `orc` → Orc | `frostGiant` → Frost giant | `boar` → Briar boar |
| `tideborn` → Tideborn | `stonekin` → Stonekin | `snowcat` → Snowcat |
| `suncrest` → Suncrest | `mossling` → Mossling | `cobalt` → Cobalt oracle |
| `nightborne` → Nightborne | `tundra` → Tundra pelt | `nightwing` → Nightwing |
| `ironCrown` → Ironcrown | `duneHound` → Dune hound | `kelp` → Kelp glider |

| Legacy preset | Exact ancestry assignment |
| --- | --- |
| Reef lynx | `lynx: 0.50, reef: 0.50` |
| Ash drake | `ashElf: 0.60, drake: 0.40` |
| Marsh giant | `orc: 0.45, saurian: 0.35, frostGiant: 0.20` |
| Orchid courier | `orchid: 0.48, tideborn: 0.52` |
| Quarter elf | `woodElf: 0.25` (0.75 human) |
| Human base | All weights zero; neutral trait trims |
| Ash × orc (Studio) | `ashElf: 0.60, orc: 0.40` |
| Half-elf (Studio) | `highElf: 0.50, paletteBlend: 0` (0.50 human; manual pigments) |
| Marsh courier (Studio) | `reef: 0.48, woodElf: 0.45` (0.07 human; left-side lightning paint) |

**28 independent trait trims:** `pointedEars`, `catEars`, `finEars`, `muzzle`, `feline`, `reptile`, `brow`, `cranium`, `largeEyes`, `slit`, `stripes`, `spots`, `scales`, `fur`, `horns`, `spikes`, `crest`, `tendrils`, `antennae`, `tusks`, `barbels`, `tail`, `tailFin`, `dorsal`, `claws`, `longNeck`, `longArms`, `broadFrame`. Keep the old 0 removes / 0.5 inherits / 1 fully grows semantics, including adding a trait without a species weight. Trait adjustments are job-local; saved values must still be raw.

Weights remain independent finite [0,1] floats, default 0. Divide each by `max(1, sum)` in canonical profile order; residual weight stays human. No winner selection, recipe-order dependence, 100-step rounding, or overlapping meshes. Apply profile offsets and stature once before constructing geometry, joints and wearables. Preserve separate `bodyBlend` and `paletteBlend` sliders (both default 1): no inherited proportions/pigment at zero, local anatomy/appendage controls still work. Keep height in metres (1.45–2.10 before profile scaling), continuous body-shape/fat/muscle/maturity, face and body controls, skin/eye/lip/brow colours, grooming and paint separate. The Ara source-lattice controls `african`, `asian`, `caucasian` are independent human shape weights, not fictional profiles or paint selectors; all zero falls back to their equal mix. Keep pose/animation separate from appearance. Preserve preset styling knobs where implemented; map old baked clothing only to appropriate verified source wardrobe items, never copy or simulate a missing costume on the base.

## Implementation order

1. **Keep one contract.** The staged Ara handoff already routes both Human and Species through the legacy data/decoder/resolver and the same Ara source-cage builder, exposes the complete mixer, and authors 30 pure Species presets plus 15 human presets. That is control coverage, not verified anatomical or wardrobe parity. Keep both active operations (`characters:human` / `characters:Human`; `characters:species` / `characters:Humanoid`, with registered aliases), pinned historical providers for saved legacy recipes, and one active worker manifest. Add the eight named blends and Human base to the Ara Species picker and retain source-authored human previews; source presets are sparse records, not mesh copies. Update catalog tests that currently expect 30 Species presets; test inventory by ID and values rather than count alone.
2. **Fit morphology to the Ara cage first.** Prove the human baseline and continuous rest-shape sweep; inspect front, side and rear at fixed scale. Certify the difficult families first: teeth/tusks/jaw, orbital/eyelid registration on Glass grey, elongated and feline ears, muzzle and whisker pads, reptilian bridge, and long neck/reach and broadened frame. Reuse shared profile equations and attach modular growth to Ara anatomical landmarks, not old vertex IDs. Then check horns, spikes, crests, tendrils, antennae, barbels, nails and claws on all applicable digits, dorsal fins, fur/scute patches, and tail/fins. Document or resolve any missing response, not just a successful build: the staged claw loop currently adds index-finger tips only, unlike legacy ten hand and ten foot claws. Tail fins require a tail; no invisible empty growths or accidental scars at zero.
3. **Keep current animation and fit.** Retain Scenurgy's base 61-joint palette and all 52 ARKit expression IDs (not 52 imported Ara targets); append four named tail joints only when a tail is active. Reuse native Ara skinning, jaw/lid/gaze and host clips now; Ara rig migration is separate. Fit modular source wardrobe after shape and rig resolution with actual chest/arm/leg, eye, hair and appendage anchors. Share fit logic across garments and profiles, not source vertex IDs or one geometry per blend. Check collisions with ears, horns, hair, tails, fins, claws and layer transitions. Report incompatible combinations honestly; do not hide appendages or skin to manufacture clearance. No change to already accepted pieces solely to add these presets.
4. **Verify before publication.** See the gates below. Stage neutral and fitted full-body, face and rear views from real Models at a fixed scale; publish labeled Near/HD comparison and selected motion/LOD exemplars in the README. Historical screenshots are references, not Ara evidence.

## Regression gates

- Assert all 30 exact keys, 28 trims, two blend fields, 30 endpoint presets, eight named blends and Human base. Verify unchanged zero-mix, quarter-step `saurian↔lynx`, `ashElf↔orc`, `tideborn↔mantid`, two full parents, three parents, reverse property order, both inheritance zeros, all-unit growth, manual human weights and invalid recipe inputs. Separately replay trusted legacy pins without rewriting them as Ara.
- Build every endpoint and the named mixed presets at Near/Mid/Far. Check deterministic finite indexed skin and expected directions/magnitudes for controls, anatomical landmark continuity, orientation/degeneracy and no disconnected growth, consistent semantic parts, skin weights, tail linkage and bounds. Record real triangle/draw/byte budgets rather than relying on legacy counts.
- On both adult shape endpoints and representative lean, full and athletic bodies, exercise walk/run, head turns and jaw/eyes with a fitted source outfit and compatible headwear/eyewear. Require 61 base joints (+4 only with tail), 52 live expression channels, no footwear/garment penetration beyond the established tolerance in bind and poses, no movement of underlayers on removal, valid contact/eye sockets and model/worker/performer access. Review actual captures for silhouette and recognizability, not legacy pixel equality; distinguish geometry coverage from motion, rendering and performance evidence.
